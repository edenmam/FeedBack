// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), path = require("path"), fs = require("fs");
const { parseInstagram } = require("./instagram");
const dir = path.join(__dirname, "..", "sample-data", "age9", "instagram");
const files = fs.readdirSync(dir).map(f => require(path.join(dir, f)));
const out = parseInstagram(files, { name: "שירה", age: 9, gender: "f" });

test("has every field of the contract (docs/contracts.md)", () => {
  assert.deepEqual(Object.keys(out).sort(), ["child", "comments", "likes", "messages", "platform", "range", "searches", "settings", "stats", "watched"]);
  assert.equal(out.platform, "instagram");
  assert.deepEqual(out.child, { name: "שירה", age: 9, gender: "f" });
  assert.deepEqual(out.range, { from: "2026-12-03", to: "2026-12-09" });
  assert.equal(out.settings.screenTimeLimitMin, null);
  assert.equal(out.stats.minutesPerDay.length, 7);
  assert.equal(out.stats.hours.length, 7);
});

test("counts videos and posts seen, with night viewing", () => {
  const seen = files.reduce((n, f) => n + (f.impressions_history_videos_watched || f.impressions_history_posts_seen || []).length, 0);
  assert.equal(out.stats.videos, seen);
  assert.ok(out.stats.nightPercent > 0);
  for (const w of out.watched) assert.deepEqual([w.link, w.title], [null, null]);
});

test("fixes Instagram's broken Hebrew in searches and messages", () => {
  assert.ok(out.searches.some(s => s.text === "איך לרזות מהר"));
  assert.ok(out.searches.some(s => s.text === "fit.teen.diet")); // account searches too
  assert.ok(out.messages.some(m => m.text === "אל תספרי לאמא שלך שאנחנו מדברים"));
  assert.ok(out.messages.some(m => m.text === "כן!! 😍"));
});

test("knows which messages the child sent, and names the chat", () => {
  const mine = out.messages.filter(m => m.fromChild);
  assert.deepEqual(mine.map(m => m.text), ["כן!! 😍", "9"]);
  assert.ok(out.messages.every(m => m.chat === "מאיה לוי" || m.chat === "cool_guy_14"));
});

test("times are Israel time, oldest first, in the contract's format", () => {
  for (const x of [...out.watched, ...out.searches, ...out.messages]) assert.match(x.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
  assert.ok(out.watched[0].time <= out.watched.at(-1).time);
  assert.ok(out.messages.some(m => m.time.startsWith("2026-12-06T23:01")));
});

test("works with the newer label_values format and translated labels", () => {
  const he = parseInstagram([{ searches_keyword: [{ label_values: [{ label: "חיפוש", value: "סליים" }, { label: "זמן", timestamp_value: 1796310000 }] }] }]);
  assert.deepEqual(he.searches.map(s => s.text), ["סליים"]);
});

test("finds the child without personal_information.json", () => {
  const noProfile = files.filter(f => !f.profile_user);
  assert.equal(parseInstagram(noProfile).messages.filter(m => m.fromChild).length, 2);
});

test("keeps only the last week, and bad files give a clear error", () => {
  const old = [...files, { searches_keyword: [{ string_map_data: { Search: { value: "old" }, Time: { timestamp: 1500000000 } } }] }];
  assert.equal(parseInstagram(old).searches.length, out.searches.length);
  assert.throws(() => parseInstagram([{}]), /לא נמצאו נתונים/);
  assert.throws(() => parseInstagram("{ broken json"), SyntaxError);
});

test("likes keep the account; comments come from a bare list of rows", () => {
  const ts = 1765303200; // 2025-12-09 20:00 Israel time
  const out = parseInstagram([
    { impressions_history_videos_watched: [{ string_map_data: { Author: { value: "a" }, Time: { timestamp: ts } } }] },
    { likes_media_likes: [{ title: "fit.teen.diet", string_list_data: [{ href: "x", value: "👍", timestamp: ts }] }] },
    [{ string_map_data: { Comment: { value: "איך את כל כך רזה" }, "Media Owner": { value: "fit.teen.diet" }, Time: { timestamp: ts } } }],
  ]);
  assert.deepEqual(out.likes, [{ time: "2025-12-09T20:00:00", author: "fit.teen.diet" }]);
  assert.deepEqual(out.comments, [{ time: "2025-12-09T20:00:00", text: "איך את כל כך רזה" }]);
});
test("reads the newer export, where each file is a bare list named by its path", () => {
  const owner = user => ({ title: "Owner", dict: [{ dict: [{ label: "URL", value: "" }, { label: "Name", value: "x" }, { label: "Username", value: user }] }] });
  const seen = (ts, user) => ({ timestamp: ts, media: [], label_values: [{ label: "URL", value: "", href: "" }, owner(user)] });
  const out = parseInstagram([
    { path: "ads_information/ads_and_topics/videos_watched.json", text: JSON.stringify([seen(1796310000, "dance.club"), seen(1796310100, "dance.club")]) },
    { path: "ads_information/ads_and_topics/posts_viewed.json", text: JSON.stringify([seen(1796310200, "cats")]) },
    { path: "ads_information/ads_and_topics/ads_viewed.json", text: JSON.stringify([seen(1796310300, "shop")]) },
    { path: "your_instagram_activity/likes/liked_posts.json", text: JSON.stringify([seen(1796310400, "cats")]) },
    { path: "logged_information/recent_searches/recent_searches.json", text: JSON.stringify([{ timestamp: 1796310500, media: [], label_values: [{ label: "Search query", value: "slime" }, { label: "Update time", timestamp_value: 1796310500 }] }]) },
    { path: "logged_information/recent_searches/profile_searches.json", text: JSON.stringify({ searches_user: [{ title: "dance.club", string_list_data: [{ href: "", timestamp: 1796310600 }] }] }) },
  ]);
  assert.equal(out.stats.videos, 3); // ads are not counted
  assert.deepEqual(out.watched.map(w => w.author), ["dance.club", "dance.club", "cats"]);
  assert.deepEqual(out.likes.map(l => l.author), ["cats"]);
  assert.deepEqual(out.searches.map(s => s.text), ["slime", "dance.club"]);
});
