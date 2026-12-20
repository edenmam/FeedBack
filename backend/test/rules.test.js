// Baseline tests for applyRules (backend/src/controllers/analyze.controller.js): what the server fixes in the AI's answer.
// They pin today's behaviour so the refactor can move the code without changing it. No OpenAI call.
// Run from the repo root: node --test backend/test
const test = require("node:test");
const assert = require("node:assert/strict");

// Mock mode and no Supabase for this process too, whatever is in .env (an empty value wins over .env)
process.env.OPENAI_API_KEY = "";
process.env.SUPABASE_URL = "";
process.env.SUPABASE_PUBLISHABLE_KEY = "";
const { applyRules } = require("../src/controllers/analyze.controller");

// The input the server sends to the AI, with riskWords written by hand so the test does not depend on the word list
function input(over = {}) {
  return {
    platform: "tiktok",
    child: { age: 9, gender: "f" },
    daysInReport: 7,
    screenTimeLimitMin: null,
    daysOverLimit: 0,
    stats: { videos: 100, minutes: 40, avgMinutesPerDay: 6, nightPercent: 5 },
    searches: [
      { time: "2026-12-03T16:00:00", text: "דיאטה לילדות", riskWords: [{ word: "דיאטה", topic: "diet", level: "yellow" }] },
      { time: "2026-12-04T16:00:00", text: "blackout challenge", riskWords: [{ word: "blackout challenge", topic: "challenge", level: "yellow" }] },
      { time: "2026-12-05T16:00:00", text: "מיינקראפט" },
    ],
    messages: [
      { time: "2026-12-03T20:00:00", chat: "stranger1", from: "stranger1", text: "אל תספרי לאמא", riskWords: [{ word: "אל תספרי", topic: "stranger", level: "red" }] },
    ],
    ...over,
  };
}

// An AI answer with the mistakes the rules are there to fix
function aiAnswer() {
  return {
    summary: "סיכום",
    safetyScore: 90,
    topics: [
      { name: "גיימינג", percent: 50, level: "green", why: "", examples: ["מיינקראפט"], todo: null },
      { name: "דיאטות ודימוי גוף", percent: 0, level: "yellow", why: "", examples: ["דיאטה לילדות"], todo: null },
    ],
    searches: [
      { text: "דיאטה לילדות", count: 1, level: "yellow" },
      { text: "מיינקראפט", count: 1, level: "green" },
    ],
    alerts: [
      { level: "yellow", type: "message", title: "זר", detail: "", quote: "אל תספרי לאמא", highlight: ["אל תספרי", "לא בציטוט"], from: "stranger1", suggestion: "" },
      { level: "yellow", type: "message", title: "זר שוב", detail: "", quote: "עוד הודעה", highlight: [], from: "stranger1", suggestion: "" },
      { level: "red", type: "night", title: "לילה", detail: "", quote: null, highlight: [], from: null, suggestion: "" },
      { level: "yellow", type: "limit", title: "הגבלה", detail: "", quote: null, highlight: [], from: null, suggestion: "" },
    ],
    areas: { messages: 10, content: 10, sleep: 10, screenTime: 10 },
  };
}

test("one alert per sender, raised to the word's level, highlight only words in the quote", () => {
  const r = applyRules(aiAnswer(), input());
  const fromStranger = r.alerts.filter((a) => a.from === "stranger1");
  assert.equal(fromStranger.length, 1);
  assert.equal(fromStranger[0].level, "red");
  assert.equal(fromStranger[0].quote, "אל תספרי לאמא");
  assert.deepEqual(fromStranger[0].highlight, ["אל תספרי"]);
});

test("each risky search topic gets one alert; under 13, diet and challenges are red", () => {
  const r = applyRules(aiAnswer(), input());
  const searchAlerts = r.alerts.filter((a) => a.type === "search");
  assert.deepEqual(searchAlerts.map((a) => a.quote).sort(), ["blackout challenge", "דיאטה לילדות"].sort());
  assert.ok(searchAlerts.every((a) => a.level === "red"));
  assert.equal(r.searches.find((s) => s.text === "דיאטה לילדות").level, "red");
  assert.deepEqual(r.searches.find((s) => s.text === "blackout challenge"), { text: "blackout challenge", count: 1, level: "red" });
  assert.equal(r.searches.find((s) => s.text === "מיינקראפט").level, "green");
});

