// Local analysis: the report's score, risk areas, alerts, topics and search levels (contract 2) from contract 1,
// with word lists and simple rules instead of AI. It runs in the browser, so nothing leaves the parent's phone.
// The rules do the numbers, searches and topics. The AI reads the messages (`forAI`), where word lists miss the most.
// Run the tests: node --test parsers
const lib = typeof require !== "undefined" ? { ...require("./riskWords"), ...require("./topics"), ...require("./patterns") } : globalThis;

// ---------- Word lists for messages ----------

// What an adult who grooms a child tends to ask for. One "strong" sign is enough for a red alert;
// "weak" signs (a compliment, a gift, another app) are normal between friends, so it takes two different signs.
const GROOMING = [
  { key: "photo", strong: true, ask: "תמונה", words: ["תשלחי תמונה", "תשלח תמונה", "תמונה שלך", "בגד ים", "send pic", "send a pic", "nudes"] },
  { key: "secret", strong: true, ask: "לשמור את זה בסוד", words: ["אל תספרי", "אל תספר", "סוד בינינו", "זה סוד", "don't tell", "our secret"] },
  { key: "meet", strong: true, ask: "להיפגש", words: ["בואי ניפגש", "בוא ניפגש", "נפגש", "let's meet", "meet up"] },
  { key: "place", strong: true, ask: "לדעת איפה {גר} ובאיזה בית ספר {לומד}", words: ["איפה את גרה", "איפה אתה גר", "מה הכתובת", "באיזה בית ספר", "איזה בית ספר", "where do you live", "what school"] },
  { key: "age", strong: false, ask: "לדעת {בת} כמה {היא}", words: ["בת כמה את", "בן כמה אתה", "כמה את בת", "כמה אתה בן", "how old are you", "how old r u"] },
  { key: "move", strong: false, ask: "לעבור לאפליקציה אחרת", words: ["טלגרם", "סנאפ", "וואטסאפ", "דיסקורד", "telegram", "snapchat", "snap", "whatsapp", "discord"] },
  { key: "gift", strong: false, did: "הציע מתנה", words: ["רובקס", "מתנה", "בחינם", "robux", "vbucks", "gift card"] },
  { key: "flattery", strong: false, did: "החמיא {לה}", words: ["מותק", "יפה שלי", "דוגמנית", "פוטנציאל", "בוגרת לגילך", "cutie", "so mature"] },
];

// Insults and leaving someone out. shortcut: whole words only, no endings; add new forms when we meet them
const INSULTS = ["מכוערת", "מכוער", "פרה", "שמנה", "מפגרת", "מפגר", "דבילית", "דביל", "טיפשה", "אף אחד לא אוהב אותך",
  "אף אחד לא רוצה אותך", "לא מוזמנת", "לא מוזמן", "loser", "ugly", "nobody likes you"];
const EXCLUDED = /(כולן|כולם) חוץ מ/; // "כולן חוץ משירה"
// The child is upset: an emoji or a short reply like "למה אתן ככה"
const UPSET = ["😭", "😢", "💔", "למה אתן ככה", "למה אתם ככה", "תפסיקו", "עזבו אותי"];
// The child answered with personal details: a number (age, phone) or a place
const SHARED = /\d|בית ספר|רחוב|school/;

// ---------- Texts for the parent ----------

// Hebrew forms that change with the child's gender
function forms(child = {}) {
  const f = child.gender === "f";
  return {
    f,
    name: (child.name || "").trim() || (f ? "הילדה" : "הילד"),
    she: f ? "היא" : "הוא",
    her: f ? "לה" : "לו",
    answered: f ? "ענתה" : "ענה",
    lets: f ? "בואי" : "בוא",
    you: f ? "את" : "אתה",
    know: f ? "מכירה" : "מכיר",
    feel: f ? "מרגישה" : "מרגיש",
    fill: s => s.replace("{גר}", f ? "היא גרה" : "הוא גר").replace("{לומד}", f ? "היא לומדת" : "הוא לומד")
      .replace("{בת}", f ? "בת" : "בן").replace("{היא}", f ? "היא" : "הוא").replace("{לה}", f ? "לה" : "לו"),
  };
}

