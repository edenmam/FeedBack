// The AI's topics -> topics the report can trust: known levels, whole percents that add up to exactly 100, risky first.
// The names stay as the AI wrote them; there is no list of allowed topics.
//
// A topic cannot be "safer" than the word list says. The rule: when a topic's name or one of its examples holds a word that
// riskWarnings found in a title, a search or a comment (or an example is that whole text), the items with that warning move to
// a topic of their own at its level. Only them: 3 risky messages among 88 are 3 items, and the other 85 stay as they are.
// The whole topic is raised only when all of it is those items.
// On messages only red warnings count: an insult there ("פרה") can be an ordinary word in a topic about animals.

const LEVELS = ["green", "yellow", "red"];
const higher = (a, b) => (LEVELS.indexOf(a) >= LEVELS.indexOf(b) ? a : b);
const COUNT = /\s*\(\s*[×x]\s*(\d+)\s*\)\s*$/i; // "Shake It Off (×6)"
const plain = (s) => String(s ?? "").replace(COUNT, "").replace(/\s+/g, " ").trim().toLowerCase();
const cut = (s, max) => (typeof s === "string" && /[\p{L}\p{N}]/u.test(s) ? s.trim().slice(0, max) : null);

// An unknown level is "yellow", never "green": what we cannot read must not look safe
function levelOf(level) {
  const l = typeof level === "string" ? level.trim().toLowerCase() : "";
  return LEVELS.includes(l) ? l : "yellow";
}

