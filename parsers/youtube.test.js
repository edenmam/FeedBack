// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path");
const { parseYouTube } = require("./youtube");
const dir = path.join(__dirname, "..", "sample-data", "age9", "youtube");
const watch = require(path.join(dir, "watch-history.json"));
const search = require(path.join(dir, "search-history.json"));
const out = parseYouTube(watch, search, { name: "שירה", age: 9, gender: "f" });

test("has every field of the contract (docs/contracts.md)", () => {
  assert.deepEqual(Object.keys(out).sort(), ["child", "messages", "platform", "range", "searches", "settings", "stats", "watched"]);
  assert.equal(out.platform, "youtube");
  assert.deepEqual(out.child, { name: "שירה", age: 9, gender: "f" });
  assert.deepEqual(out.range, { from: "2026-12-03", to: "2026-12-09" });
  assert.deepEqual(out.messages, []);
  assert.equal(out.settings.screenTimeLimitMin, null);
  assert.equal(out.stats.minutesPerDay.length, 7);
  assert.equal(out.stats.hours.length, 7);
});

test("skips ads, keeps removed videos without a title", () => {
  assert.equal(out.watched.length, watch.length - 1);
  assert.ok(!out.watched.some(v => v.title?.includes("50% off")));
  assert.deepEqual(out.watched.filter(v => !v.title).map(v => v.link), [null]);
});

test("titles and searches lose 'Watched ' and 'Searched for '", () => {
  assert.ok(!out.watched.some(v => v.title?.startsWith("Watched")));
  assert.equal(out.searches[0].text, "איך מכינים סליים");
  assert.equal(out.searches.length, 11);
});

test("times are Israel time, oldest first, in the contract's format", () => {
  for (const x of [...out.watched, ...out.searches]) assert.match(x.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  assert.ok(out.watched[0].time <= out.watched.at(-1).time);
  // 22:47 UTC on Dec 5 is 00:47 on Dec 6 in Israel: a night search
  assert.ok(out.searches.some(s => s.time.startsWith("2026-12-06T00:")));
});

test("bad files give a clear error", () => {
  assert.throws(() => parseYouTube([]), /לא נמצאו נתונים/);
  assert.throws(() => parseYouTube("{ broken json"), SyntaxError);
});

test("works when the Google account is in Hebrew", () => {
  const he = parseYouTube(
    [{ header: "YouTube", title: "צפית ב-שירים לילדים", titleUrl: "https://www.youtube.com/watch?v=abc", time: "2026-12-03T14:00:00.000Z" },
     { header: "YouTube", title: "צפית ב-מבצע!", titleUrl: "https://www.youtube.com/watch?v=ad", time: "2026-12-03T14:05:00.000Z", details: [{ name: "מ-Google Ads" }] }],
    [{ header: "YouTube", title: "חיפשת את funny dogs", titleUrl: "https://www.youtube.com/results?search_query=funny+dogs", time: "2026-12-03T15:00:00.000Z" },
     { header: "YouTube", title: "חיפשת את סליים", time: "2026-12-03T16:00:00.000Z" }]);
  assert.deepEqual(he.watched.map(v => v.title), ["שירים לילדים"]); // the ad is skipped
  assert.deepEqual(he.searches.map(s => s.text), ["סליים", "funny dogs"]); // from the link, or the title when there is no link
});
test("keeps only the last week of the file", () => {
  const old = [...watch, { header: "YouTube", title: "Watched old video", titleUrl: "https://www.youtube.com/watch?v=old", time: "2017-12-08T10:00:00.000Z" }];
  assert.equal(parseYouTube(old, search).stats.videos, out.stats.videos);
  assert.equal(parseYouTube(old, search, {}, null).stats.videos, out.stats.videos + 1);
});