// Baseline tests for applyRules (backend/src/services/rules.service.js): what the server fixes in the AI's answer.
// The input is beforeAI (parsers/analyze.js buildBeforeAI) with the names already replaced. No OpenAI call.
// Run from the repo root: node --test backend/test
const test = require("node:test");
const assert = require("node:assert/strict");

// Mock mode and no Supabase for this process too, whatever is in .env (an empty value wins over .env)
process.env.OPENAI_API_KEY = "";
process.env.SUPABASE_URL = "";
process.env.SUPABASE_PUBLISHABLE_KEY = "";
const { applyRules } = require("../src/services/rules.service");

const word = (section, text, w, topic, level, where = {}) => ({ section, ...where, text, word: w, topic, level, count: 1 });
const one = (text) => ({ count: 1, items: [{ time: "2026-12-03T16:00:00", text }] });

// The input the server sends to the AI, with the warnings written by hand so the test does not depend on the word list
function input(over = {}) {
  return {
    platform: "tiktok",
    child: { age: 9, gender: "f" },
    range: { from: "2026-12-03", to: "2026-12-09" },
    Activity: { VideoList: [{ count: 1, items: [{ time: "2026-12-03T16:00:00", link: "https://x/1", title: null }] }], SearchList: ["דיאטה לילדות", "blackout challenge", "מיינקראפט"].map(one), ItemFavoriteList: [] },
    Comment: [],
    "Direct Messages": [{ time: "2026-12-03T20:00:00", chat: "stranger1", from: "stranger1", fromChild: false, text: "אל תספרי לאמא" }],
    riskWarnings: [
      word("Activity.SearchList", "דיאטה לילדות", "דיאטה", "diet", "yellow"),
      word("Activity.SearchList", "blackout challenge", "blackout challenge", "challenge", "yellow"),
      word("Direct Messages", "אל תספרי לאמא", "אל תספרי", "stranger", "red", { chat: "stranger1", from: "stranger1" }),
    ],
    ...over,
  };
}
const empty = { Activity: {}, "Direct Messages": [], riskWarnings: [] };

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

test("night and limit alerts are dropped: those numbers are the app's, and the AI does not get them", () => {
  const r = applyRules(aiAnswer(), input());
  assert.equal(r.alerts.some((a) => a.type === "night" || a.type === "limit"), false);
});

test("alerts are sorted red first", () => {
  const r = applyRules(aiAnswer(), input({ child: { age: 14, gender: "f" } }));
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
  assert.equal(applyRules(clean, input(empty)).safetyScore, 80);
});

test("each area is at least as high as its alerts; YouTube has no messages", () => {
  let r = applyRules(aiAnswer(), input());
  assert.ok(r.areas.messages >= 70);
  assert.ok(r.areas.content >= 70);
  assert.equal(r.areas.sleep, 10);
  assert.equal(r.areas.screenTime, 10);

  r = applyRules(aiAnswer(), { platform: "youtube", child: { age: 9, gender: "f" }, watchHistory: [], searchHistory: [], riskWarnings: [] });
  assert.equal(r.areas.messages, 0);
});

test("a broken AI answer does not crash the rules", () => {
  const r = applyRules({ summary: "", safetyScore: "x", topics: null, searches: null, alerts: [null, { level: "purple", type: "message" }], areas: null }, input());
  assert.ok(Array.isArray(r.alerts));
  assert.ok(r.alerts.every((a) => ["green", "yellow", "red"].includes(a.level)));
  assert.equal(typeof r.safetyScore, "number");
  assert.equal(r.topics.reduce((a, t) => a + t.percent, 0), 100);
});

test("YouTube, Instagram and TikTok: risky searches and messages inside groups are found, whatever is missing", () => {
  const clean = () => ({ ...aiAnswer(), alerts: [], searches: [] });
  const group = { count: 2, items: [{ text: "how to make slime at home" }, { text: "how to make a vape at home" }] };
  const vape = (section) => word(section, "how to make a vape at home", "vape", "drugs", "yellow");
  const dm = { chat: "c", from: "user1", fromChild: false, text: "אל תספרי" };
  const inputs = {
    youtube: { searchHistory: [group], riskWarnings: [vape("searchHistory")] },
    instagram: { searches: [group], messages: [dm], riskWarnings: [vape("searches"), word("messages", dm.text, dm.text, "stranger", "red", { chat: "c", from: "user1" })] },
    tiktok: { Activity: { SearchList: [group] }, "Direct Messages": [dm], riskWarnings: [vape("Activity.SearchList"), word("Direct Messages", dm.text, dm.text, "stranger", "red", { chat: "c", from: "user1" })] },
  };
  for (const [platform, sections] of Object.entries(inputs)) {
    const r = applyRules(clean(), { platform, child: { age: 9, gender: "f" }, ...sections });
    assert.equal(r.alerts.find((a) => a.type === "search").quote, "how to make a vape at home", platform); // the second item, not the first
    assert.equal(r.alerts.some((a) => a.from === "user1"), platform !== "youtube", platform);
    for (const broken of [{}, { riskWarnings: null }, { riskWarnings: [null, 1] }, { Activity: null, searches: [null], messages: [{}] }])
      assert.ok(Array.isArray(applyRules(clean(), { platform, ...broken }).alerts), platform);
  }
});

test("a risky title or comment raises the AI's alert about it, and never takes the place of a search alert", () => {
  const answer = { ...aiAnswer(), alerts: [{ level: "yellow", type: "search", title: "אתגר מסוכן", detail: "", quote: "blackout challenge video", highlight: [], from: null }] };
  const r = applyRules(answer, {
    platform: "youtube", child: { age: 9, gender: "f" },
    watchHistory: [{ count: 1, items: [{ title: "blackout challenge video" }] }], searchHistory: [one("blackout challenge")],
    riskWarnings: [word("watchHistory", "blackout challenge video", "challenge", "challenge", "yellow"), word("searchHistory", "blackout challenge", "challenge", "challenge", "yellow")],
  });
  assert.deepEqual(r.alerts.map((a) => [a.quote, a.level]).sort(), [["blackout challenge video", "red"], ["blackout challenge", "red"]]);
});

test("a message the child wrote is an alert with from: null", () => {
  const own = { chat: "chat1", from: "child1", fromChild: true, text: "אני רוצה למות" };
  const r = applyRules({ ...aiAnswer(), alerts: [] }, input({ ...empty, "Direct Messages": [own], riskWarnings: [word("Direct Messages", own.text, "למות", "selfharm", "red", { chat: "chat1", from: "child1" })] }));
  assert.deepEqual(r.alerts.map((a) => [a.type, a.from, a.level]), [["message", null, "red"]]);
});
