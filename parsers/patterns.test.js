// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { patternsOf } = require("./patterns");
const { parseYouTube } = require("./youtube");
const { parseInstagram } = require("./instagram");

const dir = path.join(__dirname, "..", "sample-data", "age9");
const yt = parseYouTube(require(path.join(dir, "youtube", "watch-history.json")), require(path.join(dir, "youtube", "search-history.json")));
const igDir = path.join(dir, "instagram");
const ig = parseInstagram(fs.readdirSync(igDir).map(f => JSON.parse(fs.readFileSync(path.join(igDir, f), "utf8"))), { name: "שירה", age: 9, gender: "f" });
const week = require("../docs/parsed-example.json");

test("the most watched YouTube channels and Instagram accounts", () => {
  assert.equal(patternsOf(yt).authors[0].name, "Glow Girl");
  const a = patternsOf(ig).authors;
  assert.equal(a[0].name, "fit.teen.diet");
  assert.equal(a[0].level, "yellow", "a diet account is marked");
});

test("TikTok has no authors, but has contacts, sessions and nights", () => {
  const p = patternsOf(week);
  assert.deepEqual(p.authors, []);
  assert.deepEqual(p.contacts.slice(0, 2).map(c => c.name), ["model.agency_il", "maya.bff"]);
  assert.ok(p.longestSession.minutes > 0);
  assert.ok(p.lateNights >= 1);
  assert.deepEqual([p.likes.count, p.likes.night, p.comments], [157, 15, 3]);
});

test("a session ends after a break of more than 10 minutes", () => {
  const v = t => ({ time: `2026-12-05T${t}:00`, link: null, title: null });
  const p = patternsOf({ watched: [v("16:00"), v("16:05"), v("16:09"), v("17:00")], messages: [], stats: { videos: 4, minutes: 4 } });
  assert.deepEqual(p.longestSession, { start: "2026-12-05T16:00:00", videos: 3, minutes: 3 });
  assert.equal(p.busiestHour, 16);
});

test("a view after midnight counts for the night before", () => {
  const v = t => ({ time: t, link: null, title: null });
  assert.equal(patternsOf({ watched: [v("2026-12-05T23:30:00"), v("2026-12-06T01:00:00")], messages: [], stats: {} }).lateNights, 1);
});
