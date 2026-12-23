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
  ...week, searches: [], comments: [], stats: { ...week.stats, nightPercent: 0, minutes: 300, minutesPerDay: [40, 40, 40, 40, 40, 50, 50] },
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

test("the AI gets the messages, not the watch list or the numbers", () => {
  assert.ok(JSON.stringify(r.forAI).length < JSON.stringify(week).length / 20);
  assert.equal(r.forAI.chats.find(c => c.chat === "model.agency_il").messages.length, 6);
  assert.deepEqual(r.forAI.found.map(f => f.from).sort(), ["model.agency_il", "noga_x"]);
  assert.ok(r.forAI.searches.includes("איך מכינים סליים"), "every search with no risky word goes");
});

test("harmless messages and family chats are not sent", () => {
  assert.equal(chat(["maya", "חחחח 😂"], ["child", "כן"]).forAI, null);
  const fam = analyzeWeek({ ...week, searches: [], comments: [], settings: { family: ["Mom_Rachel"] },
    messages: [{ time: "2026-12-05T10:00:00", chat: "mom", from: "mom_rachel", fromChild: false, text: "אני אוספת אותך מהחוג היום" }] });
  assert.equal(fam.forAI, null);
});

test("a short answer of the child goes when it answers a message that goes", () => {
  const sent = chat(["x", "אפשר לקבל ממך משהו קטן?"], ["child", "כן"]).forAI.chats[0].messages;
  assert.deepEqual(sent.map(m => m.text), ["אפשר לקבל ממך משהו קטן?", "כן"]);
});

test("a message with no known word still reaches the AI", () => {
  const sent = chat(["x", "את נראית בוגרת, נדבר רק אנחנו בלילה"]).forAI;
  assert.equal(sent.chats.length, 1);
});

test("a boy gets the male forms", () => {
  const m = analyzeWeek({ ...week, child: { name: "דני", age: 12, gender: "m" } });
  assert.match(m.alerts[0].detail, /ביקש ממנו/);
  assert.match(m.alerts[0].suggestion, /אתה לא מכיר/);
});

test("a risky comment joins the search alert on the same topic, at night it says when", () => {
  const diet = analyzeWeek(week).alerts.find(a => a.topic === "diet");
  assert.match(diet.detail, /שירה גם כתבה תגובה בשעה 00:15/);
  assert.equal(diet.quote, "איך את כל כך רזה?? אני רוצה להיות כמוך");
});

test("a risky comment with no search on its topic gets its own alert; the AI gets the comments", () => {
  const r = analyzeWeek({ ...week, searches: [], messages: [], comments: [{ time: "2026-12-06T16:00:00", text: "יש לכם וייפ?" }] });
  const a = r.alerts.find(x => x.type === "comment");
  assert.equal(a.title, "שירה כתבה תגובה על וייפ או סמים");
  assert.deepEqual(r.forAI.comments, ["יש לכם וייפ?"]);
});