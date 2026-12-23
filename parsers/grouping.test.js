// The grouping rules, on raw export rows and on the parsers' output. Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict");
const {
  normalizeText, stripPrefixForComparison, tokenizeUnique, wordKey, shouldGroupByWords,
  groupYouTubeWatched, groupYouTubeSearches, groupInstagramSearches, groupByAuthor, groupByLink,
} = require("./grouping");

const rows = (...titles) => titles.map((title, i) => ({ header: "YouTube", title, time: `2026-12-0${i + 1}T10:00:00Z`, products: ["YouTube"] }));
const counts = groups => groups.map(g => g.count);
const match = (a, b) => shouldGroupByWords(wordKey(a), wordKey(b));
// Every entry is in exactly one group, as the same untouched object, and the counts add up
function assertComplete(groups, entries) {
  assert.equal(groups.reduce((n, g) => n + g.count, 0), entries.length);
  groups.forEach(g => assert.equal(g.count, g.items.length));
  const items = groups.flatMap(g => g.items);
  assert.equal(new Set(items).size, entries.length);
  entries.forEach(e => assert.ok(items.includes(e)));
}

test("normalizeText: case, punctuation, Hebrew punctuation, emoji and spaces", () => {
  assert.equal(normalizeText("  Cats VS. Cucumbers!!  😂 "), "cats vs cucumbers");
  assert.equal(normalizeText("סליים, זוהר (בחושך)!"), "סליים זוהר בחושך");
  assert.equal(normalizeText("תל־אביב צ׳אט ארה״ב don't"), "תל אביב צ אט ארה ב don t");
  assert.equal(normalizeText("top_10-videos"), "top 10 videos");
  for (const empty of [null, undefined, 5, {}, "", "  \n ", "😂!!"]) assert.equal(normalizeText(empty), "");
});

test("stripPrefixForComparison: only a whole leading phrase, any case, with a colon or not", () => {
  assert.equal(stripPrefixForComparison("Watched Cats vs cucumbers", "watched"), "Cats vs cucumbers");
  assert.equal(stripPrefixForComparison("WATCHED:  Cats", "watched"), "Cats");
  assert.equal(stripPrefixForComparison("Searched for roblox obby", "searched for"), "roblox obby");
  assert.equal(stripPrefixForComparison("Watchedness of cats", "watched"), "Watchedness of cats");
  assert.equal(stripPrefixForComparison("I Watched cats", "watched"), "I Watched cats");
  assert.equal(stripPrefixForComparison(null, "watched"), "");
});

test("tokenizeUnique: a repeated word counts once", () => {
  assert.deepEqual([...tokenizeUnique("run run run fast")], ["run", "fast"]);
  assert.equal(tokenizeUnique("").size, 0);
  assert.equal(match("run run run fast now", "run run run slow later"), false, "one shared word, not three");
});

test("three shared words match, two do not; Hebrew, case and punctuation do not matter", () => {
  assert.equal(match("funny cats compilation 2026", "Best FUNNY cats: compilation!"), true);
  assert.equal(match("funny cats compilation", "funny cats at home"), false);
  assert.equal(match("סליים זוהר בחושך!", "איך מכינים סליים, זוהר (בחושך)"), true);
  assert.equal(match("סליים זוהר בחושך", "סליים זוהר ביום"), false);
});

test("short texts match only when identical, and never match a longer one", () => {
  assert.equal(match("Taylor Swift", "taylor  swift!"), true);
  assert.equal(match("slime", "slime"), true);
  assert.equal(match("taylor swift", "swift taylor"), false);
  assert.equal(match("slime", "slimes"), false);
  assert.equal(match("taylor swift", "taylor swift songs"), false);
  assert.equal(match("cats cats cats", "cats funny videos"), false, "one unique word is short");
});

test("an empty key matches nothing, not even another empty key", () => {
  for (const x of [null, undefined, "", "  ", "😂"]) for (const y of [null, "", "😂", "cats and dogs"]) assert.equal(match(x, y), false);
});

test("YouTube watch: 'Watched' is ignored in the comparison and kept in the entry", () => {
  const list = rows("Watched Cats vs cucumbers", "Watched cats VS cucumbers part 2", "Watched Taylor Swift", "Watched funny dogs", "Watched funny cats");
  const copy = structuredClone(list);
  const groups = groupYouTubeWatched(list);
  assert.deepEqual(counts(groups), [2, 1, 1, 1]);
  assert.equal(groups[0].items[0].title, "Watched Cats vs cucumbers");
  assert.deepEqual(list, copy, "the entries are not changed");
  assertComplete(groups, list);
  // without the prefix rule these two would share "watched", "funny" and "dogs"
  assert.deepEqual(counts(groupYouTubeWatched(rows("Watched funny dogs run", "Watched funny dogs sleeping"))), [1, 1]);
});

