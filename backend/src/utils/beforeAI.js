// The shape of beforeAI (parsers/analyze.js buildBeforeAI) on the server: check it, keep only its known sections, and
// read its entries as flat lists.

// platform -> where each section is ("Activity.VideoList" is inside Activity, as in riskWarnings.section) -> what it holds
const SECTIONS = {
  youtube: { watchHistory: "titles", searchHistory: "searches" },
  instagram: { watched: "titles", searches: "searches", likes: "likes", comments: "comments", messages: "messages" },
  tiktok: {
    "Activity.VideoList": "titles", "Activity.SearchList": "searches", "Activity.ItemFavoriteList": "titles",
    Comment: "comments", "Direct Messages": "messages",
  },
};
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const sectionOf = (beforeAI, where) => where.split(".").reduce((o, key) => o?.[key], beforeAI);

// What is wrong with it, or null. A missing section is fine; a section that is not a list is not.
function problemWith(beforeAI) {
  if (!isObject(beforeAI)) return "beforeAI must be an object";
  if (!Object.hasOwn(SECTIONS, beforeAI.platform)) return "beforeAI.platform is unknown";
  for (const where of [...Object.keys(SECTIONS[beforeAI.platform]), "riskWarnings"]) {
    const list = sectionOf(beforeAI, where);
    if (list != null && !Array.isArray(list)) return `beforeAI.${where} must be a list`;
  }
  return null;
}

// Only the known sections, each whole, and of the child only age and gender: whatever else the request holds stops here
function knownSections(beforeAI) {
  const { platform, child, range } = beforeAI;
  const out = {
    platform,
    child: {
      age: Number.isFinite(child?.age) ? child.age : null,
      gender: child?.gender === "f" || child?.gender === "m" ? child.gender : null,
    },
    range: DAY.test(range?.from) && DAY.test(range?.to) ? { from: range.from, to: range.to } : null,
  };
  for (const where of Object.keys(SECTIONS[platform])) {
    const list = sectionOf(beforeAI, where) ?? [];
    const [key, inner] = where.split(".");
    if (inner) (out[key] ??= {})[inner] = list;
    else out[key] = list;
  }
  out.riskWarnings = beforeAI.riskWarnings ?? [];
  return out;
}

// Every entry with a text, out of its group, in order: { messages, searches, comments, titles }, each entry as
// { ...entry, text, riskWords: [{ word, topic, level }] } with the warnings about that text (for a message: by that sender in that chat).
function entriesOf(beforeAI) {
  const out = { messages: [], searches: [], comments: [], titles: [] };
  const idOf = (section, e) => JSON.stringify([section, e.text, e.chat ?? null, e.from ?? null]);
  const warnings = new Map();
  for (const w of beforeAI.riskWarnings ?? []) {
    if (!isObject(w)) continue;
    const id = idOf(w.section, w);
    warnings.set(id, [...(warnings.get(id) ?? []), { word: w.word, topic: w.topic, level: w.level }]);
  }
  for (const [where, kind] of Object.entries(SECTIONS[beforeAI.platform])) {
    if (!out[kind]) continue;
    for (const row of sectionOf(beforeAI, where) ?? []) {
      for (const entry of Array.isArray(row?.items) ? row.items : [row]) {
        const text = kind === "titles" ? entry?.title : entry?.text;
        if (typeof text !== "string" || !text) continue;
        const where_ = kind === "messages" ? { chat: entry.chat, from: entry.from } : {};
        out[kind].push({ ...entry, text, riskWords: warnings.get(idOf(where, { text, ...where_ })) ?? [] });
      }
    }
  }
  return out;
}

// What the topics are made of: every message, search, comment and title with a letter or a digit in it, each with its kind.
// A video or a like without a title (Instagram's hold only an account name) is not an entry of entriesOf, so it is not here.
function readableOf(entries) {
  return Object.entries(entries).flatMap(([kind, list]) => list.filter((e) => /[\p{L}\p{N}]/u.test(e.text)).map((e) => ({ ...e, kind })));
}

module.exports = { problemWith, knownSections, entriesOf, readableOf, isObject };
