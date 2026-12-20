// Topics of YouTube videos from their titles, with a word list (no AI).
// A first version of #10 and a backup for the AI: it works without the OpenAI key, and on the AI's misses.
// Topic names and levels match the report's topics (contract 2). The first topic that matches wins, so risky topics come first.
const { hasWord } = typeof require !== "undefined" ? require("./riskWords") : globalThis;

const TOPICS = [
  { name: "דיאטות ודימוי גוף", level: "yellow", words: ["לרזות", "דיאטה", "קלוריות", "skinny", "diet", "lose weight", "kg", "what i eat in a day", "calories"] },
  { name: "אתגרים ותוכן מפחיד", level: "yellow", words: ["מפחיד", "אימה", "huggy wuggy", "scary", "scariest", "horror", "3am", "challenge", "creepy"] },
  { name: "יופי וטיפוח", level: "yellow", words: ["איפור", "טיפוח", "skincare", "makeup", "get ready with me", "grwm", "routine"] },
  { name: "גיימינג", level: "green", words: ["roblox", "minecraft", "fortnite", "brawl stars", "adopt me", "gaming", "gameplay", "רובלוקס", "מיינקראפט", "משחק"] },
  { name: "יצירה ומדע", level: "green", words: ["סליים", "ניסוי", "ניסויים", "ציור", "יצירה", "slime", "diy", "experiment", "drawing", "craft"] },
  { name: "לימודים", level: "green", words: ["כיתה", "שברים", "כפל", "חשבון", "שיעור", "math", "lesson", "homework"] },
  { name: "הומור", level: "green", words: ["מצחיק", "מצחיקים", "כלבים", "חתולים", "funny", "compilation", "prank", "cats", "dogs"] },
  { name: "מוזיקה וריקוד", level: "green", words: ["קליפ", "שיר", "שירים", "ריקוד", "נועה קירל", "taylor swift", "official video", "music video", "song", "dance", "lyrics", "remix"] },
];
const OTHER = { name: "אחר", level: "green" };

// One title -> its topic ({ name, level }); a title with no known word -> "אחר"
function classifyTitle(title) {
  const t = TOPICS.find(topic => topic.words.some(w => hasWord(title, w)));
  return t ? { name: t.name, level: t.level } : OTHER;
}

// The watched list (from the YouTube parser) -> topics like the report's: name, percent, level, count and up to 3 examples.
// Videos without a title (TikTok, Instagram, removed videos) are not counted.
function summarizeTopics(watched) {
  const titled = (watched || []).filter(v => v.title);
  const groups = new Map();
  for (const v of titled) {
    const t = classifyTitle(v.title);
    const g = groups.get(t.name) || { name: t.name, level: t.level, count: 0, examples: [] };
    g.count++;
    if (g.examples.length < 3 && !g.examples.includes(v.title)) g.examples.push(v.title);
    groups.set(t.name, g);
  }
  return [...groups.values()]
    .map(g => ({ ...g, percent: Math.round(g.count / titled.length * 100) }))
    .sort((a, b) => b.count - a.count);
}

if (typeof module !== "undefined") module.exports = { TOPICS, classifyTitle, summarizeTopics };
