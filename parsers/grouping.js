// Groups identical or near-identical entries for the AI payload (buildBeforeAI in analyze.js).
// An entry is never changed, shortened or dropped: a group is { count, items } and items holds the entries themselves,
// so the counts of all the groups add up to the number of entries.
// Works on the parsers' output (title, text, author, link) and on the raw export rows (Link, string_map_data).
// Run the tests: node --test parsers

// ---------- Comparison keys (never stored in the output) ----------

// Hebrew and Latin letters and digits, lower case, one space between words. Anything else is a space.
// The Hebrew punctuation (maqaf, paseq, sof pasuq, nun hafukha, geresh, gershayim) is inside the Hebrew range, so it is listed apart.
function normalizeText(str) {
  if (typeof str !== "string") return "";
  return str.toLowerCase().replace(/[^\u0590-\u05ffa-z0-9]|[\u05be\u05c0\u05c3\u05c6\u05f3\u05f4]/g, " ").replace(/ +/g, " ").trim();
}

// "Watched: Cats", "watched" -> "Cats". Only a whole leading phrase, so "Watchedness" stays as it is.
function stripPrefixForComparison(str, prefix) {
  if (typeof str !== "string") return "";
  const phrase = prefix.trim().split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  return str.replace(new RegExp(`^\\s*${phrase}(?![\\p{L}\\p{N}])\\s*:?\\s*`, "iu"), "");
}

// The unique words: a word that repeats in one title counts once
const tokenizeUnique = normalized => new Set(normalized.split(" ").filter(Boolean));

// A text -> what shouldGroupByWords compares
function wordKey(text, prefix = null) {
  const norm = normalizeText(prefix ? stripPrefixForComparison(text, prefix) : text);
  return { norm, tokens: tokenizeUnique(norm) };
}

// The "3 identical words" rule. An empty key matches nothing. Texts of 1-2 unique words match only when fully identical,
// and never match a longer text.
const MIN_SHARED = 3;
function shouldGroupByWords(a, b) {
  if (!a.tokens.size || !b.tokens.size) return false;
  const longA = a.tokens.size >= MIN_SHARED, longB = b.tokens.size >= MIN_SHARED;
  if (longA !== longB) return false;
  if (!longA) return a.norm === b.norm;
  let shared = 0;
  for (const t of a.tokens) if (b.tokens.has(t) && ++shared >= MIN_SHARED) return true;
  return false;
}

// ---------- Grouping ----------

// Entries in their order -> [{ count, items }]. An entry joins the first group whose first entry (the anchor) it matches,
// so A~B and B~C never pull C into A's group.
// same: compares two keys. Without it the keys are strings that must be equal, and "" never matches (a Map, because
// a month of TikTok is thousands of links).
function groupEntries(entries, keyOf, same = null) {
  const groups = [], byKey = new Map();
  for (const entry of entries || []) {
    const key = keyOf(entry);
    let group = same ? groups.find(g => same(g.key, key)) : key ? byKey.get(key) : undefined;
    if (!group) {
      group = { key, items: [] };
      groups.push(group);
      if (!same) byKey.set(key, group);
    }
    group.items.push(entry);
  }
  return groups.map(({ items }) => ({ count: items.length, items }));
}

const byWords = (entries, textOf, prefix) => groupEntries(entries, e => wordKey(textOf(e), prefix), shouldGroupByWords);
const byExact = (entries, valueOf) => groupEntries(entries, e => { const v = valueOf(e); return typeof v === "string" ? v.trim() : ""; });

// ---------- The rule of each section ----------

const groupYouTubeWatched = entries => byWords(entries, e => e?.title, "watched");
const groupYouTubeSearches = entries => byWords(entries, e => e?.text ?? e?.title, "searched for");
const groupInstagramSearches = entries => byWords(entries, e => e?.text ?? e?.string_map_data?.Search?.value);
const groupTikTokSearches = entries => byWords(entries, e => e?.text ?? e?.SearchTerm);
// posts_viewed and videos_watched: the same account, in any letter case
const groupByAuthor = entries => byExact(entries, e => (e?.author ?? e?.string_map_data?.Author?.value)?.toLowerCase?.());
// TikTok's videos and likes: the same link, letter case and query parameters included
const groupByLink = entries => byExact(entries, e => e?.Link ?? e?.link);

if (typeof module !== "undefined") module.exports = {
  normalizeText, stripPrefixForComparison, tokenizeUnique, wordKey, shouldGroupByWords, groupEntries,
  groupYouTubeWatched, groupYouTubeSearches, groupInstagramSearches, groupTikTokSearches, groupByAuthor, groupByLink,
};
