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