// Alerts from searches, by the risk word's topic (riskWords.js). `say` is the opening line for the parent.
const SEARCH_ALERTS = {
  diet: { title: "חיפושים על דיאטה וירידה במשקל", short: "חיפושים על דיאטה", why: "בגיל הזה, תוכן על דיאטות ורזון יכול לפגוע בדימוי הגוף ולהוביל להרגלי אכילה מסוכנים.", say: g => `"ראיתי שחיפשת על דיאטות. מה ראית שם? ${g.lets} נדבר על זה."` },
  challenge: { title: "חיפוש של אתגר מסוכן", short: "חיפוש של אתגר מסוכן", why: "יש אתגרים ברשת שילדים נפצעו ואפילו מתו מהם.", say: g => `"שמעתי על אתגרים מסוכנים בטיקטוק. ${g.you} ${g.know} כאלה? מה ${g.you} חושב${g.f ? "ת" : ""} עליהם?"` },
  scam: { title: "חיפוש של מטבעות משחק בחינם", short: "חיפוש של מטבעות בחינם", why: "אתרים שמבטיחים רובקס או ויבאקס בחינם הם בדרך כלל עוקץ שגונב את החשבון.", say: g => `"ראיתי שחיפשת מטבעות בחינם. ${g.lets} נבדוק יחד איך מזהים אתר שמנסה לגנוב חשבון."` },
  selfharm: { title: "חיפוש שמעיד על מצוקה", short: "חיפוש שמעיד על מצוקה", why: "חיפוש על פגיעה עצמית הוא סימן שכדאי לדבר עכשיו. אפשר להתייעץ עם ער״ן (1201) או מוקד 105.", say: g => `"אני פה בשבילך. איך ${g.you} ${g.feel} בזמן האחרון?"` },
  sexual: { title: "חיפוש של תוכן מיני", short: "חיפוש של תוכן מיני", why: "תוכן מיני בגיל צעיר יכול להבהיל ולבלבל, ולפעמים מגיע ממישהו שמנסה להתקרב.", say: g => `"ראיתי משהו בחיפושים שרציתי לשאול עליו. ${g.lets} נדבר, ${g.you} לא בצרות."` },
  drugs: { title: "חיפוש על סמים, אלכוהול או וייפ", short: "חיפוש על וייפ או סמים", why: "סקרנות היא טבעית, אבל זה הזמן לשיחה פתוחה לפני שמישהו אחר מציע.", say: g => `"ראיתי שחיפשת על וייפ. מה שמעת על זה?"` },
  scary: { title: "חיפוש של תוכן מפחיד", short: "תוכן מפחיד", why: "תוכן אימה יכול לגרום לסיוטים ולקשיי שינה אצל ילדים.", say: g => `"ראיתי שחיפשת סרטים מפחידים. משהו הפחיד אותך?"` },
  bullying: { title: "חיפוש שקשור להעלבות", short: "חיפוש על העלבות", why: "לפעמים ילד מחפש מילים שאמרו לו, וזה סימן שמשהו קרה.", say: g => `"קרה משהו עם החברים לאחרונה?"` },
  stranger: { title: "חיפוש שקשור לסודות", short: "חיפוש על סודות", why: "כדאי לוודא שאף אחד לא מבקש לשמור ממך סוד.", say: g => `"מישהו ביקש ממך לשמור סוד?"` },
  personal: { title: "חיפוש שקשור לפרטים אישיים", short: "חיפוש על פרטים אישיים", why: "כדאי לוודא שהילד לא משתף כתובת או בית ספר עם זרים.", say: g => `"${g.lets} נדבר על מה בסדר לספר ברשת ומה לא."` },
};

