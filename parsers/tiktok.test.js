// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { parseTikTok } = require("./tiktok");
const read = p => JSON.parse(fs.readFileSync(path.join(__dirname, "..", p), "utf8"));

test("age 9 sample gives exactly docs/parsed-example.json", () => {
  const out = parseTikTok(read("sample-data/age9/user_data_tiktok.json"), { name: "שירה", age: 9, gender: "f" });
  assert.deepEqual(out, read("docs/parsed-example.json"));
});

test("age 5 sample: screen-time limit, no messages, nothing at night", () => {
  const out = parseTikTok(read("sample-data/age5/user_data_tiktok.json"));
  assert.equal(out.settings.screenTimeLimitMin, 60);
  assert.equal(out.messages.length, 0);
  assert.equal(out.stats.nightPercent, 0);
  assert.equal(out.stats.minutesPerDay.length, 7);
  assert.ok(out.searches.some(s => s.text === "huggy wuggy"));
});

test("messages know who sent them", () => {
  const out = parseTikTok(read("sample-data/age9/user_data_tiktok.json"));
  const fromKid = out.messages.filter(m => m.fromChild).map(m => m.text);
  assert.ok(fromKid.includes("למה אתן ככה 😭"));
  assert.ok(!fromKid.some(t => t.includes("בגד ים")));
});

test("accepts the file as text, and the newer 'Your Activity' section name", () => {
  const j = read("sample-data/age5/user_data_tiktok.json");
  const renamed = { ...j, "Your Activity": j.Activity }; delete renamed.Activity;
  assert.equal(parseTikTok(JSON.stringify(renamed)).stats.videos, parseTikTok(j).stats.videos);
});

test("bad files give a clear error", () => {
  assert.throws(() => parseTikTok({}), /לא נמצאו נתונים/);
  assert.throws(() => parseTikTok({ Activity: { "Video Browsing History": { VideoList: [{ Date: "not a date" }] } } }), /לא נמצאו נתונים/);
  assert.throws(() => parseTikTok("{ broken json"), SyntaxError);
});

test("works when section titles are translated (field names stay the same)", () => {
  const j = read("sample-data/age9/user_data_tiktok.json");
  const he = { "הפעילות שלך": j.Activity, "הודעות": j["Direct Messages"], "פרופיל": j.Profile, "הגדרות": j["App Settings"] };
  const a = parseTikTok(he), b = parseTikTok(j);
  assert.equal(a.stats.videos, b.stats.videos);
  assert.equal(a.searches.length, b.searches.length);
  assert.equal(a.messages.filter(m => m.fromChild).length, b.messages.filter(m => m.fromChild).length);
});
test("keeps only the last week of the file", () => {
  const j = read("sample-data/age9/user_data_tiktok.json");
  const old = structuredClone(j);
  old.Activity["Video Browsing History"].VideoList.push({ Date: "2025-01-01 10:00:00", Link: "https://old" });
  assert.equal(parseTikTok(old).stats.videos, parseTikTok(j).stats.videos); // the old video is dropped
  assert.equal(parseTikTok(old, {}, null).stats.videos, parseTikTok(j).stats.videos + 1); // null = all history
  assert.deepEqual(parseTikTok(old).range, { from: "2026-12-03", to: "2026-12-09" });
});