// beforeAI (parsers/analyze.js buildBeforeAI) -> the AI's report (contract 2, without the numbers).
// Mock mode: the example report. AI mode: hide the names, one AI call, the rules, and the real names back.
// Nothing here is stored or logged.
const fs = require("fs");
const config = require("../config");
const { SYSTEM_PROMPT } = require("../prompts");
const { entriesOf, isObject, knownSections, readableOf } = require("../utils/beforeAI");
const { createAnonymizer } = require("./anonymize.service");
const { COUNT, problemWithTopics } = require("../utils/topics");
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

// Both AI calls together: the app stops waiting after 65 seconds, and then the whole AI answer is lost
const TIME_FOR_AI = 58000;

// Real mode: one AI call (two when its topics cannot be used), then the rules, all without a real name
async function analyzeWithAI({ beforeAI, period }, names) {
  const { input, restore } = buildAIInput({ beforeAI, period }, names);
  const items = readableOf(entriesOf(input));
  const user = aboutChild(input.child) + aboutContent(items) + JSON.stringify(input);
  const start = Date.now();
  const report = await openai.chatJson({ system: SYSTEM_PROMPT, user, timeout: TIME_FOR_AI });
  for (const k of REPORT_FIELDS) {
    if (!(k in report)) throw new Error(`התשובה של ה-AI חסרה את השדה ${k}`);
  }
  if (items.length) {
    const quoted = new Set((Array.isArray(report.alerts) ? report.alerts : []).map((a) => a?.quote));
    const about = { items: items.length, flagged: items.filter((e) => e.riskWords.length || quoted.has(e.text)).length };
    const problem = problemWithTopics(report.topics, about);
    if (problem) report.topics = await askForTopics(problem, { user, about, timeout: TIME_FOR_AI - (Date.now() - start) }) ?? report.topics;
  }
  return restore(applyRules(report, input));
}

const ASK_AGAIN = {
  empty: "Your previous answer had no usable topics. Fill them this time, each with its count and percent.\n",
  mixed: "In your previous answer one yellow or red topic held most of the items, ordinary ones too. Split it: only the items that are a concern in themselves stay in it, and the ordinary ones go to green topics. If they really are all a concern, keep it.\n",
};

// There is something to read, and the AI gave no usable topics or put ordinary items in a risky one: ask once more, and
// take only the topics. null = keep the first ones. The first answer's alerts stay whatever happens here.
// The log has counts only, no content.
async function askForTopics(problem, { user, about, timeout }) {
  const log = `[analyze] topics are ${problem}, ${about.items} readable items`;
  if (timeout < 10000) {
    console.warn(`${log}: no time to ask again`);
    return null;
  }
  console.warn(`${log}: asking once more`);
  try {
    const { topics } = await openai.chatJson({ system: SYSTEM_PROMPT, user: ASK_AGAIN[problem] + user, timeout });
    const still = problemWithTopics(topics, about);
    if (still) console.warn(`[analyze] topics are still ${still}`);
    return still === "empty" ? null : topics;
  } catch (e) {
    console.warn("[analyze] asking again failed:", e.message);
    return null;
  }
}

// One line on how much there is to read, counted here, so a small file still gets topics. Nothing when there is no text.
function aboutContent(items) {
  if (!items.length) return "";
  const kinds = [["messages", "messages"], ["searches", "searches"], ["comments", "comments"], ["titles", "video titles"]]
    .map(([kind, name]) => [items.filter((e) => e.kind === kind).length, name]).filter(([n]) => n).map(([n, name]) => `${name}: ${n}`);
  return `Readable items: ${items.length} (${kinds.join(", ")}). "topics" MUST NOT be empty: it covers all of them, messages too. The counts of the topics add up to ${items.length}, and risky items are in small topics of their own, apart from the ordinary ones.\n`;
}

