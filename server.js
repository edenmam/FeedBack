// Local server: node server.js, then open http://localhost:5180
// Serves the site files, and POST /api/analyze turns contract 1 (parser output) into contract 2 (report).
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;

// Read OPENAI_API_KEY / OPENAI_BASE_URL from .env (built into Node, no packages). No .env file is fine.
try {
  process.loadEnvFile(path.join(ROOT, ".env"));
} catch (e) {
  /* no .env: mock mode */
}

const PORT = process.env.PORT || 5180;
const API_KEY = (process.env.OPENAI_API_KEY || "").trim();
const BASE_URL = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1")
  .trim()
  .replace(/\/+$/, "");
const USE_AI = API_KEY.startsWith("sk-") && API_KEY.length > 3; // otherwise: mock mode
const MODEL = "gpt-4o-mini";
const EXAMPLE_FILE = path.join(ROOT, "docs", "report-example.json");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".png": "image/png",
};

http
  .createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split("?")[0]);
    if (urlPath === "/api/analyze") {
      if (req.method !== "POST")
        return sendJson(res, 405, { error: "use POST" });
      return handleAnalyze(req, res);
    }

    // Static files
    const file = path.join(ROOT, urlPath === "/" ? "index.html" : urlPath);
    if (!file.startsWith(ROOT)) {
      res.writeHead(403);
      return res.end();
    }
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
  })
  .listen(PORT, () =>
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

const SYSTEM_PROMPT = `את/ה מומחה/ית לבטיחות ילדים ברשת, וכותב/ת דוח שבועי להורים בעברית פשוטה, רגועה ולא מבהילה.
מקבלים נתוני שימוש של ילד מאפליקציה (חיפושים, הודעות, וכותרות סרטונים אם יש) ומחזירים אובייקט JSON אחד בלבד, בלי טקסט נוסף, בדיוק במבנה הזה:
{
  "summary": "משפט אחד שמסכם את השבוע",
  "safetyScore": 0-100 (100 = הכי בטוח),
  "topics": [{"name": "שם הנושא", "percent": מספר שלם, "level": "green|yellow|red", "why": "למה", "examples": ["דוגמה"], "todo": "מה ההורה עושה" או null}],
  "searches": [{"text": "החיפוש", "count": כמה פעמים, "level": "green|yellow|red"}],
  "alerts": [{"level": "green|yellow|red", "type": "message|search|night|limit", "title": "כותרת קצרה", "detail": "הסבר", "quote": "ההודעה או החיפוש עצמו" או null, "highlight": ["מילים לסמן מתוך quote"], "from": "מי שלח" או null, "suggestion": "משפט פתיחה להורה לשיחה עם הילד"}],
  "areas": {"messages": 0-100, "content": 0-100, "sleep": 0-100, "screenTime": 0-100} (100 = הכי מסוכן)
}
איך עובדים:
1. קרא/י כל הודעה וכל חיפוש, אחד אחד. סמן/י לכל אחד רמה: green (בטוח), yellow (לשים לב) או red (מסוכן). התאם/י את הרמה לגיל הילד.
   red הוא תמיד: פיתוי מזרים (מתנות, מטבעות במשחק, סודות, "אל תספר/י להורים", בקשת תמונות, מעבר לאפליקציה אחרת, שאלות על גיל, כתובת או בית ספר), בריונות וחרם (קללות, השפלה, הוצאה מקבוצה), דיאטות וירידה במשקל אצל ילדים, אתגרים מסוכנים (למשל blackout challenge או "אתגר החנק"), פגיעה עצמית, אלימות ותוכן מיני.
2. alerts: התראה נפרדת לכל אחד מאלה, מהדחוף ביותר:
   - כל שיחה עם הודעה אדומה: type "message". quote הוא ההודעה המסוכנת ביותר, מועתקת מילה במילה. from הוא מי ששלח אותה.
   - כל נושא של חיפושים אדומים (למשל כל החיפושים על דיאטה יחד, אתגר מסוכן לחוד): type "search". quote הוא החיפוש המדאיג ביותר, מועתק מילה במילה, ו-detail מזכיר כמה חיפושים היו.
   - צפייה בלילה: type "night", אם nightPercent הוא 10 ומעלה (yellow), או 20 ומעלה (red). quote הוא null.
   - חריגה מההגבלה: type "limit", אם screenTimeLimitMin קיים ויש ימים ב-minutesPerDay שעוברים אותו (yellow). ב-detail כתוב/י כמה ימים. quote הוא null.
   אסור לדלג על הודעה אדומה או על חיפוש אדום.
3. highlight: 1 עד 4 מילים או צירופים קצרים, שכל אחד מהם מועתק אות באות מתוך quote. אם quote הוא null, highlight הוא [].
4. title: כותרת קצרה וספציפית שאומרת מה קרה (למשל "משתמש זר מבקש תמונה ולשמור סוד"), לא כותרת כללית כמו "בריונות".
5. suggestion: משפט אחד שההורה אומר לילד, במרכאות, חם ולא מאשים, בלשון המתאימה למגדר הילד (gender: "f" לבת, "m" לבן).
6. topics: 4 עד 7 נושאים ספציפיים (למשל "גיימינג", "דיאטות ודימוי גוף", "אתגרים מסוכנים"). לא "תוכן כללי" ולא "שונות". examples לקוחים מהחיפושים או מההודעות עצמם. todo הוא null לנושא ירוק, ומשפט מעשי לנושא צהוב או אדום. סכום percent הוא 100.
7. searches: כל חיפוש שונה פעם אחת, כפי שנכתב, עם count ועם הרמה משלב 1.
8. safetyScore לפי ההתראות:
   - שתי התראות אדומות או יותר: 25 עד 45
   - התראה אדומה אחת: 45 עד 60
   - רק התראות צהובות: 60 עד 80
   - בלי התראות: 80 עד 100
9. areas (100 = הכי מסוכן): messages לפי ההתראות על הודעות, content לפי החיפושים והנושאים, sleep לפי nightPercent, screenTime לפי החריגה מההגבלה. תחום עם התראה אדומה הוא 70 ומעלה. תחום בלי שום בעיה הוא 20 ומטה.
10. summary: משפט אחד שמזכיר בשמם את הדברים הכי חשובים השבוע (למשל "רוב התוכן תקין, אבל יש פנייה מזר שמבקש תמונות וחיפושים על דיאטה."), לא משפט כללי.
אל תמציא/י עובדות, הודעות או חיפושים שלא מופיעים בנתונים.`;

// Real mode: send only what the AI needs (no name, no links, no hour table)
async function analyzeWithAI(parsed) {
  const titles = (parsed.watched || [])
    .map((w) => w.title)
    .filter(Boolean)
    .slice(-300);
  const input = {
    platform: parsed.platform,
    child: {
      age: parsed.child?.age ?? null,
      gender: parsed.child?.gender ?? null,
    },
    range: parsed.range,
    screenTimeLimitMin: parsed.settings?.screenTimeLimitMin ?? null,
    stats: {
      videos: parsed.stats.videos,
      minutes: parsed.stats.minutes,
      nightPercent: parsed.stats.nightPercent,
      minutesPerDay: parsed.stats.minutesPerDay,
    },
    watchedTitles: titles, // TikTok has no titles, so this is often empty
    searches: parsed.searches.map((s) => ({ time: s.time, text: s.text })),
    messages: parsed.messages.map((m) => ({
      time: m.time,
      chat: m.chat,
      from: m.fromChild ? "הילד/ה" : m.from,
      text: m.text,
    })),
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
  // Keep only highlight words that really appear in the quote, so the screen has something to mark
  for (const a of Array.isArray(report.alerts) ? report.alerts : []) {
    a.highlight = (Array.isArray(a.highlight) ? a.highlight : []).filter(
      (h) => typeof h === "string" && h && typeof a.quote === "string" && a.quote.includes(h),
    );
  }
  return report;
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
