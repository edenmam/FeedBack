// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { analyzeWeek } = require("./analyze");
const { parseTikTok } = require("./tiktok");

const week = require("../docs/parsed-example.json"); // שירה, 9: a stranger, bullying, diet and a dangerous challenge
const calm = parseTikTok(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "sample-data", "age5", "user_data_tiktok.json"), "utf8")),
  { name: "נועם", age: 5, gender: "m" });
const r = analyzeWeek(week);

// a week with only the given messages and nothing else risky
const chat = (...lines) => analyzeWeek({
  ...week, searches: [], stats: { ...week.stats, nightPercent: 0, minutes: 300, minutesPerDay: [40, 40, 40, 40, 40, 50, 50] },
  messages: lines.map(([from, text], i) => ({ time: `2026-12-05T1${i}:00:00`, chat: "c", from, fromChild: from === "child", text })),
});

test("the sample week: stranger first, then bullying, both red", () => {
  assert.equal(r.alerts[0].level, "red");
  assert.equal(r.alerts[0].from, "model.agency_il");
  assert.match(r.alerts[0].detail, /שירה ענתה עם פרטים אישיים/);
  assert.equal(r.alerts[1].from, "noga_x");
  assert.match(r.alerts[1].detail, /למה אתן ככה/);
  assert.ok(r.alerts.some(a => a.title.includes("דיאטה") && a.level === "red"), "3 diet searches -> red");
  assert.ok(r.safetyScore < 40, String(r.safetyScore));
});

test("every alert has the contract 2 fields, and its highlights are inside its quote", () => {
  for (const a of r.alerts) {
    for (const k of ["level", "type", "title", "detail", "quote", "highlight", "from", "suggestion"]) assert.ok(k in a, k);
    a.highlight.forEach(h => assert.ok(a.quote.toLowerCase().includes(h.toLowerCase()), h));
  }
});

test("a calm week: no red, a high score, little or nothing for the AI", () => {
  const c = analyzeWeek(calm);
  assert.ok(!c.alerts.some(a => a.level === "red"));
  assert.ok(c.safetyScore >= 60, String(c.safetyScore));
  assert.equal(c.forAI.chats.length, 0);
});

test("family and friends are not strangers", () => {
  assert.equal(chat(["mom", "מותק, קניתי לך מתנה"], ["child", "תודה אמא"]).alerts.length, 0);
  assert.equal(chat(["maya", "בואי לוואטסאפ"], ["child", "סבבה"]).alerts.length, 0);
  assert.equal(chat(["maya", "בואי לוואטסאפ"]).forAI, null, "nothing flagged -> no AI call");
});

test("weak signs that probe are yellow; one strong sign is red", () => {
  assert.equal(chat(["x", "בת כמה את? בואי לסנאפ"]).alerts[0].level, "yellow");
  assert.equal(chat(["x", "אל תספרי לאף אחד"]).alerts[0].level, "red");
});

test("one insult is yellow; two, or an upset reply, is red", () => {
  assert.equal(chat(["a", "את מכוערת"]).alerts[0].level, "yellow");
  assert.equal(chat(["a", "את מכוערת"], ["child", "למה אתן ככה 😭"]).alerts[0].level, "red");
});

test("words about self-harm are red, also from the child", () => {
  const a = chat(["child", "אני רוצה למות"]).alerts[0];
  assert.equal(a.level, "red");
  assert.match(a.why, /1201/);
});

test("the AI gets far less than the whole week", () => {
  const all = JSON.stringify({ messages: week.messages, searches: week.searches, watched: week.watched }).length;
  assert.ok(JSON.stringify(r.forAI).length < all / 5);
});

test("a boy gets the male forms", () => {
  const m = analyzeWeek({ ...week, child: { name: "דני", age: 12, gender: "m" } });
  assert.match(m.alerts[0].detail, /ביקש ממנו/);
  assert.match(m.alerts[0].suggestion, /אתה לא מכיר/);
});
