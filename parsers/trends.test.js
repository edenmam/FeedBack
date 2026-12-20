// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict");
const { weekSummary, trendsOf } = require("./trends");

const w = (to, more = {}) => ({ to, minutes: 600, score: 70, nightPercent: 5, alerts: [], authors: [], contacts: [], ...more });
const texts = h => trendsOf(h).map(t => t.text);

test("one week: no trends", () => {
  assert.deepEqual(trendsOf([w("2026-12-09")]), []);
});

test("score falling three weeks in a row", () => {
  const t = trendsOf([w("2026-11-25", { score: 70 }), w("2026-12-02", { score: 60 }), w("2026-12-09", { score: 52 })]);
  assert.deepEqual(t, [{ level: "yellow", text: "ציון הבטיחות יורד שלושה שבועות ברצף: 70, 60, 52." }]);
});

test("the same stranger again is red and comes first", () => {
  const alert = { type: "message", level: "red", topic: "stranger", from: "model.agency_il" };
  const t = trendsOf([w("2026-12-02", { alerts: [alert], minutes: 300 }), w("2026-12-09", { alerts: [alert], minutes: 600 })]);
  assert.equal(t[0].level, "red");
  assert.match(t[0].text, /model\.agency_il.*2 שבועות/);
  assert.match(t[1].text, /עלה ב-100%/);
});

test("diet searches three weeks in a row is a pattern", () => {
  const diet = { type: "search", level: "yellow", topic: "diet", from: null };
  assert.match(texts([w("2026-11-25", { alerts: [diet] }), w("2026-12-02", { alerts: [diet] }), w("2026-12-09", { alerts: [diet] })])[0], /דיאטה כבר 3 שבועות/);
  assert.deepEqual(texts([w("2026-11-25", { alerts: [diet] }), w("2026-12-02"), w("2026-12-09", { alerts: [diet] })]), []);
});

test("a new favourite account and new people", () => {
  const t = texts([w("2026-12-02", { authors: ["Slime Lab"], contacts: ["maya.bff"] }), w("2026-12-09", { authors: ["Glow Girl"], contacts: ["maya.bff", "x"] })]);
  assert.ok(t.some(s => s.includes("Glow Girl")));
  assert.ok(t.some(s => s.includes("בפעם הראשונה: x")));
});

test("weekSummary keeps only the short parts, and old saved weeks (minutes only) still work", () => {
  const s = weekSummary({ range: { to: "2026-12-09" }, stats: { minutes: 692.4, nightPercent: 11 }, safetyScore: 18,
    alerts: [{ type: "search", level: "red", topic: "diet", from: null, title: "x", detail: "y" }],
    patterns: { authors: [{ name: "a" }, { name: "b" }, { name: "c" }, { name: "d" }], contacts: [{ name: "maya" }] } });
  assert.deepEqual(s, { to: "2026-12-09", minutes: 692, score: 18, nightPercent: 11,
    alerts: [{ type: "search", level: "red", topic: "diet", from: null }], authors: ["a", "b", "c"], contacts: ["maya"] });
  assert.doesNotThrow(() => trendsOf([{ to: "2026-12-02", minutes: 500 }, s]));
});
