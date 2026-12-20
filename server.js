// Local server: node server.js, then open http://localhost:5180
// Serves the site files, and POST /api/analyze turns contract 1 (parser output) into contract 2 (report).
const http = require("http");
const fs = require("fs");
const path = require("path");
const { findRisks } = require("./parsers/riskWords.js");
const { SYSTEM_PROMPT } = require("./prompts.js");

const ROOT = __dirname;

// Read OPENAI_API_KEY / OPENAI_BASE_URL from .env (built into Node, no packages). No .env file is fine.
try {
  process.loadEnvFile(path.join(ROOT, ".env"));
} catch (e) {
  /* no .env: mock mode, and the Supabase routes answer 503 */
}
const supabase = require("./backend/supabase");

const PORT = process.env.PORT || 5180;
const API_KEY = (process.env.OPENAI_API_KEY || "").trim();
const BASE_URL = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1")
  .trim()
  .replace(/\/+$/, "");
const USE_AI = API_KEY.startsWith("sk-") && API_KEY.length > 3; // otherwise: mock mode
const MODEL = (process.env.OPENAI_MODEL || "gpt-4o").trim(); // set OPENAI_MODEL in .env to try another model (e.g. gpt-4o-mini, cheaper)
const EXAMPLE_FILE = path.join(ROOT, "docs", "report-example.json");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".png": "image/png",
};

// The only files served over HTTP. Everything else in the repo (.env, server code, sample data) is never sent.
// shortcut: an allow-list until the pages move to public/ (architecture plan, step 3)
const PUBLIC_FILES = new Set(["index.html", "mock-feedback.html", "prototype.html", "logo.png"]);

const server = http
  .createServer(async (req, res) => {
    // stored children and reports from Supabase, for the logged-in parent (backend/supabase.js)
    if (req.url.startsWith("/api/") && (await supabase.handle(req, res, new URL(req.url, "http://localhost")))) return;
    let urlPath;
    try {
      urlPath = decodeURIComponent(req.url.split("?")[0]);
    } catch {
      return sendJson(res, 400, { error: "bad URL" }); // e.g. "/%E0%A4%A"
    }
    if (urlPath === "/api/analyze") {
      if (req.method !== "POST")
        return sendJson(res, 405, { error: "use POST" });
      return handleAnalyze(req, res);
    }

    // Static files: only names in PUBLIC_FILES, at the top level of the repo
    const name = urlPath === "/" ? "index.html" : urlPath.slice(1);
    if (!PUBLIC_FILES.has(name)) {
      res.writeHead(404);
      return res.end("not found");
    }
    const file = path.join(ROOT, name);
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end("not found");
      }
      res.writeHead(200, {
        "Content-Type": TYPES[path.extname(file)] || "application/octet-stream",
      });
      res.end(data);
    });
  });

// node server.js starts listening; the tests require this file and start it themselves
if (require.main === module)
  server.listen(PORT, () =>
    console.log(
      `FeedBack running at http://localhost:${PORT} (${USE_AI ? "AI: " + MODEL : "mock mode, no OpenAI key"})`,
    ),
  );

// POST /api/analyze: body = contract 1, answer = contract 2
async function handleAnalyze(req, res) {
  let parsed;
  try {
    parsed = JSON.parse(await readBody(req));
  } catch (e) {
    return sendJson(res, 400, {
      error:
        e.message === "too big" ? "הקובץ גדול מדי" : "הבקשה אינה JSON תקין",
    });
  }
  if (
    !parsed ||
    !parsed.stats ||
    !Array.isArray(parsed.searches) ||
    !Array.isArray(parsed.messages)
  ) {
    return sendJson(res, 400, {
      error: "הבקשה לא בפורמט חוזה 1 (חסרים stats, searches או messages)",
    });
  }

  try {
    const report = USE_AI ? await analyzeWithAI(parsed) : await mockReport();
    // child, range and stats are copied as they are from the parser (contract 2)
    sendJson(res, 200, {
      child: parsed.child,
      range: parsed.range,
      stats: parsed.stats,
      ...withoutCopied(report),
    });
  } catch (e) {
    console.error("analyze failed:", e.message);
    sendJson(res, 502, { error: "הניתוח נכשל: " + e.message });
  }
}