test("YouTube search: 'Searched for' is ignored in the comparison and kept in the entry", () => {
  const list = rows("Searched for roblox obby", "Searched for Roblox Obby", "Searched for roblox adopt me");
  const groups = groupYouTubeSearches(list);
  assert.deepEqual(counts(groups), [2, 1]);
  assert.equal(groups[0].items[1].title, "Searched for Roblox Obby");
  assertComplete(groups, list);
  assert.deepEqual(counts(groupYouTubeSearches([{ time: "t", text: "roblox obby" }, { time: "u", text: "ROBLOX obby" }])), [2], "the parser's output");
});

test("the anchor decides: A~B and B~C do not pull C into A's group", () => {
  const [a, b, c] = rows("one two three", "one two three four five", "three four five six");
  assert.equal(match(b.title, c.title), true);
  assert.deepEqual(groupYouTubeWatched([a, b, c]).map(g => g.items), [[a, b], [c]]);
});

test("an entry joins the first group it matches; groups and items keep their order", () => {
  const [a, b, c] = rows("a1 a2 a3", "b1 b2 b3", "b1 b2 b3 a1 a2 a3");
  assert.deepEqual(groupYouTubeWatched([a, b, c]).map(g => g.items), [[a, c], [b]]);
});

test("missing titles, authors and links are never grouped together", () => {
  const empty = [{ title: null }, { title: null }, {}, { title: " " }, { title: "Watched" }, { title: "Watched" }];
  assert.deepEqual(counts(groupYouTubeWatched(empty)), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(counts(groupByAuthor([{ author: null }, { author: null }, {}, { author: " " }, { author: " " }])), [1, 1, 1, 1, 1]);
  assert.deepEqual(counts(groupByLink([{ link: null }, { Link: "" }, {}, { Link: "  " }, { Link: "  " }])), [1, 1, 1, 1, 1]);
});

test("Instagram views: the exact account, trimmed, in any case; raw rows and the parser's output", () => {
  const raw = ["Roblox.Daily", " roblox.daily ", "roblox.daily2"].map((value, i) => ({ string_map_data: { Author: { value }, Time: { timestamp: i + 1 } } }));
  const groups = groupByAuthor(raw);
  assert.deepEqual(counts(groups), [2, 1]);
  assert.equal(groups[0].items[1].string_map_data.Author.value, " roblox.daily ");
  assertComplete(groups, raw);
  assert.deepEqual(counts(groupByAuthor([{ author: "A.b" }, { author: "c" }, { author: "a.B" }])), [2, 1]);
});

test("Instagram searches: three shared words, or identical short ones", () => {
  const raw = ["what i eat in a day", "What I eat today", "slime", "Slime", "סליים זוהר"].map(value => ({ string_map_data: { Search: { value }, Time: { timestamp: 1 } } }));
  const groups = groupInstagramSearches(raw);
  assert.deepEqual(counts(groups), [2, 2, 1]);
  assertComplete(groups, raw);
  assert.deepEqual(counts(groupInstagramSearches([{ text: "slime" }, { text: "slime" }, { text: "slime diy" }])), [2, 1]);
});

test("TikTok links: exact, with letter case and query parameters; spaces around are ignored", () => {
  const u = "https://www.tiktokv.com/share/video/1/";
  const list = [{ Date: "a", Link: u }, { Date: "b", Link: u + "?x=1" }, { Date: "c", Link: ` ${u} ` }, { Date: "d", Link: u.replace("share", "Share") }, { time: "e", link: u }];
  const groups = groupByLink(list);
  assert.deepEqual(groups.map(g => g.items.map(i => i.Date ?? i.time)), [["a", "c", "e"], ["b"], ["d"]]);
  assertComplete(groups, list);
});

test("no list, or an empty one, gives no groups", () => {
  for (const group of [groupYouTubeWatched, groupYouTubeSearches, groupInstagramSearches, groupByAuthor, groupByLink])
    for (const none of [undefined, null, []]) assert.deepEqual(group(none), []);
});
