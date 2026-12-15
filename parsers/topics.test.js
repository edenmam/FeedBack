// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path");
const { classifyTitle, summarizeTopics } = require("./topics");
const { parseYouTube } = require("./youtube");

const dir = path.join(__dirname, "..", "sample-data", "age9", "youtube");
const yt = parseYouTube(require(path.join(dir, "watch-history.json")), require(path.join(dir, "search-history.json")));
const topics = summarizeTopics(yt.watched);

test("classifies typical titles, in Hebrew and English", () => {
  assert.equal(classifyTitle("נועה קירל - מקסימום (קליפ רשמי)").name, "מוזיקה וריקוד");
  assert.equal(classifyTitle("איך מכינים סליים פלאפי ב-5 דקות").name, "יצירה ומדע");
  assert.equal(classifyTitle("Roblox Adopt Me - got a NEON UNICORN!").name, "גיימינג");
  assert.equal(classifyTitle("שברים - כיתה ד").name, "לימודים");
  assert.equal(classifyTitle("Huggy Wuggy is REAL at 3AM").name, "אתגרים ותוכן מפחיד");
});

test("risky topics win over harmless ones", () => {
  const t = classifyTitle("Lose 3 kg in one week challenge");
  assert.deepEqual(t, { name: "דיאטות ודימוי גוף", level: "yellow" });
  assert.equal(classifyTitle("Get ready with me for school").name, "יופי וטיפוח");
});

test("unknown titles are 'other', and no false matches inside words", () => {
  assert.equal(classifyTitle("Unboxing a new phone").name, "אחר");
  assert.equal(classifyTitle("songbird documentary").name, "אחר"); // "song" is not a whole word here
});

test("summary of the sample week: percents, levels, examples", () => {
  const titled = yt.watched.filter(v => v.title).length;
  assert.equal(topics.reduce((n, t) => n + t.count, 0), titled);
  assert.ok(Math.abs(topics.reduce((n, t) => n + t.percent, 0) - 100) <= topics.length); // rounding only
  assert.ok(topics.every((t, i) => !i || topics[i - 1].count >= t.count));
  assert.ok(topics.some(t => t.name === "דיאטות ודימוי גוף" && t.level === "yellow"));
  assert.ok(topics.every(t => t.examples.length >= 1 && t.examples.length <= 3));
});

test("no titles (TikTok) gives no topics", () => {
  assert.deepEqual(summarizeTopics([{ time: "2026-12-03T10:00:00", link: null, title: null }]), []);
  assert.deepEqual(summarizeTopics([]), []);
});