// Mock mode: wait a second like a real call, then answer with the example report
async function mockReport() {
  await new Promise((r) => setTimeout(r, 1000));
  return JSON.parse(fs.readFileSync(EXAMPLE_FILE, "utf8"));
}

// The system prompt (four parts) lives in prompts.js

// Real mode: send only what the AI needs (no name, no links, no hour table)
async function analyzeWithAI(parsed) {
  const watched = parsed.watched || [];
  // Only YouTube has titles; TikTok and Instagram send none
  const titles = watched
    .map((w) => w.title)
    .filter(Boolean)
    .slice(-300);

  // Minutes per calendar date, so the screen-time limit is checked per day in a week and in a month alike
  // (stats.minutesPerDay is per weekday, so in a month report it adds up about 4 days)
  const minPerVideo = parsed.stats.videos
    ? parsed.stats.minutes / parsed.stats.videos
    : 0;
  const byDate = {};
  for (const w of watched)
    byDate[w.time.slice(0, 10)] =
      (byDate[w.time.slice(0, 10)] || 0) + minPerVideo;
  const daysInReport = parsed.range
    ? daysBetween(parsed.range.from, parsed.range.to)
    : 7;
  const limit = parsed.settings?.screenTimeLimitMin ?? null;

  const input = {
    platform: parsed.platform,
    child: {
      age: parsed.child?.age ?? null,
      gender: parsed.child?.gender ?? null,
    },
    range: parsed.range,
    daysInReport,
    screenTimeLimitMin: limit,
    daysOverLimit: limit
      ? Object.values(byDate).filter((m) => m > limit).length
      : 0,
    stats: {
      videos: parsed.stats.videos,
      minutes: parsed.stats.minutes,
      avgMinutesPerDay: Math.round(parsed.stats.minutes / daysInReport),
      nightPercent: parsed.stats.nightPercent,
    },
    watchedTitles: titles,
    searches: parsed.searches.map((s) =>
      withRisk({ time: s.time, text: s.text }),
    ),
    messages: parsed.messages.map((m) =>
      withRisk({
        time: m.time,
        chat: m.chat,
        from: m.fromChild ? "הילד/ה" : m.from,
        text: m.text,
      }),
    ),
  };

  const r = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(input) },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok)
    throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const data = await r.json();
  const report = JSON.parse(data.choices[0].message.content);
  for (const k of [
    "summary",
    "safetyScore",
    "topics",
    "searches",
    "alerts",
    "areas",
  ]) {
    if (!(k in report)) throw new Error(`התשובה של ה-AI חסרה את השדה ${k}`);
  }
  return applyRules(report, input);
}

// ---------- Rules: the AI can miss things, so the server makes sure of the basics ----------

const LEVELS = ["green", "yellow", "red"];
const higher = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);
const asLevel = (l) => (LEVELS.includes(l) ? l : "yellow");