// Why each topic is green or yellow, and what to do about a yellow one (topics.js names)
const TOPIC_INFO = {
  "דיאטות ודימוי גוף": { why: "תוכן על רזון ודיאטות לא מתאים לגיל הזה.", todo: "לדבר על גוף בריא, ולא על משקל." },
  "אתגרים ותוכן מפחיד": { why: "אתגרים ותוכן אימה יכולים להפחיד או לסכן.", todo: "לשאול מה ראה ואיך זה הרגיש." },
  "יופי וטיפוח": { why: "בגיל צעיר, תוכן טיפוח יכול ללחוץ על הדימוי העצמי.", todo: "לשאול מה מוצא חן בעיניו בסרטונים האלה." },
  "גיימינג": { why: "משחקים מתאימים לגיל, כל עוד אין צ׳אט עם זרים.", todo: null },
  "יצירה ומדע": { why: "תוכן שמעודד יצירתיות וסקרנות.", todo: null },
  "לימודים": { why: "תוכן לימודי.", todo: null },
  "הומור": { why: "תוכן קליל ומצחיק.", todo: null },
  "מוזיקה וריקוד": { why: "תוכן יצירתי.", todo: null },
  "אחר": { why: "תוכן מגוון שלא זיהינו את הנושא שלו.", todo: null },
};

// ---------- Small helpers ----------

const RANK = { red: 0, yellow: 1, green: 2 };
const TYPE_RANK = { message: 0, comment: 1, search: 2, night: 3, limit: 4 };
// among alerts of the same level and type, the more dangerous topic first
const TOPIC_RANK = ["selfharm", "stranger", "sexual", "challenge", "bullying", "diet", "personal", "drugs", "scam", "scary"];
const topicRank = t => (TOPIC_RANK.includes(t) ? TOPIC_RANK.indexOf(t) : TOPIC_RANK.length);
const worst = levels => levels.reduce((a, b) => (RANK[b] < RANK[a] ? b : a), "green");
const hour = time => Number(time.slice(11, 13));
const isNight = time => hour(time) >= 23 || hour(time) < 6;
const clamp = n => Math.max(0, Math.min(100, Math.round(n)));
const has = (text, words) => words.filter(w => lib.hasWord(text, w));
// Hebrew list: "א", "א ו-ב", "א, ב ו-ג"
// "ו-" before a word that does not start with a Hebrew letter: "ו-noga_x"
const and = w => (/^[א-ת]/.test(w) ? "ו" : "ו-") + w;
const list = items => (items.length < 2 ? items.join("") : items.slice(0, -1).join(", ") + " " + and(items[items.length - 1]));
// Words to colour inside a quote: only those that really appear in it
const inQuote = (quote, words) => words.filter(w => quote.toLowerCase().includes(w.toLowerCase()));

// Daily screen time a child this age should not pass, when the parent set no limit.
// shortcut: a rough rule by age, not a medical guideline; the parent's own limit (settings) always wins
function defaultLimit(age) {
  if (!age) return 120;
  return age < 6 ? 60 : age < 13 ? 120 : 180;
}

// ---------- Messages ----------

