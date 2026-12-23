// What the server fixes in the AI's answer: alerts it missed, levels, highlights, topic percents, score and risk areas.
// Reads beforeAI (utils/beforeAI.js): its entries, out of their groups, with the warnings about each one.
// ---------- Rules: the AI can miss things, so the server makes sure of the basics ----------

const { entriesOf, readableOf } = require("../utils/beforeAI");
const { normalizeTopics, breakdownOf, levelOf } = require("../utils/topics");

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
    match: /פוגע|בריונ|העלב|חרם|השפל|bully/i,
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
  alcohol: {
    match: /אלכוהול|השתכר|שיכור|שתיי?ה|לשתות|וודקה|בירה|alcohol|drunk|vodka|beer/i,
    msgTitle: "הודעה על שתיית אלכוהול",
    name: "אלכוהול ושתייה",
    title: "חיפושים על אלכוהול",
    why: "אלכוהול מסוכן לילדים, וגם תוכנית שנכתבת בצחוק היא סיבה לשיחה.",
    suggestion: [
      '"ראיתי שדיברתם על לשתות. מה התכנון? את לא בצרות, אני רוצה להבין."',
      '"ראיתי שדיברתם על לשתות. מה התכנון? אתה לא בצרות, אני רוצה להבין."',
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

// The AI's search levels, only for searches that are in the export, each once, with its real count
function realSearches(list, searches) {
  const same = (s) => s.replace(/\s+/g, " ").trim();
  const real = new Map();
  for (const { text } of searches) real.set(same(text), { text, count: (real.get(same(text))?.count ?? 0) + 1 });
  const out = new Map();
  for (const s of Array.isArray(list) ? list : []) {
    const found = typeof s?.text === "string" && real.get(same(s.text));
    if (found) out.set(found.text, { ...found, level: higher(levelOf(s.level), out.get(found.text)?.level ?? "green") });
  }
  return [...out.values()];
}

// report: the AI's answer. input: the beforeAI that was sent, names already replaced (child1 = the child).
function applyRules(report, input) {
  const age = input.child?.age;
  const girl = input.child?.gender === "f";
  const entries = entriesOf(input);
  // a warning on a topic this file does not know is left to the AI
  const risky = (list) => list.map((e) => ({ ...e, riskWords: e.riskWords.filter((w) => Object.hasOwn(RISK_TOPICS, w.topic)) }))
    .filter((e) => e.riskWords.length);
  const riskySearches = risky(entries.searches);
  const ruleLevel = (w) =>
    age != null && age < 13 && RED_FOR_YOUNG.includes(w.topic)
      ? "red"
      : asLevel(w.level);
  const topLevel = (words) => words.map(ruleLevel).reduce(higher, "green");

  report.alerts = (Array.isArray(report.alerts) ? report.alerts : []).filter(
    (a) => a && typeof a === "object",
  );
  report.searches = realSearches(report.searches, entries.searches);
  report.alerts.forEach((a) => {
    a.level = asLevel(a.level);
    if (a.from === "child1") a.from = null; // null = the child wrote it (contract 2)
  });

  // The topics of the risky words in one message
  const topicsOf = (quote, from) => entries.messages.filter((m) => m.text === quote && (!from || m.from === from)).flatMap((m) => m.riskWords.map((w) => w.topic));

  // 1. Every message with a risky word gets an alert. An alert about the same sender is enough only when it is about the
  // same matter, or when the word is not a red one: a plan to get drunk must not hide behind an insult by the same friend.
  for (const m of risky(entries.messages)) {
    const level = topLevel(m.riskWords);
    const sender = m.fromChild ? null : m.from;
    const have = report.alerts.find(
      (a) =>
        a.type === "message" &&
        (a.quote === m.text ||
          (sender && a.from === sender &&
            (level !== "red" ||
              m.riskWords.some((w) => RISK_TOPICS[w.topic].match.test(`${a.title} ${a.quote || ""}`) || topicsOf(a.quote, sender).includes(w.topic))))),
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
  for (const s of riskySearches) {
    const topic = s.riskWords[0].topic;
    (byTopic[topic] ||= []).push(s);
    const level = topLevel(s.riskWords);
    const row = report.searches.find((r) => r.text === s.text);
    if (row) row.level = higher(asLevel(row.level), level);
    else report.searches.push({ text: s.text, count: entries.searches.filter((e) => e.text === s.text).length, level });
  }
  // the AI also uses type "search" for a video title, and that is not an alert about the searches
  const searched = new Set(entries.searches.map((s) => s.text));
  const elsewhere = new Set([...entries.titles, ...entries.comments].map((e) => e.text).filter((t) => !searched.has(t)));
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
        !elsewhere.has(a.quote) &&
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

  // An alert about a risky title or comment is at least its rule level. The rules add no alert of their own for these.
  for (const e of risky([...entries.titles, ...entries.comments]))
    for (const a of report.alerts.filter((a) => a.quote === e.text)) a.level = higher(a.level, topLevel(e.riskWords));

  // 3. Night viewing and the screen-time limit come from numbers, which the app has and the AI does not
  report.alerts = report.alerts.filter((a) => a.type !== "night" && a.type !== "limit");

  // 4. One alert per sender: keep the most urgent one, and up to two more red ones, each about another message and matter
  const seen = new Map(); // sender -> { alerts, quotes, topics }
  report.alerts.sort(
    (a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level),
  );
  report.alerts = report.alerts.filter((a) => {
    if (a.type !== "message" || !a.from) return true;
    const topics = topicsOf(a.quote, a.from);
    const have = seen.get(a.from);
    if (!have) {
      seen.set(a.from, { alerts: 1, quotes: [a.quote], topics });
      return true;
    }
    if (a.level !== "red" || !a.quote || have.alerts === 3 || have.quotes.includes(a.quote) || topics.some((t) => have.topics.includes(t))) return false;
    have.alerts++;
    have.quotes.push(a.quote);
    have.topics.push(...topics);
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

  // 6. The topics: levels, percents that add up to 100, and the red content the AI left out (utils/topics.js)
  const content = readableOf(entries);
  // for a topic the rules make themselves: its name, why, and an opening line for the parent
  const own = (topic) => {
    const t = Object.hasOwn(RISK_TOPICS, topic) ? RISK_TOPICS[topic] : null;
    return t && { name: t.name, why: t.why, todo: `לבחור רגע רגוע, רק שניכם, ולהתחיל בהקשבה. אפשר לפתוח כך: ${t.suggestion[girl ? 0 : 1]}` };
  };
  const warned = (list) => list.flatMap((e) => e.riskWords.map((w) => ({ ...own(w.topic), item: e, word: w.word, text: e.text, level: ruleLevel(w), message: e.kind === "messages" })));
  const redContent = {};
  for (const e of risky(content.filter((e) => e.kind !== "comments")))
    if (topLevel(e.riskWords) === "red") (redContent[e.riskWords[0].topic] ||= []).push(e);
  // searches and titles as they are; messages are private, so only how many
  const examplesOf = (list) => {
    const n = list.filter((e) => e.kind === "messages").length;
    return [...(n ? [n === 1 ? "הודעה אחת בצ׳אט" : `${n} הודעות בצ׳אט`] : []), ...new Set(list.filter((e) => e.kind !== "messages").map((e) => e.text))];
  };
  report.topics = normalizeTopics(report.topics, {
    items: content.length,
    warnings: warned(content).filter((w) => !w.message || w.level === "red"),
    missing: Object.entries(redContent).map(([topic, list]) => ({
      ...own(topic), match: RISK_TOPICS[topic].match,
      examples: examplesOf(list), count: list.length, warnings: warned(list),
    })),
  });
  report.contentBreakdown = breakdownOf(report.topics);
  // What the topics are about, for an honest note next to them. items: how many texts there were to read, messages too.
  // readableOnly: some of what the child watched has no title in the export (TikTok, Instagram), so it is in no topic.
  report.basis = { items: content.length, readableOnly: input.platform !== "youtube" };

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
  atLeast("sleep", 0);
  atLeast("screenTime", 0);
  if (input.platform === "youtube") areas.messages = 0; // YouTube has no messages
  report.areas = areas;

  return report;
}

module.exports = { applyRules };