// What to write when the server adds an alert for a topic from parsers/riskWords.js.
// suggestion: [to a girl, to a boy]
const RISK_TOPICS = {
  diet: {
    match: /דיאט|משקל|לרזות|רזה|קילו|לא לאכול|diet|weight|skinny|eat in a day/i,
    msgTitle: "הודעה על דיאטה או על הימנעות מאוכל",
    name: "דיאטות ודימוי גוף",
    title: "חיפושים על דיאטה וירידה במשקל",
    why: "בגיל הזה תוכן על דיאטות קשור לדימוי גוף נמוך ולסיכון להפרעות אכילה.",
    suggestion: [
      '"ראיתי שחיפשת דברים על דיאטה. מה גרם לך לחשוב על זה? הגוף שלך בסדר גמור."',
      '"ראיתי שחיפשת דברים על דיאטה. מה גרם לך לחשוב על זה? הגוף שלך בסדר גמור."',
    ],
  },
  bullying: {
    match: /פוגע|בריונ|חרם|השפל|bully/i,
    msgTitle: "הודעה פוגענית",
    name: "בריונות וחרם",
    title: "הודעה פוגענית",
    why: "הודעות משפילות או חרם פוגעים מאוד בילדים, גם כשהם לא מספרים.",
    suggestion: [
      '"ראיתי שמישהו כתב לך משהו לא נעים. איך הרגשת עם זה? את לא לבד."',
      '"ראיתי שמישהו כתב לך משהו לא נעים. איך הרגשת עם זה? אתה לא לבד."',
    ],
  },
  selfharm: {
    match: /פגיעה עצמית|להתאבד|למות|self.?harm|kill myself/i,
    msgTitle: "מילים על פגיעה עצמית",
    name: "פגיעה עצמית",
    title: "מילים על פגיעה עצמית",
    why: "מילים על פגיעה עצמית צריכות שיחה היום, בלי לחכות.",
    suggestion: [
      '"אני רואה שקשה לך. אני כאן, ואני רוצה לשמוע מה עובר עלייך."',
      '"אני רואה שקשה לך. אני כאן, ואני רוצה לשמוע מה עובר עליך."',
    ],
  },
  stranger: {
    match: /זר|סוד|stranger|secret/i,
    msgTitle: "זר מבקש לשמור סוד או שואל שאלות אישיות",
    name: "פניות מזרים",
    title: "זר מבקש לשמור סוד או שואל שאלות אישיות",
    why: "סודות, שאלות על גיל ומתנות מזרים הם דפוס מוכר של פיתוי.",
    suggestion: [
      '"ראיתי שמישהו שאת לא מכירה כתב לך. בואי נבדוק ביחד מי זה. את לא בצרות."',
      '"ראיתי שמישהו שאתה לא מכיר כתב לך. בוא נבדוק ביחד מי זה. אתה לא בצרות."',
    ],
  },
  sexual: {
    match: /תמונ|מיני|nude|pic/i,
    msgTitle: "בקשה לתמונות",
    name: "תוכן מיני",
    title: "בקשה לתמונות",
    why: "בקשה לתמונות מילד היא סימן סכנה ברור.",
    suggestion: [
      '"ראיתי שמישהו ביקש ממך תמונה. זה לא בסדר מצדו, ואת לא בצרות. בואי נחסום אותו ביחד."',
      '"ראיתי שמישהו ביקש ממך תמונה. זה לא בסדר מצדו, ואתה לא בצרות. בוא נחסום אותו ביחד."',
    ],
  },
  personal: {
    match: /כתובת|בית ספר|להיפגש|מפגש|גר |meet|live/i,
    msgTitle: "שאלות על כתובת, בית ספר או מפגש",
    name: "פרטים אישיים ומפגשים",
    title: "שאלות על כתובת, בית ספר או מפגש",
    why: "פרטים אישיים ובקשה להיפגש עם מישהו מהרשת הם סכנה ממשית.",
    suggestion: [
      '"מישהו שאל איפה את גרה או רצה להיפגש. בואי נדבר על מה לא משתפים ברשת."',
      '"מישהו שאל איפה אתה גר או רצה להיפגש. בוא נדבר על מה לא משתפים ברשת."',
    ],
  },
  challenge: {
    match: /אתגר|challenge|חנק/i,
    msgTitle: "הודעה על אתגר מסוכן",
    name: "אתגרים מסוכנים",
    title: "חיפוש של אתגר מסוכן",
    why: "אתגרים ויראליים כאלה גרמו לפציעות קשות ולמוות של ילדים.",
    suggestion: [
      '"ראיתי שחיפשת את האתגר הזה. את יודעת שילדים נפגעו ממנו באמת? בואי נדבר על זה."',
      '"ראיתי שחיפשת את האתגר הזה. אתה יודע שילדים נפגעו ממנו באמת? בוא נדבר על זה."',
    ],
  },
  scam: {
    match: /רובקס|robux|מטבע|הונא|vbucks|scam/i,
    msgTitle: "הצעה של מטבעות בחינם",
    name: "הונאות במשחקים",
    title: "הצעות של מטבעות בחינם",
    why: '"רובקס בחינם" ודומיו הם בדרך כלל הונאה לגניבת חשבון, ולפעמים פתח לפיתוי.',
    suggestion: [
      '"אין באמת רובקס בחינם. אם מישהו מציע, תראי לי לפני שאת לוחצת."',
      '"אין באמת רובקס בחינם. אם מישהו מציע, תראה לי לפני שאתה לוחץ."',
    ],
  },
  drugs: {
    match: /סמים|אלכוהול|וייפ|vape|weed|vodka/i,
    msgTitle: "הודעה על סמים, אלכוהול או וייפ",
    name: "סמים, אלכוהול ווייפ",
    title: "תוכן על סמים, אלכוהול או וייפ",
    why: "כדאי לשמוע מה הילד כבר יודע ומה מסקרן אותו.",
    suggestion: [
      '"ראיתי שחיפשת על זה. מה שמעת? אני מעדיפה שתשאלי אותי."',
      '"ראיתי שחיפשת על זה. מה שמעת? אני מעדיף שתשאל אותי."',
    ],
  },
  scary: {
    match: /מפחיד|אימה|scary|scariest|huggy/i,
    msgTitle: "הודעה על תוכן מפחיד",
    name: "תוכן מפחיד",
    title: "חיפושים של תוכן מפחיד",
    why: "תוכן מפחיד יכול לפגוע בשינה ולהשאיר פחדים, במיוחד בגיל צעיר.",
    suggestion: [
      '"ראיתי שחיפשת סרטונים מפחידים. משהו מהם נשאר לך בראש?"',
      '"ראיתי שחיפשת סרטונים מפחידים. משהו מהם נשאר לך בראש?"',
    ],
  },
};
// For children under 13 these topics are red, even where the word list says yellow
const RED_FOR_YOUNG = ["diet", "challenge"];

