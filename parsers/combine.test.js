// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path"), fs = require("fs");
const { combineReports } = require("./combine");
const { parseTikTok } = require("./tiktok");
const { parseYouTube } = require("./youtube");
const { parseInstagram } = require("./instagram");
const { analyzeWeek } = require("./analyze");
const { compareReports, periodBefore, summaryOf } = require("./compare");

const daysBack = (time, n) => new Date(new Date(time + "Z") - n * 864e5).toISOString().slice(0, 19);

const dir = path.join(__dirname, "..", "sample-data", "age9");
const child = { name: "שירה", age: 9, gender: "f" };
const tt = parseTikTok(require(path.join(dir, "user_data_tiktok.json")), child);
const yt = parseYouTube(require(path.join(dir, "youtube", "watch-history.json")), require(path.join(dir, "youtube", "search-history.json")), child);
const ig = parseInstagram(fs.readdirSync(path.join(dir, "instagram")).map(f => require(path.join(dir, "instagram", f))), child);
const all = combineReports([tt, yt, ig]);

test("has every field of the contract, plus platforms", () => {
  assert.deepEqual(Object.keys(all).sort(), ["child", "comments", "likes", "messages", "platform", "platforms", "range", "searches", "settings", "stats", "watched"]);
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

test("comments and likes stay, so a worrying comment still gets its alert", () => {
  assert.equal(all.comments.length, tt.comments.length + ig.comments.length);
  assert.equal(all.likes.length, tt.likes.length + ig.likes.length);
  const wrote = { ...tt, comments: [{ time: tt.range.to + "T23:30:00", text: "אני רוצה למות" }] };
  const alert = analyzeWeek(combineReports([wrote, yt, ig])).alerts.find(a => a.topic === "selfharm");
  assert.equal(alert?.level, "red");
});

test("the analysis of three apps finds what each app's own analysis finds", () => {
  const messageAlerts = p => analyzeWeek(p).alerts.filter(a => a.type === "message").map(a => a.from);
  const found = messageAlerts(all);
  for (const from of [...messageAlerts(tt), ...messageAlerts(ig)]) assert.ok(found.includes(from), from);
});

test("the period before keeps each app's own minutes, and needs every app to go back far enough", () => {
  const cut = (app, back) => ({ ...app, watched: app.watched.concat(app.watched.map(w => ({ ...w, time: daysBack(w.time, back) }))) });
  const two = [cut(tt, 7), cut(yt, 7)];
  const wide = combineReports(two, 14);
  const prev = periodBefore(wide, 7);
  const sum = [tt, yt].reduce((n, r) => n + r.stats.minutes, 0);
  assert.ok(Math.abs(prev.stats.minutes - sum) <= 3, `${prev.stats.minutes} vs ${sum}`);
  assert.equal(prev.stats.minutes, prev.stats.byPlatform.tiktok.minutes + prev.stats.byPlatform.youtube.minutes);
  assert.equal(periodBefore(combineReports([cut(tt, 7), yt], 14), 7), null); // YouTube has only this week
});

test("only a saved report of the same apps is compared with", () => {
  const report = { platform: "combined", platforms: ["tiktok", "youtube"], range: { from: "2026-12-03", to: "2026-12-09" }, stats: {}, topics: [], alerts: [] };
  const before = platforms => summaryOf({ ...report, platforms, range: { from: "2026-11-26", to: "2026-12-02" } });
  assert.equal(compareReports(report, [before(["youtube", "tiktok"])]).source, "saved");
  assert.equal(compareReports(report, [before(["tiktok", "youtube", "instagram"])]), null);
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