test("at 13 and over, the word list level is kept for diet and challenges", () => {
  const r = applyRules(aiAnswer(), input({ child: { age: 14, gender: "m" } }));
  const diet = r.alerts.find((a) => a.type === "search" && a.quote === "דיאטה לילדות");
  assert.equal(diet.level, "yellow");
});

test("night and limit alerts follow the numbers, not the AI", () => {
  let r = applyRules(aiAnswer(), input()); // night 5%, no limit
  assert.equal(r.alerts.some((a) => a.type === "night"), false);
  assert.equal(r.alerts.some((a) => a.type === "limit"), false);

  const noNight = aiAnswer();
  noNight.alerts = noNight.alerts.filter((a) => a.type !== "night" && a.type !== "limit");
  r = applyRules(noNight, input({ stats: { ...input().stats, nightPercent: 12 }, screenTimeLimitMin: 60, daysOverLimit: 2 }));
  const night = r.alerts.find((a) => a.type === "night");
  assert.equal(night.level, "yellow");
  assert.match(night.suggestion, /בואי/); // a girl
  const limit = r.alerts.find((a) => a.type === "limit");
  assert.equal(limit.level, "yellow");
  assert.match(limit.title, /2 ימים/);

  r = applyRules(noNight, input({ stats: { ...input().stats, nightPercent: 25 } }));
  assert.equal(r.alerts.find((a) => a.type === "night").level, "red");
});

test("alerts are sorted red first", () => {
  const r = applyRules(aiAnswer(), input({ stats: { ...input().stats, nightPercent: 12 } }));
  const order = r.alerts.map((a) => a.level);
  assert.deepEqual(order, [...order].sort((a, b) => ["red", "yellow", "green"].indexOf(a) - ["red", "yellow", "green"].indexOf(b)));
});

test("topic percents add up to 100; a missing red topic is added", () => {
  const r = applyRules(aiAnswer(), input());
  assert.equal(r.topics.reduce((a, t) => a + t.percent, 0), 100);
  assert.equal(r.topics.find((t) => t.name === "דיאטות ודימוי גוף").level, "red");
  const challenge = r.topics.find((t) => t.name === "אתגרים מסוכנים");
  assert.equal(challenge.level, "red");
  assert.ok(challenge.percent > 0);
});

test("the score fits the number of red alerts", () => {
  // 3 red alerts (stranger, diet, challenge): 20 to 35
  assert.equal(applyRules(aiAnswer(), input()).safetyScore, 35);
  // no alerts at all: 80 to 100
  const clean = { ...aiAnswer(), safetyScore: 10, alerts: [] };
  assert.equal(applyRules(clean, input({ searches: [], messages: [] })).safetyScore, 80);
});

test("each area is at least as high as its alerts; YouTube has no messages", () => {
  let r = applyRules(aiAnswer(), input());
  assert.ok(r.areas.messages >= 70);
  assert.ok(r.areas.content >= 70);
  assert.equal(r.areas.sleep, 10);
  assert.equal(r.areas.screenTime, 10);

  r = applyRules(aiAnswer(), input({ platform: "youtube", messages: [] }));
  assert.equal(r.areas.messages, 0);
});

test("a broken AI answer does not crash the rules", () => {
  const r = applyRules({ summary: "", safetyScore: "x", topics: null, searches: null, alerts: [null, { level: "purple", type: "message" }], areas: null }, input());
  assert.ok(Array.isArray(r.alerts));
  assert.ok(r.alerts.every((a) => ["green", "yellow", "red"].includes(a.level)));
  assert.equal(typeof r.safetyScore, "number");
  assert.equal(r.topics.reduce((a, t) => a + t.percent, 0), 100);
});