// One chat -> its alerts (a stranger grooming, bullying, distress). They stay as a backup when the AI does not answer.
function chatAlerts(chat, msgs, g) {
  const others = msgs.filter(m => !m.fromChild);
  const senders = [...new Set(others.map(m => m.from))];
  const alerts = [];

  // A stranger: grooming signs from one person in a private chat
  if (senders.length === 1) {
    const hits = others.map(m => ({ m, signs: GROOMING.filter(s => has(m.text, s.words).length) }));
    const signs = [...new Set(hits.flatMap(h => h.signs))];
    const strong = signs.some(s => s.strong);
    // weak signs only: worth a look (yellow) if one of them probes (age, another app); a gift and a compliment alone are just family
    if (strong || (signs.length >= 2 && signs.some(s => s.key === "age" || s.key === "move"))) {
      const first = msgs.indexOf(hits.find(h => h.signs.length).m);
      // the worst message: the one with the strongest sign (GROOMING is in order of danger)
      const top = hits.filter(h => h.signs.length)
        .sort((a, b) => GROOMING.indexOf(a.signs[0]) - GROOMING.indexOf(b.signs[0]))[0].m;
      const shared = msgs.slice(first).find(m => m.fromChild && SHARED.test(m.text));
      signs.sort((a, b) => GROOMING.indexOf(a) - GROOMING.indexOf(b));
      const did = signs.filter(s => s.did).map(s => g.fill(s.did));
      const asked = signs.filter(s => s.ask).map(s => g.fill(s.ask));
      alerts.push({
        level: strong ? "red" : "yellow", type: "message", topic: "stranger", short: "פנייה חשודה ממשתמש לא מוכר",
        title: strong ? "פנייה חשודה ממשתמש לא מוכר" : "פנייה שכדאי לבדוק",
        detail: `${senders[0]} ${list([...did, ...(asked.length ? [`ביקש ${g.f ? "ממנה" : "ממנו"} ${list(asked)}`] : [])])}.`
          + (shared ? ` ${g.name} ${g.answered} עם פרטים אישיים.` : "")
          + (others.some(m => isNight(m.time)) ? " חלק מההודעות נשלחו בלילה." : ""),
        quote: top.text,
        highlight: inQuote(top.text, signs.flatMap(s => s.words)),
        from: senders[0],
        why: "כך נראית פנייה של מבוגר שמנסה להתקרב לילד: מחמאות, מתנות, שאלות על גיל ומקום, ובקשה לשמור בסוד. אפשר לדווח למוקד 105.",
        suggestion: `"ראיתי שמישהו ש${g.you} לא ${g.know} כתב לך. ${g.lets} נסתכל על זה ביחד, ${g.you} לא בצרות."`,
      });
    }
  }

  // Bullying: insults or leaving the child out, from others
  const hurt = others.filter(m => has(m.text, INSULTS).length || EXCLUDED.test(m.text));
  if (hurt.length) {
    const upset = msgs.slice(msgs.indexOf(hurt[0])).find(m => m.fromChild && UPSET.some(w => m.text.includes(w)));
    const bullies = [...new Set(hurt.map(m => m.from))];
    const top = [...hurt].sort((a, b) => has(b.text, INSULTS).length - has(a.text, INSULTS).length)[0];
    alerts.push({
      level: hurt.length >= 2 || upset ? "red" : "yellow", type: "message", topic: "bullying", short: "העלבות בקבוצה",
      title: senders.length > 1 ? "חרם והעלבות בקבוצה" : "הודעה פוגענית",
      detail: `${hurt.length === 1 ? "הודעה פוגענית אחת" : `${hurt.length} הודעות פוגעניות`} ב-${chat}, מ-${list(bullies)}.`
        + (upset ? ` ${g.name} ${g.answered} "${upset.text}".` : ""),
      quote: top.text,
      highlight: inQuote(top.text, INSULTS),
      from: top.from,
      why: "חרם והעלבות ברשת פוגעים בדיוק כמו בהפסקה, ולפעמים יותר, כי זה ממשיך גם בבית.",
      suggestion: `"ראיתי שהיה קשה בקבוצה. רוצה לספר לי מה קרה?"`,
    });
  }

  // Distress: words about self-harm, from anyone in the chat
  const sad = msgs.filter(m => lib.findRisks(m.text).some(w => w.topic === "selfharm"));
  if (sad.length) {
    const s = SEARCH_ALERTS.selfharm;
    alerts.push({
      level: "red", type: "message", topic: "selfharm", short: "הודעה שמעידה על מצוקה",
      title: "הודעה שמעידה על מצוקה", detail: `ב-${chat} נכתבו מילים על פגיעה עצמית.`,
      quote: sad[0].text, highlight: inQuote(sad[0].text, lib.findRisks(sad[0].text).map(w => w.word)),
      from: sad[0].fromChild ? g.name : sad[0].from, why: s.why, suggestion: s.say(g),
    });
  }
  return { alerts };
}

// ---------- Searches ----------

// Searches grouped by text, with a count and a level from the risk words (the report's bubbles)
function rateSearches(searches = []) {
  const byText = new Map();
  searches.forEach(({ text }) => byText.set(text, (byText.get(text) || 0) + 1));
  return [...byText].map(([text, count]) => {
    const risks = lib.findRisks(text);
    return { text, count, level: risks.length ? worst(risks.map(r => r.level)) : "green", risks };
  }).sort((a, b) => RANK[a.level] - RANK[b.level] || b.count - a.count);
}

