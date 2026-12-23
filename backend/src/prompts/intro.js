// Part 0: what the input is (beforeAI, made by parsers/analyze.js buildBeforeAI). Joined before the other parts in index.js.
// The parts after it were written for an older input, so the intro also says how to read their field names.
const INTRO = `INPUT GUIDE: read this before the instructions below.

1. The numbers are already done
All numeric data (watch hours and minutes, days, percentages, night viewing, screen-time limit, activity totals) has already been computed separately in code and goes straight to the parent. Do NOT recalculate, estimate or duplicate that numeric analysis. The input has no stats, so never create an alert of type "night" or "limit".

MOST IMPORTANT: judge everything by this child's exact age
Check ALL content against child.age (and child.gender when it matters): every message in every chat, comment, search, video title and topic. Ask about each one: is this safe and right for a child of exactly this age?
- Do NOT rely only on riskWarnings. Many serious things are not in it. Look yourself for alcohol and getting drunk ("להשתכר"), smoking and vaping, drugs, sexual content, gambling, weapons, violence, dangerous challenges, meeting strangers, going out late without an adult, and running away. A casual tone, a joke or a plan for later counts too.
- Both sides of a chat matter: a friend who suggests it (fromChild: false) and the child who writes it (fromChild: true, so from: null in the alert). One such message is enough for an alert: it does not have to repeat or be part of a pattern.
- In the alert, explain in Hebrew why it is a concern at this exact age, and write the age in title or detail. Use "red" when it is serious for this age: alcohol, drugs or danger for a young child is always "red".
- Different serious matters get separate alerts, also when one person wrote both. This replaces "one alert for each sender" below: it is one alert for each sender and matter.
- All the chats and lists come together in one request. Read every single message in every chat to the end, not only those in riskWarnings or the subjects that repeat most. An alert about one chat never replaces reading the others.
- Topics follow the same rule: age-inappropriate items get a small "yellow" or "red" topic of their own, never folded into a "green" one. They do NOT turn the ordinary items around them red (point 8).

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
- Quote always copies one single entry word for word, never a group.

8. topics and searches: what the parent sees first
These rules replace the topic rules below wherever they differ, including the list of fixed names ("שמות קבועים") and "todo: null לנושא green".
- Names are free. There is no list of allowed topics. Choose natural, descriptive Hebrew names for what this child really watched, searched and engaged with, such as "מוזיקה וקליפים", "מתכוני דיאטה והרזיה", "סליים ויצירה" or "אתגרים ותוכן מפחיד". These are only examples of style. Avoid catch-alls like "אחר" or "כללי", unless some items really fit no clear topic.
- NEVER return topics: [] when there is ANY readable item. Even 1 to 5 items, such as 3 messages and 2 searches, get topics. topics: [] is allowed only when the whole input has 0 readable texts; then say so in summary.
- Every readable item counts equally, and every one belongs to a topic:
  - YouTube: the titles in watchHistory, and searchHistory.
  - Instagram: searches, comments and messages. NOT watched and likes: they hold only a time and an account placeholder like user3, so leave them out of the topics and the percentages.
  - TikTok: SearchList, Comment and "Direct Messages", and any entry in VideoList or ItemFavoriteList that has a title.
- Split by BOTH subject AND safety level. NEVER put safe and risky items in one topic, messages included. For example, 93 items: 85 everyday messages, 3 messages about drinking and 5 searches for Demi Lovato are three topics: "שיחות יומיומיות עם חברים" (green, count 85), "דיבורים על אלכוהול" (red, count 3) and "חיפושים על דמי לובאטו" (green, count 5). One "שיחות עם חברים" in red for all 88 messages is WRONG.
- One dangerous message is a red alert in alerts AND a small red topic with only its own count. It does NOT make the ordinary messages red, also not those in the same chat or by the same person.
- When there are many everyday messages, split them by what they are about (school, games, plans, family) where that is clear.
- Give every topic two more keys, "count" and "riskyCount". count = exactly how many readable items are in it: the items of each group (split a mixed group) plus 1 for each message and comment. Do NOT count groups. Each item is counted in one topic only, so all the counts add up to the number of readable items. riskyCount = how many of those items are a concern in themselves: 0 in a green topic, and the same as count in a yellow or red one. If it would be smaller than count, the topic is mixed: split it.
- percent follows from count, and from nothing else: count divided by all the readable items. Not how serious the topic is. Whole numbers that add up to exactly 100. Never leave percent or count out.
- The number of topics follows the content. This replaces "4 עד 7 נושאים" below: a small file can have 1 to 3. With few items, give each distinct subject its own concrete name, even for 1 item (20 for 1 of 5). Never put unreadable placeholders or a mix of subjects in "אחר".
- The omitted TikTok videos and likes are not part of topics: the percentages describe only the readable content.
- Never hide risky content inside a green topic. When a group mixes safe and risky items (slime and vape), or an item matches riskWarnings, put the risky items in a yellow or red topic of their own.
- level: "green" = safe and right for this age, "yellow" = worth attention or borderline, "red" = unsafe or harmful at child.age.
- why: 1 or 2 short sentences in Hebrew that explain the level for a child of exactly this age.
- examples: up to 3 real, readable examples: a video title or a search as it is, or a short description. When it repeated, add the exact count at the end, like "(×6)". NEVER copy the text of a private message or a comment here: describe it safely instead, like "התכתבות על תכנון שתייה" or "2 הודעות על שיעורי בית".
- todo: 2 or 3 short sentences in Hebrew for the parent, about this situation and this exact age. The parent already knows that it is dangerous, so NEVER write filler like "שוחחו עם הילדה על הסכנות", "הסבירו לה את החשיבות של" or "עקבו אחרי הפעילות". Write as a warm, experienced counselor, without blame or panic. For yellow and red, give:
  1. an opening sentence the parent can really say, in quotation marks: curious, about what the child felt or meant, not an accusation or a quiz. In words a child of this age uses, and in the right gender for the child. It can be about a friend or in general, so the child does not feel spied on.
  2. one concrete step for this week that fits what was found: for example, agreeing on a code word the child can text to be picked up from anywhere without questions, finding out together who the person behind an account is, or checking with another parent what is planned for that day.
  3. when it helps, what to avoid: taking the phone away, reading messages out loud, or a talk in front of siblings.
  Fit it to the age: up to 8 it is short and through play or a story, at 9 to 12 it is about friends and how to say no without losing them, and from 13 it respects privacy and agrees on rules together. A 9-year-old who writes about getting drunk often repeats something she heard: first find out where it came from. For self-harm, a threat or an adult who approaches the child, say to act today and to call 105 (online harm to children) or ער״ן at 1201 (distress).
  For green: one short, specific idea for sharing this interest, such as what to ask or do together. Never copy a private message or a comment into todo.
- searches: every different search once, with its exact text, how many times that exact text appears, and an accurate level: "green", "yellow" or "red". The report colors the searches by it.`;

module.exports = { INTRO };
