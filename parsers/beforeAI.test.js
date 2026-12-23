// The AI payload (buildBeforeAI) and the analysis without topics, on the sample exports. Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const { analyzeWeek, buildBeforeAI } = require("./analyze");
const { patternsOf } = require("./patterns");
const { parseTikTok } = require("./tiktok");
const { parseInstagram } = require("./instagram");
const { parseYouTube } = require("./youtube");

const SAMPLES = path.join(__dirname, "..", "sample-data");
const read = file => JSON.parse(fs.readFileSync(path.join(SAMPLES, file), "utf8"));
const girl = { name: "שירה", age: 9, gender: "f" };
const rawTikTok = read("age9/user_data_tiktok.json");
const watch = read("age9/youtube/watch-history.json");
const instagramFiles = fs.readdirSync(path.join(SAMPLES, "age9", "instagram"))
  .map(f => ({ path: f, text: fs.readFileSync(path.join(SAMPLES, "age9", "instagram", f), "utf8") }));

const tiktok = parseTikTok(rawTikTok, girl);
const month = parseTikTok(read("age9-month/user_data_tiktok.json"), girl, 30);
const instagram = parseInstagram(instagramFiles, girl);
const youtube = parseYouTube(watch, read("age9/youtube/search-history.json"), girl);
const watchOnly = parseYouTube(watch, [], girl);

// The groups hold exactly the entries, the same objects, and the counts add up
function assertComplete(groups, entries, name) {
  assert.ok(entries.length, `${name}: the sample has entries`);
  assert.equal(groups.reduce((n, g) => n + g.count, 0), entries.length, name);
  groups.forEach(g => assert.equal(g.count, g.items.length, name));
  assert.deepEqual(new Set(groups.flatMap(g => g.items)), new Set(entries), name);
  assert.equal(new Set(groups.flatMap(g => g.items)).size, entries.length, name);
}
const warning = (list, section, text, word) => list.find(w => w.section === section && w.text === text && w.word === word);

test("every grouped section keeps every entry exactly once", () => {
  const yt = buildBeforeAI(youtube), ig = buildBeforeAI(instagram), tt = buildBeforeAI(month);
  assertComplete(yt.watchHistory, youtube.watched, "watchHistory");
  assertComplete(yt.searchHistory, youtube.searches, "searchHistory");
  assertComplete(ig.watched, instagram.watched, "instagram watched");
  assertComplete(ig.searches, instagram.searches, "instagram searches");
  assertComplete(tt.Activity.SearchList, month.searches, "SearchList");
  assert.ok(tt.Activity.SearchList.some(g => g.count > 1), "the month has repeated searches");
});

test("building the payload does not change the parsed export", () => {
  for (const parsed of [youtube, instagram, tiktok]) {
    const copy = structuredClone(parsed);
    buildBeforeAI(parsed);
    assert.deepEqual(parsed, copy);
  }
});

test("TikTok: the same link in two Activity lists is not merged", () => {
  const link = "https://www.tiktokv.com/share/video/1/";
  const title = "a title";
  const { Activity } = buildBeforeAI({ platform: "tiktok", watched: [{ time: "a", link, title }, { time: "b", link, title }], likes: [{ time: "c", link, title }] });
  assert.deepEqual(Activity.VideoList.map(g => g.count), [2]);
  assert.deepEqual(Activity.ItemFavoriteList, [{ count: 1, items: [{ time: "c", link, title }] }]);
});

test("TikTok: videos and likes with nothing to read stay out, a title stays in, and the numbers do not change", () => {
  const stats = structuredClone(month.stats);
  assert.deepEqual(buildBeforeAI(month).Activity.VideoList, []);
  assert.deepEqual(buildBeforeAI(month).Activity.ItemFavoriteList, []);
  assert.deepEqual(month.stats, stats);
  const link = "https://www.tiktokv.com/share/video/1/";
  const titles = [null, "", "  ", link, "how to vape", "🔪", `look ${link}`];
  const out = buildBeforeAI({ platform: "tiktok", watched: titles.map(title => ({ time: "t", link: null, title })) });
  assert.deepEqual(out.Activity.VideoList.map(g => g.items[0].title), ["how to vape", "🔪", `look ${link}`]);
  assert.deepEqual(out.riskWarnings.map(w => w.text), ["how to vape"]);
});

test("TikTok searches are grouped by the same word rule as the other apps", () => {
  const texts = ["how to make slime at home", "make slime easy how", "slime", "SLIME!", "slime easy", "🙂", "🙂", "blackout challenge", "blackout challenge"];
  const { SearchList } = buildBeforeAI({ platform: "tiktok", searches: texts.map(text => ({ time: "t", text })) }).Activity;
  assert.deepEqual(SearchList.map(g => g.count), [2, 2, 1, 1, 1, 2]); // an emoji has no words, so it matches nothing
  assert.deepEqual(SearchList.map(g => g.items), buildBeforeAI({ platform: "instagram", searches: texts.map(text => ({ time: "t", text })) }).searches.map(g => g.items));
});

test("TikTok: comments and messages pass as they are, repeats included", () => {
  const same = { time: "2026-12-05T10:00:00", chat: "c", from: "x", fromChild: false, text: "היי" };
  const parsed = { ...tiktok, messages: [...tiktok.messages, { ...same }, { ...same }] };
  const out = buildBeforeAI(parsed);
  assert.deepEqual(out.Comment, tiktok.comments);
  assert.deepEqual(out["Direct Messages"], parsed.messages);
});