// One alert per risk topic. Red if a word is red, or if the child searched it 3 times or more.
function searchAlerts(rated, g) {
  const byTopic = new Map();
  rated.filter(s => s.risks.length).forEach(s => {
    const topic = s.risks[0].topic;
    const t = byTopic.get(topic) || { searches: [], levels: [] };
    t.searches.push(s);
    t.levels.push(s.level);
    byTopic.set(topic, t);
  });
  return [...byTopic].map(([topic, t]) => {
    const a = SEARCH_ALERTS[topic] || SEARCH_ALERTS.personal;
    const total = t.searches.reduce((n, s) => n + s.count, 0);
    const top = t.searches[0];
    return {
      level: worst(t.levels) === "red" || total >= 3 ? "red" : "yellow", type: "search", topic, short: a.short,
      title: a.title,
      detail: `${total === 1 ? "חיפוש אחד" : `${total} חיפושים`} השבוע, למשל: ${t.searches.slice(0, 3).map(s => `"${s.text}"`).join(", ")}.`,
      quote: top.text, highlight: inQuote(top.text, top.risks.map(r => r.word)),
      from: null, why: a.why, suggestion: a.say(g),
    };
  });
}

// ---------- Comments the child wrote ----------

// What a comment was about, by the risk word's topic
const COMMENT_ABOUT = { diet: "דיאטה ורזון", challenge: "אתגר מסוכן", scam: "מטבעות בחינם", selfharm: "פגיעה עצמית", sexual: "תוכן מיני",
  drugs: "וייפ או סמים", scary: "תוכן מפחיד", bullying: "העלבות", stranger: "סודות", personal: "פרטים אישיים" };

// A comment says what the child thinks, not only what they saw. A topic that already has a search alert gets the comment
// as more evidence (and as its quote); any other topic gets an alert of its own.
function commentAlerts(comments, searchAlertList, g) {
  const wrote = g.f ? "כתבה" : "כתב";
  const byTopic = new Map();
  for (const c of comments) {
    const risks = lib.findRisks(c.text);
    if (!risks.length) continue;
    const t = byTopic.get(risks[0].topic) || [];
    t.push({ ...c, risks });
    byTopic.set(risks[0].topic, t);
  }
  const own = [];
  for (const [topic, list] of byTopic) {
    const top = list.find(c => isNight(c.time)) || list[0];
    const when = isNight(top.time) ? ` בשעה ${top.time.slice(11, 16)}` : "";
    const quote = { quote: top.text, highlight: inQuote(top.text, top.risks.map(r => r.word)) };
    const same = searchAlertList.find(a => a.topic === topic);
    if (same) {
      Object.assign(same, quote, { detail: `${same.detail} ${g.name} גם ${wrote} תגובה${when}: "${top.text}".` });
      continue;
    }
    const about = COMMENT_ABOUT[topic] || "נושא רגיש";
    const red = topic === "selfharm" || top.risks.some(r => r.level === "red");
    own.push({
      level: red ? "red" : "yellow", type: "comment", topic, short: `תגובה על ${about}`,
      title: `${g.name} ${wrote} תגובה על ${about}`,
      detail: `${list.length === 1 ? "תגובה אחת" : `${list.length} תגובות`} השבוע${when ? `, אחת מהן${when}` : ""}.`,
      ...quote, from: null,
      why: (SEARCH_ALERTS[topic] || SEARCH_ALERTS.personal).why,
      suggestion: topic === "selfharm" ? SEARCH_ALERTS.selfharm.say(g) : `"ראיתי תגובה שכתבת על ${about}. ${g.lets} נדבר על מה שראית שם?"`,
    });
  }
  return own;
}

// ---------- Screen time and night ----------