// One line before the JSON, so the age is not lost inside a long export. Nothing when the age is unknown.
function aboutChild({ age, gender }) {
  if (age === null) return "";
  return `The child (child1) is ${age} years old${gender ? `, a ${gender === "f" ? "girl" : "boy"}` : ""}.\n`;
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
  return { input, restore: (report) => restoreNames(report, anon, entriesOf(input), entriesOf(real), repeatsOf(input)) };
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
function restoreNames(report, anon, sent, real, repeats) {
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
  // the AI's own words: names back, and no message or comment copied into them
  const withoutQuotes = quoteGuard(sent);
  const ownWords = (s) => (typeof s === "string" ? anon.back(withoutQuotes(s)) : s);
  // a search or a video title -> the real one, word for word; undefined when it is neither
  const contentOf = (e) => [...e.searches, ...e.titles];
  const sentContent = new Map(contentOf(sent).map((e, i) => [same(e.text), contentOf(real)[i].text]));
  const bare = (s) => (s.match(/[\p{L}\p{N}_]+/gu) ?? []).join(" ").toLowerCase();
  const privateTexts = new Set([...sent.messages, ...sent.comments].map((e) => bare(e.text)));
  // A search or a title is shown as it was written, with the count from the export. Anything else is the AI's own words;
  // one that is only a copied message or comment, however short, is dropped (null).
  const example = (e) => {
    const plain = e.replace(COUNT, "");
    const known = sentContent.get(same(plain));
    if (known === undefined && privateTexts.has(bare(plain))) return null;
    const count = known === undefined ? Number(e.match(COUNT)?.[1]) : repeats.get(same(plain));
    const text = known ?? ownWords(plain);
    return /[\p{L}\p{N}]/u.test(text) ? text + (count > 1 ? ` (×${count})` : "") : null;
  };
  const topicName = (s) => (/\p{L}/u.test(ownWords(s)) ? ownWords(s) : "תוכן נוסף");
  return {
    ...back(report),
    summary: ownWords(report.summary) ?? "",
    topics: report.topics.map((t) => ({ ...t, name: topicName(t.name), why: ownWords(t.why), todo: ownWords(t.todo), examples: t.examples.map(example).filter(Boolean) })),
    searches: report.searches.map((s) => ({ ...s, text: sentContent.get(same(s.text)) ?? anon.back(s.text) })),
    alerts: report.alerts.map((a) => ({ ...back(a), quote: realQuote(a) })),
  };
}

// text of a search or a title -> how many times its group appeared
function repeatsOf(input) {
  const out = new Map();
  for (const list of [...Object.values(input), ...Object.values(input.Activity ?? {})])
    for (const group of Array.isArray(list) ? list : [])
      for (const e of Array.isArray(group?.items) ? group.items : []) {
        const text = e?.title ?? e?.text;
        if (typeof text === "string") out.set(text.replace(/\s+/g, " ").trim(), group.items.length);
      }
  return out;
}

// The summary and the topics are saved and shown as the AI's own words, so a message or comment copied into them becomes "…":
// every 4 words in a row that are also in one, or a whole message of 3 words. -> a function that cleans one text
function quoteGuard({ messages, comments }) {
  const wordsOf = (s) => [...s.matchAll(/[\p{L}\p{N}_]+(?:['"׳״.@-]+[\p{L}\p{N}_]+)*/gu)].map((m) => ({ at: m.index, end: m.index + m[0].length, w: m[0].toLowerCase() }));
  const runs = new Set();
  for (const { text } of [...messages, ...comments]) {
    const w = wordsOf(text).map((x) => x.w);
    if (w.length === 3) runs.add(w.join(" "));
    for (let i = 0; i + 4 <= w.length; i++) runs.add(w.slice(i, i + 4).join(" "));
  }
  return (s) => {
    const words = wordsOf(s);
    const copied = words.map(() => false);
    for (const n of [3, 4])
      for (let i = 0; i + n <= words.length; i++) if (runs.has(words.slice(i, i + n).map((x) => x.w).join(" "))) copied.fill(true, i, i + n);
    let out = "", from = 0;
    words.forEach((x, i) => {
      if (!copied[i]) return;
      if (!copied[i - 1]) out += s.slice(from, x.at) + "…";
      from = x.end;
    });
    return out + s.slice(from);
  };
}

function withoutCopied({ child, range, stats, ...rest }) {
  return rest;
}

module.exports = { analyze, buildAIInput };