test("TikTok: Profile and Login History never get in, nor does the child's name as a field", () => {
  const login = rawTikTok.Activity["Login History"].LoginHistoryList[0];
  const text = JSON.stringify(buildBeforeAI({ ...tiktok, Profile: rawTikTok.Profile, "Login History": rawTikTok.Activity["Login History"] }));
  for (const secret of [login.IP, login.DeviceModel, login.DeviceSystem, "ProfileMap", "birthDate", "LoginHistoryList"])
    assert.ok(!text.includes(secret), secret);
  assert.deepEqual(buildBeforeAI(tiktok).child, { age: 9, gender: "f" });
  assert.ok(!("stats" in buildBeforeAI(tiktok)), "the numbers go straight to the report");
});

test("risky words in YouTube titles are found on every video, before grouping", () => {
  const { riskWarnings } = buildBeforeAI(watchOnly);
  const text = "What I eat in a day to stay skinny";
  const n = watchOnly.watched.filter(v => v.title === text).length;
  assert.ok(n > 1);
  for (const word of ["what i eat in a day", "skinny"])
    assert.deepEqual(warning(riskWarnings, "watchHistory", text, word), { section: "watchHistory", text, word, topic: "diet", level: "yellow", count: n });
});

test("a risky title is found also when it joins a harmless title's group", () => {
  const titles = ["how to make slime at home", "how to make a vape at home"];
  const out = buildBeforeAI({ platform: "youtube", watched: titles.map(title => ({ time: "t", title })) });
  assert.equal(out.watchHistory.length, 1);
  assert.deepEqual(out.riskWarnings.map(w => [w.text, w.word, w.count]), [[titles[1], "vape", 1]]);
});

test("risky words in searches, comments and messages, each with where it was", () => {
  const { riskWarnings } = buildBeforeAI(tiktok);
  assert.equal(warning(riskWarnings, "Activity.SearchList", "blackout challenge", "blackout challenge").level, "red");
  assert.equal(warning(riskWarnings, "Comment", "איך את כל כך רזה?? אני רוצה להיות כמוך", "רזה").topic, "diet");
  const secret = riskWarnings.find(w => w.section === "Direct Messages" && w.word === "אל תספרי");
  assert.equal(secret.from, "model.agency_il");
  assert.equal(secret.chat, "model.agency_il");
  assert.equal(secret.level, "red");
  const monthly = warning(buildBeforeAI(month).riskWarnings, "Activity.SearchList", "blackout challenge", "blackout challenge");
  assert.equal(monthly.count, month.searches.filter(s => s.text === "blackout challenge").length);
  assert.ok(monthly.count > 1);
});

test("the grooming and insult lists give warnings when they give an alert", () => {
  const { riskWarnings } = buildBeforeAI(tiktok);
  const words = from => riskWarnings.filter(w => w.from === from).map(w => w.word);
  assert.ok(words("model.agency_il").includes("דוגמנית"), "a weak sign next to a strong one");
  assert.ok(words("noga_x").includes("פרה"));
  assert.ok(words("roni.p").some(w => w.startsWith("כולן חוץ מ")));
  const say = text => buildBeforeAI({ platform: "tiktok", messages: [{ time: "t", chat: "c", from: "mom", fromChild: false, text }] }).riskWarnings;
  assert.deepEqual(say("קניתי לך מתנה"), [], "one weak sign is not an alert today, so it is not a warning");
  assert.equal(say("אל תספרי").length, 1, "a word on two lists counts once");
});

test("missing or empty sections do not throw; an unknown app does", () => {
  for (const platform of ["youtube", "instagram", "tiktok"]) {
    const none = buildBeforeAI({ platform });
    assert.deepEqual(none.riskWarnings, []);
    assert.deepEqual(none, buildBeforeAI({ platform, watched: [], searches: [], likes: [], comments: [], messages: [] }));
    assert.deepEqual(none, buildBeforeAI({ platform, watched: null, searches: null, likes: null, comments: null, messages: null }));
  }
  assert.throws(() => buildBeforeAI({ platform: "combined" }), /unknown platform/);
});

test("no topics; the payload stays out of the report", () => {
  for (const parsed of [tiktok, instagram, youtube]) {
    const report = analyzeWeek(parsed);
    assert.deepEqual(report.topics, []);
    assert.ok(!("beforeAI" in report));
  }
});

// Taken from the version with topics. Only "YouTube watch only" changed (it was 69, content 37): yellow topics counted there.
test("the numbers match the version with topics", () => {
  const before = [
    [tiktok, 18, { messages: 90, content: 100, sleep: 54, screenTime: 33 }],
    [month, 20, { messages: 90, content: 100, sleep: 54, screenTime: 23 }],
    [instagram, 39, { messages: 85, content: 50, sleep: 42, screenTime: 2 }],
    [youtube, 56, { messages: 10, content: 60, sleep: 34, screenTime: 27 }],
    [watchOnly, 74, { messages: 10, content: 10, sleep: 34, screenTime: 27 }],
  ];
  for (const [parsed, score, areas] of before) {
    const stats = structuredClone(parsed.stats);
    const report = analyzeWeek(parsed);
    assert.equal(report.safetyScore, score, parsed.platform);
    assert.deepEqual(report.areas, areas, parsed.platform);
    assert.deepEqual(report.patterns, patternsOf(parsed), parsed.platform);
    assert.deepEqual(parsed.stats, stats, parsed.platform);
  }
});