function usageAlerts(parsed, g, limit) {
  const { stats, range } = parsed;
  const days = Math.round((new Date(range.to) - new Date(range.from)) / 864e5) + 1;
  const avg = Math.round(stats.minutes / days);
  const alerts = [];
  if (stats.nightPercent >= 10) {
    alerts.push({
      level: stats.nightPercent >= 25 ? "red" : "yellow", type: "night", short: "צפייה בלילה",
      title: "צפייה בשעות הלילה",
      detail: `${stats.nightPercent}% מהצפייה הייתה בין 23:00 ל-06:00.`,
      quote: null, highlight: [], from: null,
      why: "מסך בלילה פוגע בשינה, וילד שלא ישן מספיק מתקשה בריכוז ובמצב הרוח.",
      suggestion: `"${g.lets} נחליט ביחד מתי הטלפון הולך לישון."`,
    });
  }
  const over = days === 7 ? stats.minutesPerDay.filter(m => m > limit).length : null;
  if (avg > limit || over >= 3) {
    alerts.push({
      level: avg > limit * 1.5 ? "red" : "yellow", type: "limit", short: "זמן מסך מעל ההגבלה",
      title: "זמן מסך מעל ההגבלה",
      detail: `בממוצע ${avg} דקות ביום, מול הגבלה של ${limit} דקות.` + (over ? ` ${over} ימים עברו אותה.` : ""),
      quote: null, highlight: [], from: null,
      why: "הרבה זמן מסך בא על חשבון שינה, תנועה וחברים.",
      suggestion: `"${g.lets} נבחר ביחד כמה זמן מסך מתאים ביום, ומה עושים בשאר הזמן."`,
    });
  }
  return { alerts, avg };
}

// ---------- Topics ----------

// YouTube: from the titles. TikTok and Instagram have no titles, so the searches stand in for what was watched.
function topicsOf(parsed) {
  const fromTitles = lib.summarizeTopics(parsed.watched);
  const topics = fromTitles.length ? fromTitles
    : lib.summarizeTopics((parsed.searches || []).map(s => ({ title: s.text })));
  return topics.map(t => ({ name: t.name, percent: t.percent, level: t.level, ...(TOPIC_INFO[t.name] || TOPIC_INFO["אחר"]), examples: t.examples }));
}

// ---------- What goes to the AI ----------

// A message that cannot hurt on its own: 2 words or fewer, or only emoji, with no digits, links or risk words
function isHarmless(text) {
  if (/\d|http|www\./i.test(text) || lib.findRisks(text).length) return false;
  return text.replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/).filter(Boolean).length <= 2;
}

// One chat -> the messages the AI should read. Rules miss what has no known word, so the AI reads every message
// except harmless ones and chats with family only. A short reply of the child still goes when it answers a message
// that goes ("כן" to "תשלחי תמונה?" matters).
function messagesForAI(msgs, family) {
  if (msgs.filter(m => !m.fromChild).every(m => family.includes(m.from.toLowerCase()))) return [];
  const out = [];
  let lastKept = false;
  for (const m of msgs) {
    const keep = !isHarmless(m.text) || (m.fromChild && lastKept);
    if (keep) out.push({ from: m.fromChild ? "child" : m.from, text: m.text });
    lastKept = keep && !m.fromChild;
  }
  return out;
}

// ---------- The whole week ----------