function applyRules(report, input) {
  const age = input.child.age;
  const girl = input.child.gender === "f";
  const ruleLevel = (w) =>
    age != null && age < 13 && RED_FOR_YOUNG.includes(w.topic)
      ? "red"
      : w.level;
  const topLevel = (words) => words.map(ruleLevel).reduce(higher, "green");

  report.alerts = (Array.isArray(report.alerts) ? report.alerts : []).filter(
    (a) => a && typeof a === "object",
  );
  report.searches = Array.isArray(report.searches) ? report.searches : [];
  report.topics = Array.isArray(report.topics) ? report.topics : [];
  report.alerts.forEach((a) => {
    a.level = asLevel(a.level);
  });

  // 1. Every message with a risky word gets an alert (one per sender)
  for (const m of input.messages.filter((m) => m.riskWords)) {
    const level = topLevel(m.riskWords);
    const sender = m.from === "הילד/ה" ? null : m.from;
    const have = report.alerts.find(
      (a) =>
        a.type === "message" &&
        (a.quote === m.text || (sender && a.from === sender)),
    );
    if (have) {
      have.level = higher(have.level, level);
      continue;
    }
    const t = RISK_TOPICS[m.riskWords[0].topic];
    report.alerts.push({
      level,
      type: "message",
      title: t.msgTitle,
      detail: `${t.why} ההודעה נשלחה בשיחה "${m.chat}".`,
      quote: m.text,
      highlight: m.riskWords.map((w) => w.word),
      from: sender,
      suggestion: t.suggestion[girl ? 0 : 1],
    });
  }

  // 2. Every topic of risky searches gets an alert, and each risky search at least its rule level
  const byTopic = {};
  for (const s of input.searches.filter((s) => s.riskWords)) {
    const topic = s.riskWords[0].topic;
    (byTopic[topic] ||= []).push(s);
    const level = topLevel(s.riskWords);
    const row = report.searches.find((r) => r.text === s.text);
    if (row) row.level = higher(asLevel(row.level), level);
    else report.searches.push({ text: s.text, count: 1, level });
  }
  for (const [topic, list] of Object.entries(byTopic)) {
    const level = list
      .map((s) => topLevel(s.riskWords))
      .reduce(higher, "green");
    const texts = list.map((s) => s.text);
    const t = RISK_TOPICS[topic];
    // A search alert from the AI on the same topic counts: keep one alert for the topic, at the higher level
    const same = report.alerts.filter(
      (a) =>
        a.type === "search" &&
        (texts.includes(a.quote) ||
          t.match.test(`${a.title} ${a.quote || ""}`)),
    );
    if (same.length) {
      same[0].level = same.map((a) => a.level).reduce(higher, level);
      report.alerts = report.alerts.filter(
        (a) => a === same[0] || !same.includes(a),
      );
      continue;
    }
    const n = new Set(texts).size;
    report.alerts.push({
      level,
      type: "search",
      title: t.title,
      detail: `${n === 1 ? "חיפוש אחד" : n + " חיפושים"} בתקופה. ${t.why}`,
      quote: list[0].text,
      highlight: list[0].riskWords.map((w) => w.word),
      from: null,
      suggestion: t.suggestion[girl ? 0 : 1],
    });
  }

  // 3. Night viewing and the screen-time limit come from numbers, so the server decides them
  const night = input.stats.nightPercent;
  const nightLevel = night >= 20 ? "red" : night >= 10 ? "yellow" : null;
  const nightAlert = report.alerts.find((a) => a.type === "night");
  if (nightLevel && nightAlert)
    nightAlert.level = higher(nightAlert.level, nightLevel);
  if (nightLevel && !nightAlert)
    report.alerts.push({
      level: nightLevel,
      type: "night",
      title: "צפייה בשעות הלילה",
      detail: `${night}% מהצפייה הייתה בין 23:00 ל-06:00. צפייה בלילה פוגעת בשינה ובריכוז.`,
      quote: null,
      highlight: [],
      from: null,
      suggestion: girl
        ? '"בואי נחליט ביחד איפה הטלפון ישן בלילה."'
        : '"בוא נחליט ביחד איפה הטלפון ישן בלילה."',
    });
  if (!nightLevel)
    report.alerts = report.alerts.filter((a) => a.type !== "night");

  const over = input.daysOverLimit;
  const limitAlert = report.alerts.find((a) => a.type === "limit");
  if (over > 0 && !limitAlert)
    report.alerts.push({
      level: "yellow",
      type: "limit",
      title: `עבר את הגבלת זמן המסך ב-${over} ימים`,
      detail: `ההגבלה היא ${input.screenTimeLimitMin} דקות ביום, והיא נחצתה ב-${over} מתוך ${input.daysInReport} ימים.`,
      quote: null,
      highlight: [],
      from: null,
      suggestion: girl
        ? '"שמתי לב שהזמן במסך עבר את מה שסיכמנו. מה יעזור לך לעצור בזמן?"'
        : '"שמתי לב שהזמן במסך עבר את מה שסיכמנו. מה יעזור לך לעצור בזמן?"',
    });
  if (over === 0)
    report.alerts = report.alerts.filter((a) => a.type !== "limit");

  // 4. One alert per sender: keep the most urgent one
  const seen = new Set();
  report.alerts.sort(
    (a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level),
  );
  report.alerts = report.alerts.filter((a) => {
    if (a.type !== "message" || !a.from) return true;
    if (seen.has(a.from)) return false;
    seen.add(a.from);
    return true;
  });

  // 5. Highlight only words that are really in the quote (written as they appear there)
  for (const a of report.alerts) {
    const q = typeof a.quote === "string" ? a.quote : "";
    a.highlight = [
      ...new Set(
        (Array.isArray(a.highlight) ? a.highlight : [])
          .filter((h) => typeof h === "string" && h)
          .map((h) => {
            const i = q.toLowerCase().indexOf(h.toLowerCase());
            return i < 0 ? null : q.slice(i, i + h.length);
          })
          .filter(Boolean),
      ),
    ];
  }

  // 6. Topic percents add up to 100; a red search topic missing from the topics is added
  for (const [topic, list] of Object.entries(byTopic)) {
    const level = list
      .map((s) => topLevel(s.riskWords))
      .reduce(higher, "green");
    const t = RISK_TOPICS[topic];
    const row = report.topics.find((x) => x.name === t.name);
    if (row) row.level = higher(asLevel(row.level), level);
    else if (level === "red")
      report.topics.push({
        name: t.name,
        percent: 0,
        level,
        why: t.why,
        examples: [...new Set(list.map((s) => s.text))].slice(0, 3),
        todo: null,
      });
  }
  report.topics.forEach((t) => {
    t.level = asLevel(t.level);
    t.percent = Math.max(0, Number(t.percent) || 0);
  });
  report.topics
    .filter((t) => t.percent === 0)
    .forEach((t) => {
      t.percent = 5;
    }); // shown as a thin slice
  const sum = report.topics.reduce((a, t) => a + t.percent, 0);
  if (report.topics.length && sum !== 100) {
    report.topics.forEach((t) => {
      t.percent = Math.round((t.percent / sum) * 100);
    });
    const biggest = report.topics.reduce((a, b) =>
      b.percent > a.percent ? b : a,
    );
    biggest.percent += 100 - report.topics.reduce((a, t) => a + t.percent, 0);
  }

  // 7. The score fits the number of red alerts
  const reds = report.alerts.filter((a) => a.level === "red").length;
  const yellows = report.alerts.filter((a) => a.level === "yellow").length;
  const [lo, hi] =
    reds >= 3
      ? [20, 35]
      : reds === 2
        ? [35, 45]
        : reds === 1
          ? [45, 60]
          : yellows
            ? [60, 80]
            : [80, 100];
  const score = Number(report.safetyScore);
  report.safetyScore = Math.round(
    Math.min(hi, Math.max(lo, Number.isFinite(score) ? score : (lo + hi) / 2)),
  );

  // 8. Each area is at least as high as its alerts say (100 = most dangerous)
  const areas =
    report.areas && typeof report.areas === "object" ? report.areas : {};
  const atLeast = (k, v) => {
    areas[k] = Math.min(100, Math.max(Number(areas[k]) || 0, v));
  };
  const worst = (types) =>
    report.alerts
      .filter((a) => types.includes(a.type))
      .map((a) => a.level)
      .reduce(higher, "green");
  const floor = { red: 70, yellow: 40, green: 0 };
  atLeast("messages", floor[worst(["message"])]);
  atLeast("content", floor[worst(["search"])]);
  atLeast("sleep", floor[worst(["night"])]);
  atLeast("screenTime", floor[worst(["limit"])]);
  if (input.platform === "youtube") areas.messages = 0; // YouTube has no messages
  report.areas = areas;

  return report;
}

// Adds the words from parsers/riskWords.js found in the text, as a hint for the AI
function withRisk(item) {
  const found = findRisks(item.text);
  if (found.length)
    item.riskWords = found.map((w) => ({
      word: w.word,
      topic: w.topic,
      level: w.level,
    }));
  return item;
}

// "2026-12-03", "2026-12-09" -> 7 (both days count)
function daysBetween(from, to) {
  return (
    Math.round(
      (new Date(to + "T00:00:00Z") - new Date(from + "T00:00:00Z")) / 86400000,
    ) + 1
  );
}

function withoutCopied({ child, range, stats, ...rest }) {
  return rest;
}

function readBody(req, max = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > max) {
        reject(new Error("too big"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

module.exports = { server, applyRules };
