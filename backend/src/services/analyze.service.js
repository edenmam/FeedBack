// beforeAI (parsers/analyze.js buildBeforeAI) -> the AI's report (contract 2, without the numbers).
// Mock mode: the example report. AI mode: hide the names, one AI call, the rules, and the real names back.
// Nothing here is stored or logged.
const fs = require("fs");
const config = require("../config");
const { SYSTEM_PROMPT } = require("../prompts");
const { entriesOf, isObject, knownSections } = require("../utils/beforeAI");
const { createAnonymizer } = require("./anonymize.service");
const openai = require("./openai.client");
const { applyRules } = require("./rules.service");

// The fields every AI answer must have (contract 2, besides child, range and stats)
const REPORT_FIELDS = ["summary", "safetyScore", "topics", "searches", "alerts", "areas"];

// names: { child, others, typed } to hide: this child's and the parent's other children's names in the database, and the
// name typed in the upload form. The numbers (stats) never come here: the app has them.
async function analyze({ beforeAI, period = null }, names = {}) {
  const report = config.openai.enabled ? await analyzeWithAI({ beforeAI, period }, names) : await mockReport();
  const { child, range } = knownSections(beforeAI);
  return { child, range, ...withoutCopied(report) };
}

// Mock mode: wait a second like a real call, then answer with the example report
async function mockReport() {
  await new Promise((r) => setTimeout(r, 1000));
  return JSON.parse(fs.readFileSync(config.paths.exampleReport, "utf8"));
}

// Real mode: one AI call, then the rules, both without a real name
async function analyzeWithAI({ beforeAI, period }, names) {
  const { input, restore } = buildAIInput({ beforeAI, period }, names);
  const report = await openai.chatJson({ system: SYSTEM_PROMPT, user: JSON.stringify(input) });
  for (const k of REPORT_FIELDS) {
    if (!(k in report)) throw new Error(`התשובה של ה-AI חסרה את השדה ${k}`);
  }
  return restore(applyRules(report, input));
}

// -> { input, restore }. input: a copy of beforeAI with every entry whole and every name replaced (child1, user1, chat1).
// restore(report): the report with the real names back.
function buildAIInput({ beforeAI, period = null }, names = {}) {
  const real = knownSections(beforeAI);
  const { platform, child, range, riskWarnings, ...sections } = real;
  const anon = createAnonymizer({ childName: names.child ?? names.typed, otherNames: names.others });
  anon.isChild(names.typed);

  const { messages } = entriesOf(real);
  const own = new Set(messages.filter((m) => m.fromChild).map((m) => m.from)); // the child's own usernames
  own.forEach((name) => anon.isChild(name));
  // The fields that hold a name and nothing else -> its stand-in. On Instagram an author is an account's username, maybe a
  // friend's; on YouTube it is the public name of a channel, which stays.
  const standIn = {
    chat: (v) => anon.idOf("chat", v),
    from: (v) => (own.has(v) ? "child1" : anon.idOf("user", v)),
    ...(platform === "instagram" && { author: (v) => anon.idOf("user", v, { person: false }) }),
  };
  // a chat where only the child wrote is named after the other person, who is not a sender anywhere
  const answered = new Set(messages.filter((m) => !m.fromChild).map((m) => m.chat));
  for (const { chat } of messages) if (chat && typeof chat === "string" && !answered.has(chat)) anon.idOf("user", chat);
  // once only to meet every person and chat, so a name is replaced also in a text before its owner's first message
  hideNames([sections, riskWarnings], anon, standIn);

  const input = {
    period, platform, child, range,
    ...hideNames(sections, anon, standIn),
    // section, topic and level are our own words, not text from the export
    riskWarnings: riskWarnings.filter(isObject).map((w) => ({ ...hideNames(w, anon, standIn), section: w.section, topic: w.topic, level: w.level })),
  };
  return { input, restore: (report) => restoreNames(report, anon, entriesOf(input), entriesOf(real)) };
}

// Our own field names (buildBeforeAI and the parsers). Any other key could be a chat name, so names are replaced in it too.
const FIELDS = new Set(["count", "items", "time", "title", "text", "link", "author", "chat", "from", "fromChild", "platform",
  "word", "topic", "level", "section", "watchHistory", "searchHistory", "watched", "searches", "likes", "comments", "messages",
  "Activity", "VideoList", "SearchList", "ItemFavoriteList", "Comment", "Direct Messages"]);

// A copy of any value with the names replaced in every string inside it
function hideNames(value, anon, standIn, key = null) {
  if (typeof value === "string") {
    if (key === "time") return value;
    return value && Object.hasOwn(standIn, key) ? standIn[key](value) : anon.text(value, { details: key !== "link" });
  }
  if (Array.isArray(value)) return value.map((v) => hideNames(v, anon, standIn));
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [FIELDS.has(k) ? k : anon.text(k), hideNames(v, anon, standIn, k)]));
}

// The real names back in every string of the report. A quote becomes the real entry it was copied from, word for word:
// the stand-in alone does not say how the name was written there ("שירה" or "שירה כהן").
function restoreNames(report, anon, sent, real) {
  const flat = (e) => [...e.messages, ...e.searches, ...e.comments, ...e.titles];
  const sentList = flat(sent), realList = flat(real);
  const same = (s) => s.replace(/\s+/g, " ").trim();
  const back = (v) => typeof v === "string" ? anon.back(v)
    : Array.isArray(v) ? v.map(back)
    : isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, back(x)])) : v;
  const realQuote = ({ quote, from }) => {
    const q = typeof quote === "string" ? same(quote) : "";
    if (!q) return null;
    const find = (ok) => sentList.findIndex((e) => (!from || e.from === from) && ok(same(e.text)));
    const exact = find((t) => t === q);
    const i = exact >= 0 ? exact : find((t) => t.includes(q));
    return i < 0 ? anon.back(quote) : realList[i].text;
  };
  return { ...back(report), summary: anon.back(withoutQuotes(report.summary, sent)), alerts: report.alerts.map((a) => ({ ...back(a), quote: realQuote(a) })) };
}

// The summary is saved and shown as the AI's own words, so a message or comment copied into it becomes "…": every 4 words in
// a row that are also in one, or a whole message of 3 words.
function withoutQuotes(summary, { messages, comments }) {
  if (typeof summary !== "string") return "";
  const wordsOf = (s) => [...s.matchAll(/[\p{L}\p{N}_]+(?:['"׳״.@-]+[\p{L}\p{N}_]+)*/gu)].map((m) => ({ at: m.index, end: m.index + m[0].length, w: m[0].toLowerCase() }));
  const runs = new Set();
  for (const { text } of [...messages, ...comments]) {
    const w = wordsOf(text).map((x) => x.w);
    if (w.length === 3) runs.add(w.join(" "));
    for (let i = 0; i + 4 <= w.length; i++) runs.add(w.slice(i, i + 4).join(" "));
  }
  const words = wordsOf(summary);
  const copied = words.map(() => false);
  for (const n of [3, 4])
    for (let i = 0; i + n <= words.length; i++) if (runs.has(words.slice(i, i + n).map((x) => x.w).join(" "))) copied.fill(true, i, i + n);
  let out = "", from = 0;
  words.forEach((x, i) => {
    if (!copied[i]) return;
    if (!copied[i - 1]) out += summary.slice(from, x.at) + "…";
    from = x.end;
  });
  return out + summary.slice(from);
}

function withoutCopied({ child, range, stats, ...rest }) {
  return rest;
}

module.exports = { analyze, buildAIInput };
