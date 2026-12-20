// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path");
const { compareWeeks } = require("./compare");
const { parseTikTok } = require("./tiktok");

// A small TikTok-like result for 14 days: last week 2 videos (1 at night), this week 4 videos (2 at night)
// days 26-30 are in November, 1-9 in December
const at = (d, h) => `2026-${d >= 26 ? "11" : "12"}-${String(d).padStart(2, "0")}T${String(h).padStart(2, "0")}:00:00`;
const parsed = {
  range: { from: "2026-11-26", to: "2026-12-09" },
  stats: { videos: 6, minutes: 6 * 0.4 },
  watched: [at(27, 16), at(28, 23), at(3, 16), at(5, 23), at(8, 1), at(9, 17)].map(time => ({ time, link: null, title: null })),
  searches: [{ time: at(27, 15), text: "slime" }],
  messages: [{ time: at(6, 20), text: "hi" }, { time: at(7, 20), text: "hey" }],
};

test("splits the 14 days into this week and last week", () => {
  const c = compareWeeks(parsed);
  assert.deepEqual(c.thisWeek, { from: "2026-12-03", to: "2026-12-09" });
  assert.deepEqual(c.lastWeek, { from: "2026-11-26", to: "2026-12-02" });
  assert.deepEqual(c.videos, { now: 4, prev: 2, change: 2 });
  assert.deepEqual(c.nightPercent, { now: 50, prev: 50, change: 0 });
  assert.deepEqual(c.searches, { now: 0, prev: 1, change: -1 });
  assert.deepEqual(c.messages, { now: 2, prev: 0, change: 2 });
});

test("minutes use the parser's own estimate per video", () => {
  assert.deepEqual(compareWeeks(parsed).minutes, { now: 2, prev: 1, change: 1 });
});

test("no comparison when the file has only one week", () => {
  const dir = path.join(__dirname, "..", "sample-data", "age9");
  const c = compareWeeks(parseTikTok(require(path.join(dir, "user_data_tiktok.json")), {}, 14));
  assert.equal(c.lastWeek, null);
  assert.equal(c.videos.prev, null);
  assert.equal(c.videos.change, null);
  assert.ok(c.videos.now > 0);
});

// ---------- this period vs. the one before, with the real analysis ----------
const { comparePeriods, periodBefore, safetyOf } = require("./compare");
const { analyzeWeek } = require("./analyze");
const month = require(path.join(__dirname, "..", "sample-data", "age9-month", "user_data_tiktok.json"));

test("the week before is its own contract 1, with stats like the parser's", () => {
  const wide = parseTikTok(month, { name: "שירה", age: 9, gender: "f" }, 14);
  const prev = periodBefore(wide, 7);
  assert.deepEqual(prev.range, { from: "2026-11-26", to: "2026-12-02" });
  // the week before, read by the parser itself, gives the same numbers
  const cur = parseTikTok(month, {}, 7);
  assert.equal(prev.stats.videos + cur.stats.videos, wide.stats.videos);
  assert.equal(prev.stats.minutesPerDay.length, 7);
  assert.equal(prev.stats.hours.flat().reduce((a, b) => a + b, 0), prev.stats.videos);
  assert.ok(prev.watched.every(w => w.time.slice(0, 10) <= "2026-12-02"));
  // and the analysis can score it
  const report = analyzeWeek(prev);
  assert.ok(report.safetyScore >= 0 && report.safetyScore <= 100);
});

test("comparePeriods gives both weeks' viewing", () => {
  const c = comparePeriods(parseTikTok(month, {}, 14), 7);
  assert.equal(c.cur.from, "2026-12-03");
  assert.equal(c.cur.videos, 1729);
  assert.equal(c.prev.days, 7);
  assert.ok(c.prev.videos > 0 && c.prev.videos < c.cur.videos);
});

test("a file that starts inside the period before: skip the cut first day, compare when at least half is there", () => {
  const wide = parseTikTok(month, {}, 14);
  const from = day => ({ ...wide, watched: wide.watched.filter(w => w.time >= day), searches: wide.searches.filter(s => s.time >= day) });
  // the file starts on 27 November: that day is cut, so the week before is 28.11 - 2.12, 5 days, enough
  assert.equal(periodBefore(from("2026-11-27"), 7).range.from, "2026-11-28");
  // the file starts on 30 November: only 2 full days before this week -> no comparison
  assert.equal(periodBefore(from("2026-11-30"), 7), null);
  assert.equal(comparePeriods(from("2026-11-30"), 7), null);
});

test("safetyOf reads the same fields from any report", () => {
  const s = safetyOf({ safetyScore: 55, topics: [{ level: "green", percent: 60 }, { level: "red", percent: 40 }],
    alerts: [{ level: "red", type: "message" }, { level: "red", type: "search" }, { level: "yellow", type: "night" }], areas: { sleep: 50 } });
  assert.deepEqual(s, { safetyScore: 55, okPercent: 60, urgent: 2, suspicious: 1, areas: { sleep: 50 } });
});
