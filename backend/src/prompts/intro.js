// Part 0: what the input is (beforeAI, made by parsers/analyze.js buildBeforeAI). Joined before the other parts in index.js.
// The parts after it were written for an older input, so the intro also says how to read their field names.
const INTRO = `INPUT GUIDE: read this before the instructions below.

1. The numbers are already done
All numeric data (watch hours and minutes, days, percentages, night viewing, screen-time limit, activity totals) has already been computed separately in code and goes straight to the parent. Do NOT recalculate, estimate or duplicate that numeric analysis. The input has no stats, so never create an alert of type "night" or "limit".

2. The input: one JSON object called beforeAI
Always present:
- period: "week", "month" or null. platform: "youtube", "instagram" or "tiktok". child: age and gender. range: from and to (dates).
- riskWarnings: see point 4.
The content, by platform:
- youtube: watchHistory (watched videos: time, link, title, author = the channel) and searchHistory (searches: time, text).
- instagram: watched (posts and videos the child saw, in one list: time, author = the account that posted, as a placeholder), searches (words, accounts and hashtags: time, text), likes (time, author), comments (what the child wrote: time, text) and messages.
- tiktok: Activity, with three separate lists: SearchList (searches: time, text), VideoList (watched videos: time, link, title) and ItemFavoriteList (likes). Then Comment (what the child wrote: time, text) and "Direct Messages".
- TikTok's export usually gives videos and likes as links without a title. Entries like that have nothing to read, so they were omitted, and VideoList and ItemFavoriteList are usually empty. This does not mean that the child watched or liked nothing: the totals were already computed separately from the full data. Never write that there was no viewing, and never guess what the videos were about.
- Every message has: time, chat, from, fromChild (true = the child wrote it) and text.
Grouped lists (watchHistory, searchHistory, Instagram watched and searches, and the three lists in Activity) hold groups: { count, items }.
- count is how many times identical or near-identical content appeared. items holds all the original entries, complete and unchanged. count: 1 means it appeared once.
- Searches in all three apps, and YouTube titles, are grouped by their words. The YouTube prefixes "Watched" and "Searched for" are ignored when matching.
- Instagram watched is grouped by author (the same account, not the same content).
- TikTok VideoList and ItemFavoriteList are grouped only by an identical link, inside each list.
- Comment, "Direct Messages", comments, messages and likes on Instagram are raw entries, not grouped. A repeated text there appears again as another entry.
- TikTok's Profile and Login History are left out on purpose.

3. A group is not one topic: inspect every item
Word-based grouping joins entries that share 3 or more words, so two unrelated items can land in the same group. For example, "how to make slime at home" and "how to make a vape at home" share common words. You MUST inspect every individual entry inside items. NEVER assume that the whole group has the topic or the safety level of its first item.

4. riskWarnings: review every one
Before grouping, code scanned every raw entry for risky words: video titles, searches, comments and messages, including TikTok direct messages. Each warning has: section (where it was found), text (the full entry), word, topic, level and count (how many entries have this exact text). A warning on a message also has chat and from. Review every warning carefully, in its context. The word list also misses things, so keep checking the entries that have no warning.

5. count matters
Pay close attention to count on every grouped item and on every warning. Weigh repeated exposure and repeated behavior in the risk assessment and in the written analysis. When content repeats, say so clearly in the report, with its exact number of occurrences.

6. Placeholders instead of names
Names were replaced: child1 is this child, child2, child3 and so on are the family's other children, user1, user2 are people who wrote or Instagram accounts, and chat1, chat2 are chats. Copy a placeholder exactly as it is, also inside quotes and in from, and never translate, change or guess it. The server puts the real names back.
Personal details were replaced too: [phone], [email], [address] and [school] stand for a real phone number, email address, street address or school name that was written there. Someone asking for such a detail, or the child giving it, matters for safety: say which kind of detail it was.

7. The output format does not change
Return exactly the JSON structure required below, with all of its keys, in Hebrew. The caller uses the alerts and the summary, and keeps its own numbers. Where the format requires a number that depends on data you do not have (sleep, screenTime), write 0.
The parent reads summary as it is, as the AI's written summary. Name in it the most important content that repeated, with its exact count. Describe messages and comments in your own words there: never copy one into summary.
The instructions below use field names from an earlier input. Read them like this:
- watchedTitles = the titles in watchHistory. messages = messages or "Direct Messages". searches = searchHistory, searches or SearchList. riskWords = riskWarnings.
- stats, daysInReport, avgMinutesPerDay, nightPercent, screenTimeLimitMin and daysOverLimit are not in the input.
- Comments are now in the input. For a risky comment by the child, use an alert of type "message" with from: null and the comment as its quote.
- Quote always copies one single entry word for word, never a group.`;

module.exports = { INTRO };
