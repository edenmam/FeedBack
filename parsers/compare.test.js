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

// ---------- compared with a report saved earlier ----------
const { summaryOf, compareReports } = require("./compare");
const addDay = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
// a finished report that ends on `to` and has `n` days
const rep = (to, { n = 7, platform = "tiktok", score = 60, minutes = 700 } = {}) => ({
  platform, range: { from: addDay(to, 1 - n), to }, safetyScore: score, areas: { sleep: 10 },
  stats: { videos: 100, minutes, nightPercent: 5, messages: 3, searches: 20 }, topics: [], alerts: [], searches: [],
});
const savedOn = (...reports) => reports.map(summaryOf);

test("compares with the saved report of the week before, without a long file", () => {
  const c = compareReports(rep("2026-12-16"), savedOn(rep("2026-12-02", { score: 10 }), rep("2026-12-09", { score: 40, minutes: 500 })));
  assert.equal(c.source, "saved");
  assert.deepEqual([c.prev.from, c.prev.to, c.prev.minutes, c.safety.prev.safetyScore], ["2026-12-03", "2026-12-09", 500, 40]);
  assert.deepEqual([c.cur.to, c.cur.minutes, c.cur.searches, c.safety.cur.safetyScore], ["2026-12-16", 700, 20, 60]);
});

test("an upload a day or two early or late still counts, a skipped week does not", () => {
  const prevOf = to => compareReports(rep("2026-12-16"), savedOn(rep(to)))?.prev.to ?? null;
  assert.deepEqual(["2026-12-06", "2026-12-07", "2026-12-11", "2026-12-12", "2026-12-16", "2026-12-02"].map(prevOf),
    [null, "2026-12-07", "2026-12-11", null, null, null]);
  // the closest one wins; between two as close, the one that does not overlap
  assert.equal(compareReports(rep("2026-12-16"), savedOn(rep("2026-12-10"), rep("2026-12-08"), rep("2026-12-07"))).prev.to, "2026-12-08");
});

test("a month may be up to 5 days off", () => {
  const prevOf = to => compareReports(rep("2026-12-31", { n: 30 }), savedOn(rep(to, { n: 30 })), 30)?.prev.to ?? null;
  assert.deepEqual(["2026-11-25", "2026-11-26", "2026-12-06", "2026-12-07"].map(prevOf), [null, "2026-11-26", "2026-12-06", null]);
});

test("another app, or less than half a period, is not compared", () => {
  assert.equal(compareReports(rep("2026-12-16"), savedOn(rep("2026-12-09", { platform: "youtube" }))), null);
  assert.equal(compareReports(rep("2026-12-16"), savedOn(rep("2026-12-09", { n: 3 }))), null);
  assert.equal(compareReports(rep("2026-12-16", { n: 3 }), savedOn(rep("2026-12-09"))), null);
});

test("saved first; the file when nothing is saved, or when it covers the period better", () => {
  const file = days => ({ cur: { days: 7 }, prev: { days }, safety: {} });
  const src = (saved, f) => compareReports(rep("2026-12-16"), savedOn(...saved), 7, f)?.source ?? null;
  assert.equal(src([rep("2026-12-09")], file(7)), "saved");
  assert.equal(src([rep("2026-12-08")], file(5)), "saved"); // the file has only part of that week
  assert.equal(src([rep("2026-12-08")], file(7)), "file"); // the saved one is a day off, the file is exact
  assert.equal(src([rep("2026-12-09", { n: 5 })], file(7)), "file");
  assert.equal(src([], file(7)), "file");
  assert.equal(src([], null), null);
});

test("an older saved report without a search count: from its comparison, its list, or unknown", () => {
  const old = extra => { const r = { ...rep("2026-12-09"), ...extra }; delete r.stats.searches; return summaryOf(r).searches; };
  assert.equal(old({ compare: { cur: { searches: 31 } } }), 31);
  assert.equal(old({ searches: [{ text: "a", count: 3 }, { text: "b", count: 1 }] }), 4);
  assert.equal(old({ searches: Array.from({ length: 14 }, (_, i) => ({ text: String(i), count: 1 })) }), null);
});

test("a summary keeps numbers only: no names, quotes or searches", () => {
  const r = { ...rep("2026-12-09"), child: { name: "שירה" }, searches: [{ text: "secret words", count: 1 }], alerts: [{ level: "red", type: "message", from: "someone", quote: "hello there" }] };
  assert.doesNotMatch(JSON.stringify(summaryOf(r)), /שירה|secret|someone|hello/);
});
