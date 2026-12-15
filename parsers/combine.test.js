// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path"), fs = require("fs");
const { combineReports } = require("./combine");
const { parseTikTok } = require("./tiktok");
const { parseYouTube } = require("./youtube");
const { parseInstagram } = require("./instagram");

const dir = path.join(__dirname, "..", "sample-data", "age9");
const child = { name: "שירה", age: 9, gender: "f" };
const tt = parseTikTok(require(path.join(dir, "user_data_tiktok.json")), child);
const yt = parseYouTube(require(path.join(dir, "youtube", "watch-history.json")), require(path.join(dir, "youtube", "search-history.json")), child);
const ig = parseInstagram(fs.readdirSync(path.join(dir, "instagram")).map(f => require(path.join(dir, "instagram", f))), child);
const all = combineReports([tt, yt, ig]);

test("has every field of the contract, plus platforms", () => {
  assert.deepEqual(Object.keys(all).sort(), ["child", "messages", "platform", "platforms", "range", "searches", "settings", "stats", "watched"]);
  assert.equal(all.platform, "combined");
  assert.deepEqual(all.platforms, ["tiktok", "youtube", "instagram"]);
  assert.deepEqual(all.child, child);
  assert.deepEqual(all.range, { from: "2026-12-03", to: "2026-12-09" });
  assert.equal(all.settings.screenTimeLimitMin, tt.settings.screenTimeLimitMin);
});

test("adds up every app, and each item says where it came from", () => {
  assert.equal(all.stats.videos, tt.stats.videos + yt.stats.videos + ig.stats.videos);
  assert.equal(all.searches.length, tt.searches.length + yt.searches.length + ig.searches.length);
  assert.equal(all.messages.length, tt.messages.length + ig.messages.length);
  assert.ok([...all.watched, ...all.searches, ...all.messages].every(x => all.platforms.includes(x.platform)));
  assert.deepEqual(all.stats.byPlatform.youtube, { videos: yt.stats.videos, minutes: yt.stats.minutes });
});

test("minutes keep each app's own estimate", () => {
  const sum = tt.stats.minutes + yt.stats.minutes + ig.stats.minutes;
  assert.ok(Math.abs(all.stats.minutes - sum) <= 2, `${all.stats.minutes} vs ${sum}`); // rounding only
  assert.equal(all.stats.hours.flat().reduce((a, b) => a + b, 0), all.stats.videos);
});

test("one week, oldest first, even when files end on different days", () => {
  for (const key of ["watched", "searches", "messages"]) {
    assert.ok(all[key].every((x, i, a) => !i || a[i - 1].time <= x.time), key);
  }
  const old = { ...yt, watched: [{ time: "2026-11-20T10:00:00", link: null, title: "old", platform: "youtube" }, ...yt.watched] };
  assert.equal(combineReports([tt, old]).watched.length, tt.watched.length + yt.watched.length);
});

test("one app works, and nothing to combine gives a clear error", () => {
  assert.equal(combineReports([tt]).stats.videos, tt.stats.videos);
  assert.throws(() => combineReports([]), /לא נמצאו נתונים/);
});