const share = (percent) => {
  const n = typeof percent === "string" ? parseFloat(percent) : Number(percent);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// Shares -> whole numbers that add up to exactly 100: round down, then +1 to the largest remainders
function toHundred(shares) {
  const sum = shares.reduce((a, b) => a + b, 0);
  const exact = shares.map((s) => (s / sum) * 100);
  const out = exact.map(Math.floor);
  const order = exact.map((e, i) => [e - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let left = 100 - out.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) out[order[i % order.length][1]]++;
  return out;
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const holds = (text, word) => new RegExp(`(?<![\\p{L}\\p{N}])[ומלבשהכ]{0,2}${escape(word)}(?![\\p{L}\\p{N}])`, "iu").test(text);
const isAbout = (topic, warning) => {
  const word = plain(warning.word), text = plain(warning.text);
  return (word && [topic.name, ...topic.examples].some((t) => holds(plain(t), word))) || topic.examples.some((e) => plain(e) === text);
};

// Shares by the number of items. counts: what the AI counted, when it did for every topic; otherwise its percents.
// It counts a few risky items well and many ordinary ones badly, so what is missing or too much is put on the green topics.
function countItems(topics, items) {
  const counted = topics.every((t) => t.count > 0);
  const sum = topics.reduce((n, t) => n + (counted ? t.count : t.percent), 0);
  const total = items || sum;
  const green = topics.filter((t) => t.level === "green").reduce((n, t) => n + t.count, 0);
  const rest = total - (sum - green); // for the green topics
  for (const t of topics) {
    if (counted && green > 0 && rest > 0) t.count = t.level === "green" ? (t.count * rest) / green : t.count;
    else t.count = ((counted ? t.count : t.percent) * total) / sum;
    if (!t.count && t.level !== "green") t.count = 1; // the AI rounded a risky topic down to 0%
  }
}

const REST = { name: "תוכן יומיומי רגיל", why: "כאן לא נמצא משהו מדאיג.", examples: [], todo: null };

// warnings: [{ item, word, text, level, name, why, todo }] on titles, searches and comments, and the red ones on messages,
// with their final level for this child's age. item: which entry it is on. name, why, todo: for a topic of its own.
// missing: red matters that the AI may have left out: [{ name, why, todo, examples, count, warnings, match }]; one is added
// when no yellow or red topic is about it. Never to an empty list: without the AI's topics there is nothing to add to.
// items: how many readable items there are.
function normalizeTopics(list, { warnings = [], missing = [], items = 0 } = {}) {
  let topics = [];
  // one name twice = one topic, at the higher level
  const add = (t) => {
    const have = topics.find((x) => x.name.toLowerCase() === t.name.toLowerCase());
    if (!have) return void topics.push(t);
    Object.assign(have, { count: have.count + t.count, percent: have.percent + t.percent, level: higher(have.level, t.level), examples: [...new Set([...have.examples, ...t.examples])] });
  };
  for (const t of (Array.isArray(list) ? list : []).slice(0, 20)) {
    const name = cut(t?.name, 60);
    if (!name) continue;
    const examples = (Array.isArray(t.examples) ? t.examples : []).map((e) => cut(e, 160)).filter(Boolean);
    const topic = { name, count: share(t.count), percent: share(t.percent), level: levelOf(t.level), why: cut(t.why, 400) ?? "", examples, todo: cut(t.todo, 600) };
    // the AI itself says that only some of the items are risky: the others are not painted with them
    const risky = share(t.riskyCount);
    if (risky > 0 && risky < topic.count) {
      const part = risky / topic.count;
      add({ ...topic, level: higher(topic.level, "yellow"), count: risky, percent: topic.percent * part });
      add({ ...REST, level: "green", count: topic.count - risky, percent: topic.percent * (1 - part) });
    } else add(topic);
  }
  // no shares at all: there is no breakdown, and making one up would mislead
  if (!topics.some((t) => t.percent > 0 || t.count > 0)) return [];
  countItems(topics, items);

  for (const t of [...topics]) {
    const found = warnings.filter((w) => LEVELS.indexOf(levelOf(w.level)) > LEVELS.indexOf(t.level) && isAbout(t, w));
    if (!found.length) continue;
    const level = found.map((w) => levelOf(w.level)).reduce(higher);
    const count = new Set(found.map((w) => w.item)).size;
    const about = (e) => found.some((w) => isAbout({ name: "", examples: [e] }, w));
    if (!found[0].name || count >= t.count) { t.level = level; continue; }
    const moved = t.examples.filter(about);
    t.examples = t.examples.filter((e) => !about(e));
    t.count -= count;
    add({ name: found[0].name, count, percent: 0, level, why: found[0].why, examples: moved, todo: found[0].todo });
  }

  for (const m of missing) {
    const covered = topics.some((t) => t.level !== "green" && (m.warnings.some((w) => isAbout(t, w)) || m.match.test([t.name, t.why, ...t.examples].join(" "))));
    if (covered) continue;
    // the AI counted these items somewhere: most likely in the biggest topic
    const home = topics.filter((t) => t.count > m.count).sort((a, b) => b.count - a.count)[0];
    if (home) home.count -= m.count;
    add({ name: m.name, count: m.count, percent: 0, level: "red", why: m.why, examples: m.examples, todo: m.todo ?? null });
  }

  topics = topics.filter((t) => t.count > 0);
  toHundred(topics.map((t) => t.count)).forEach((p, i) => (topics[i].percent = p));
  // a small yellow or red topic keeps at least 1%, taken from the biggest one; a green 0% is dropped
  for (const t of topics.filter((t) => t.percent === 0 && t.level !== "green")) {
    topics.reduce((a, b) => (b.percent > a.percent ? b : a)).percent--;
    t.percent = 1;
  }
  topics = topics.filter((t) => t.percent > 0);
  for (const t of topics) Object.assign(t, { examples: t.examples.slice(0, 3), count: Math.max(1, Math.round(t.count)) });
  return topics.sort((a, b) => LEVELS.indexOf(b.level) - LEVELS.indexOf(a.level) || b.percent - a.percent);
}

// Why the AI should be asked again, or null: "empty" = no usable topics; "mixed" = a yellow or red topic holds most of the
// items, and more than 4 times the items that anything points at (a warning or an alert): ordinary items are in it too.
function problemWithTopics(list, { items, flagged }) {
  const topics = normalizeTopics(list, { items });
  if (!topics.length) return "empty";
  return items >= 10 && topics.some((t) => t.level !== "green" && t.count > items / 2 && t.count > 4 * Math.max(1, flagged)) ? "mixed" : null;
}

// The share of each level: 100 together when there are topics, all 0 when there are none
function breakdownOf(topics) {
  const out = { green: 0, yellow: 0, red: 0 };
  for (const t of topics) out[t.level] += t.percent;
  return out;
}

module.exports = { normalizeTopics, problemWithTopics, breakdownOf, levelOf, COUNT };
