// Tests for utils/topics.js: what the server fixes in the AI's topics. Run from the repo root: node --test backend/test
const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeTopics, problemWithTopics, breakdownOf } = require("../src/utils/topics");

const topic = (name, percent, level = "green", examples = []) => ({ name, percent, level, why: "למה", examples, todo: null });
const percents = (list) => normalizeTopics(list.map((p, i) => topic("נושא " + i, p))).map((t) => t.percent);
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test("percents always add up to exactly 100, in whole numbers", () => {
  assert.deepEqual(percents([50, 30]), [63, 37]); // 80 in total: 62.5 and 37.5
  assert.deepEqual(percents([60, 55]), [52, 48]); // 115 in total
  assert.deepEqual(percents([33.3, 33.3, 33.3]), [34, 33, 33]);
  assert.deepEqual(percents([60, 40]), [60, 40]);
  assert.deepEqual(percents(["70%", -5, null, "30"]), [70, 30]);
  for (const list of [[1, 1, 1, 1, 1, 1, 1], [99.6, 0.4], [0.1, 0.2], [1000, 1]]) assert.equal(percents(list).reduce((a, b) => a + b, 0), 100);
});

test("no topics, or no share at all: no breakdown is made up", () => {
  for (const list of [[], null, "x", [null, 1, {}], [topic("א", 0), topic("ב", 0)]]) {
    assert.deepEqual(normalizeTopics(list), []);
    assert.deepEqual(breakdownOf(normalizeTopics(list)), { green: 0, yellow: 0, red: 0 });
  }
});

test("the breakdown adds up to 100, and a small risky topic does not disappear", () => {
  const topics = normalizeTopics([topic("א", 99.7), topic("ב", 0.2, "red"), topic("ג", 0.1, "yellow"), topic("ד", 0)]);
  assert.deepEqual(breakdownOf(topics), { green: 98, yellow: 1, red: 1 });
  assert.equal(sum(breakdownOf(normalizeTopics([topic("א", 7), topic("ב", 7, "red"), topic("ג", 7, "yellow")]))), 100);
});

test("an unknown level is yellow, never green", () => {
  const levels = ["purple", null, undefined, 1, "", " RED ", "Green"].map((l) => normalizeTopics([{ ...topic("א", 100), level: l }])[0].level);
  assert.deepEqual(levels, ["yellow", "yellow", "yellow", "yellow", "yellow", "red", "green"]);
});

test("names stay as the AI wrote them; red first, then yellow, then green, the biggest first", () => {
  const topics = normalizeTopics([topic("סליים ויצירה", 30), topic("  מוזיקה וקליפים ", 40), topic("מתכוני דיאטה והרזיה", 10, "red"), topic("אתגרים ותוכן מפחיד", 20, "yellow")]);
  assert.deepEqual(topics.map((t) => t.name), ["מתכוני דיאטה והרזיה", "אתגרים ותוכן מפחיד", "מוזיקה וקליפים", "סליים ויצירה"]);
});

test("one name twice is one topic, at the higher level", () => {
  const [t, ...rest] = normalizeTopics([topic("מוזיקה", 50, "green", ["א1"]), topic("מוזיקה", 50, "yellow", ["ב1"])]);
  assert.deepEqual([t.percent, t.level, t.examples, rest.length], [100, "yellow", ["א1", "ב1"], 0]);
});

test("a topic that holds a word from riskWarnings gets at least that level", () => {
  const warnings = [{ word: "vape", text: "how to make a vape at home", level: "yellow" }, { word: "דיאטה", text: "דיאטה מהירה", level: "red" }];
  const levelOf = (name, level, ...examples) => normalizeTopics([topic(name, 100, level, examples)], { warnings })[0].level;
  assert.equal(levelOf("סליים", "green", "how to make slime", "Vape tricks (×3)"), "yellow");
  assert.equal(levelOf("סליים", "green", "a", "b", "c", "vape"), "yellow"); // also past the three examples that are shown
  assert.equal(levelOf("אוכל והדיאטה", "green"), "red");
  assert.equal(levelOf("אוכל", "red", "vape"), "red"); // never lowered
  assert.equal(levelOf("סליים", "green", "vapetown"), "green"); // a whole word only
});

const shown = (topics) => topics.map((t) => [t.name, t.level, t.percent]);
const counted = (name, count, level, riskyCount) => ({ ...topic(name, 1, level), count, riskyCount });

test("percent comes from the number of items, not from the AI's percent", () => {
  const topics = [counted("שיחות יומיומיות", 85, "green"), counted("דיבורים על אלכוהול", 3, "red"), counted("דמי לובאטו", 5, "green")];
  assert.deepEqual(shown(normalizeTopics(topics, { items: 93 })), [["דיבורים על אלכוהול", "red", 3], ["שיחות יומיומיות", "green", 92], ["דמי לובאטו", "green", 5]]);
  // the AI missed 40 ordinary items: the red share is still 3 of 93
  topics[0].count = 45;
  assert.deepEqual(shown(normalizeTopics(topics, { items: 93 }))[0], ["דיבורים על אלכוהול", "red", 3]);
});

test("a topic with a few risky items is split by the AI's own count of them", () => {
  const topics = normalizeTopics([counted("שיחות עם חברים", 88, "red", 3), counted("דמי לובאטו", 5, "green", 0)], { items: 93 });
  assert.deepEqual(shown(topics), [["שיחות עם חברים", "red", 3], ["תוכן יומיומי רגיל", "green", 92], ["דמי לובאטו", "green", 5]]);
  assert.deepEqual(shown(normalizeTopics([counted("חרם", 40, "red", 40)], { items: 40 })), [["חרם", "red", 100]]); // really all of it
});

test("a risky word moves only its own items out of a big green topic", () => {
  const warnings = [1, 2, 3].map((item) => ({ item, word: "להשתכר", text: "x" + item, level: "red", name: "אלכוהול ושתייה", why: "למה", todo: "מה" }));
  const topics = normalizeTopics([{ ...counted("שיחות עם חברים", 88, "green"), examples: ["הצעה להשתכר", "שיעורי בית"] }, counted("דמי לובאטו", 5, "green")], { warnings, items: 93 });
  assert.deepEqual(shown(topics), [["אלכוהול ושתייה", "red", 3], ["שיחות עם חברים", "green", 92], ["דמי לובאטו", "green", 5]]);
  assert.deepEqual([topics[0].examples, topics[1].examples, topics[0].todo], [["הצעה להשתכר"], ["שיעורי בית"], "מה"]);
});

test("a risky topic that holds most items with nothing to show for it is a reason to ask again", () => {
  const big = [topic("שיחות עם חברים", 95, "red"), topic("דמי לובאטו", 5)];
  assert.equal(problemWithTopics(big, { items: 93, flagged: 3 }), "mixed");
  assert.equal(problemWithTopics(big, { items: 93, flagged: 30 }), null);
  assert.equal(problemWithTopics(big, { items: 5, flagged: 1 }), null); // a small file
  assert.equal(problemWithTopics([], { items: 5, flagged: 0 }), "empty");
});