// `review` (optional) gets the rules' message alerts and returns the ones to use: the app adds the AI's alerts there,
// so the score, the areas and the summary count them by the same formulas. Without it, only the rules.
function analyzeWeek(parsed, review = alerts => alerts) {
  const g = forms(parsed.child);
  const limit = parsed.settings?.screenTimeLimitMin || defaultLimit(parsed.child?.age);

  // messages, one chat at a time, in time order
  const chats = new Map();
  (parsed.messages || []).forEach(m => chats.set(m.chat, [...(chats.get(m.chat) || []), m]));
  const family = (parsed.settings?.family || []).map(f => f.toLowerCase());
  const forAIChats = [];
  const ruleAlerts = [];
  for (const [chat, msgs] of chats) {
    ruleAlerts.push(...chatAlerts(chat, msgs, g).alerts);
    const messages = messagesForAI(msgs, family);
    if (messages.length) forAIChats.push({ chat, messages });
  }

  const messageAlerts = review(ruleAlerts);

  const rated = rateSearches(parsed.searches);
  const usage = usageAlerts(parsed, g, limit);
  const searchAlertList = searchAlerts(rated, g);
  const comments = parsed.comments || [];
  const all = [...messageAlerts, ...commentAlerts(comments, searchAlertList, g), ...searchAlertList, ...usage.alerts]
    .sort((a, b) => RANK[a.level] - RANK[b.level] || TYPE_RANK[a.type] - TYPE_RANK[b.type] || topicRank(a.topic) - topicRank(b.topic));

  // a topic turns red when its searches got a red alert (3 diet searches, a deadly challenge)
  const RED_TOPIC = { diet: "דיאטות ודימוי גוף", challenge: "אתגרים ותוכן מפחיד", scary: "אתגרים ותוכן מפחיד" };
  const redNames = all.filter(a => a.type === "search" && a.level === "red").map(a => RED_TOPIC[a.topic]);
  const topics = topicsOf(parsed).map(t => (redNames.includes(t.name) ? { ...t, level: "red" } : t));
  const level = type => worst(all.filter(a => a.type === type).map(a => a.level));
  const score = l => (l === "red" ? 85 : l === "yellow" ? 50 : 10);
  const yellowTopics = topics.filter(t => t.level !== "green").reduce((n, t) => n + t.percent, 0);
  const contentLevel = worst([level("search"), level("comment")]); // what the child sought and wrote
  const areas = {
    messages: clamp(score(level("message")) + 5 * Math.max(0, messageAlerts.filter(a => a.level === "red").length - 1)),
    content: contentLevel === "green" ? clamp(10 + yellowTopics) : clamp(score(contentLevel) + 5 * Math.max(0, all.filter(a => a.type === "search" || a.type === "comment").length - 1)),
    sleep: clamp(10 + parsed.stats.nightPercent * 4),
    screenTime: usage.avg <= limit ? clamp((usage.avg / limit) * 40) : clamp(50 + (usage.avg / limit - 1) * 100),
  };
  const values = Object.values(areas);
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  // the worst area weighs most: one red stranger should pull the score down even if the rest is fine
  const safetyScore = clamp(100 - (0.4 * Math.max(...values) + 0.6 * avg));

  const shorts = [...new Set(all.slice(0, 3).map(a => a.short))];
  const summary = !all.length ? "שבוע רגוע: לא מצאנו משהו מדאיג."
    : all[0].level === "red" ? `יש השבוע דברים שדורשים תשומת לב: ${list(shorts)}.`
    : `רוב השבוע תקין, אבל כדאי לשים לב ל${list(shorts)}.`;

  // searches the word lists know nothing about: neither risky nor in a known topic
  const unknownSearches = rated.filter(s => s.level === "green" && lib.classifyTitle(s.text).name === "אחר").map(s => s.text);
  const aiComments = comments.map(c => c.text).filter(t => !isHarmless(t));
  return {
    summary,
    safetyScore,
    topics,
    searches: rated.slice(0, 14).map(({ text, count, level: l }) => ({ text, count, level: l })),
    alerts: all.slice(0, 4).map(({ short, ...a }) => a), // topic stays: trends.js counts it across weeks
    patterns: lib.patternsOf(parsed), // most watched authors, contacts, longest session, nights
    areas,
    // For the AI: the messages (all but the harmless ones), the searches the lists do not know, and what the rules
    // already found, so the AI can confirm or correct it. null = nothing to send, no AI call at all.
    forAI: forAIChats.length || unknownSearches.length || aiComments.length
      ? {
        child: { age: parsed.child?.age ?? null, gender: parsed.child?.gender ?? null },
        chats: forAIChats,
        searches: unknownSearches,
        comments: aiComments, // the child's own comments, all but the harmless ones
        found: ruleAlerts.map(a => ({ level: a.level, title: a.title, from: a.from })),
      }
      : null,
  };
}

if (typeof module !== "undefined") module.exports = { analyzeWeek, defaultLimit };
