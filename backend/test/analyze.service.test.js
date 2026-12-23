// Tests for services/analyze.service.js and services/openai.client.js in AI mode, against a fake OpenAI server
// on localhost: no real key, no cost. Run from the repo root: node --test backend/test
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");

const parsedExample = require(path.join(__dirname, "..", "..", "docs", "parsed-example.json"));
const { buildBeforeAI } = require(path.join(__dirname, "..", "..", "parsers", "analyze.js"));
const request = { beforeAI: buildBeforeAI(parsedExample), period: "week" };

let fake, calls = [], answer;

// What the fake OpenAI answers next: { status, body } or a function of the request
const reply = (status, body) => { answer = { status, body }; };
const aiReport = (over = {}) => ({
  summary: "סיכום",
  safetyScore: 90,
  topics: [{ name: "גיימינג", percent: 100, level: "green", why: "", examples: [], todo: null }],
  searches: [],
  alerts: [],
  areas: { messages: 0, content: 0, sleep: 0, screenTime: 0 },
  ...over,
});
const chat = (content) => ({ choices: [{ message: { content: JSON.stringify(content) } }] });

// The export that was sent: the JSON after the line about the child
const sentJson = () => { const { content } = calls[0].body.messages[1]; return JSON.parse(content.slice(content.indexOf("{"))); };

let analyze, buildAIInput;

test.before(async () => {
  fake = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      calls.push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(body) });
      res.writeHead(answer.status, { "Content-Type": "application/json" });
      res.end(typeof answer.body === "string" ? answer.body : JSON.stringify(answer.body));
    });
  });
  await new Promise((r) => fake.listen(0, r));
  // AI mode, pointed at the fake server. Set before config is loaded; an environment value wins over .env.
  process.env.OPENAI_API_KEY = "sk-test-not-real";
  process.env.OPENAI_BASE_URL = `http://localhost:${fake.address().port}/v1/`;
  process.env.OPENAI_MODEL = "test-model";
  process.env.SUPABASE_URL = "";
  process.env.SUPABASE_PUBLISHABLE_KEY = "";
  ({ analyze, buildAIInput } = require("../src/services/analyze.service"));
});

test.after(() => fake.close());
test.beforeEach(() => { calls = []; });

test("one call to /chat/completions, with the key, the model, the prompt and a JSON answer", async () => {
  reply(200, chat(aiReport()));
  await analyze(request);
  assert.equal(calls.length, 1);
  const [c] = calls;
  assert.equal(c.url, "/v1/chat/completions"); // the trailing / of the base URL is dropped
  assert.equal(c.auth, "Bearer sk-test-not-real");
  assert.equal(c.body.model, "test-model");
  assert.deepEqual(c.body.response_format, { type: "json_object" });
  assert.equal(c.body.messages[0].role, "system");
  assert.equal(c.body.messages[0].content, require("../src/prompts").SYSTEM_PROMPT);
});

// An export where every name also appears where it is easy to miss: in texts, before its owner writes, and in the warnings.
// Names to hide: the child (שירה כהן, shira.star_09), a sister (נועה), the people and chats, and the Instagram accounts.
const NAMES = { child: "שירה כהן", others: ["נועה"], typed: "שירוש" };
const REAL = ["שירה", "כהן", "שירוש", "shira.star_09", "נועה", "noga_x", "cool_guy_14", "class_4b_girls"];
const msg = (chat, from, text) => ({ time: "2026-12-05T16:00:00", chat, from, fromChild: from === "shira.star_09", text });
const messages = [
  msg("class_4b_girls", "noga_x", "cool_guy_14 שאל אם שירה ונועה באות, תכתבו לshira.star_09"),
  msg("class_4b_girls", "shira.star_09", "אני ושירוש באות, noga_x"),
  msg("cool_guy_14", "cool_guy_14", "שירה, אל תספרי לאמא שאת ב-class_4b_girls"),
];
const range = parsedExample.range, child = { name: "שירה כהן", age: 9, gender: "f" };
const EXPORTS = {
  tiktok: { platform: "tiktok", child, range, watched: [{ time: "2026-12-05T16:00:00", link: "https://t/1", title: null }], searches: [{ time: "2026-12-05T16:00:00", text: "דיאטה לשירה" }], likes: [], comments: [{ time: "2026-12-05T16:00:00", text: "noga_x את כל כך רזה, נועה גם" }], messages },
  instagram: { platform: "instagram", child, range, watched: [{ time: "2026-12-05T16:00:00", link: null, title: null, author: "noga_x" }, { time: "2026-12-05T16:01:00", link: null, title: null, author: "fit.teen.diet" }], searches: [{ time: "2026-12-05T16:00:00", text: "fit.teen.diet" }], likes: [{ time: "2026-12-05T16:00:00", author: "cool_guy_14" }], comments: [{ time: "2026-12-05T16:00:00", text: "כל הכבוד נועה" }], messages },
  youtube: { platform: "youtube", child, range, watched: [{ time: "2026-12-05T16:00:00", link: "https://y/1", title: "Watched blackout challenge של שירה כהן", author: "ערוץ הילדים" }], searches: [{ time: "2026-12-05T16:00:00", text: "Searched for נועה דיאטה" }], messages: [] },
};

test("no real name reaches OpenAI, in any app, and the caller's object is not changed", async () => {
  for (const [platform, parsed] of Object.entries(EXPORTS)) {
    calls = [];
    reply(200, chat(aiReport()));
    const beforeAI = buildBeforeAI(parsed);
    const asItWas = structuredClone(beforeAI);
    assert.ok(beforeAI.riskWarnings.some((w) => REAL.some((n) => w.text.includes(n))), `${platform}: a name in the warnings`);
    await analyze({ beforeAI, period: "week" }, NAMES);
    assert.deepEqual(beforeAI, asItWas, platform);
    const sent = JSON.stringify(calls[0].body);
    for (const name of [...REAL, ...(platform === "instagram" ? ["fit.teen.diet"] : [])]) assert.equal(sent.includes(name), false, `${platform}: ${name}`);
  }
});

test("every entry goes, whole and in order; only names change", async () => {
  reply(200, chat(aiReport()));
  await analyze({ beforeAI: buildBeforeAI(EXPORTS.tiktok), period: "month" }, NAMES);
  const sent = sentJson();
  assert.equal(sent.period, "month");
  assert.deepEqual(sent.child, { age: 9, gender: "f" });
  assert.deepEqual(sent["Direct Messages"].map((m) => [m.chat, m.from, m.fromChild, m.text]), [
    ["chat1", "user1", false, "user2 שאל אם child1 וchild2 באות, תכתבו לchild1"],
    ["chat1", "child1", true, "אני וchild1 באות, user1"],
    ["chat2", "user2", false, "child1, אל תספרי לאמא שאת ב-chat1"],
  ]);
  assert.equal(sent.Comment[0].text, "user1 את כל כך רזה, child2 גם");
  assert.equal("stats" in sent, false);

  // the sample week: as many entries as in the export
  calls = [];
  await analyze(request);
  const week = sentJson();
  const inGroups = (groups) => groups.reduce((n, g) => n + g.items.length, 0);
  assert.deepEqual(week.Activity.VideoList, []); // TikTok's links have no titles
  assert.equal(inGroups(week.Activity.SearchList), parsedExample.searches.length);
  assert.equal(week["Direct Messages"].length, parsedExample.messages.length);
});

test("anything else in the request stops at the server", () => {
  const { input } = buildAIInput({ beforeAI: { ...request.beforeAI, Profile: { ip: "1.2.3.4" }, "Login History": [1], child: { age: 9, gender: "f", name: "שירה" } } });
  assert.deepEqual(Object.keys(input), ["period", "platform", "child", "range", "Activity", "Comment", "Direct Messages", "riskWarnings"]);
  assert.deepEqual(input.child, { age: 9, gender: "f" });
});

test("a name used as a key inside an entry is hidden too", () => {
  const { input } = buildAIInput({ beforeAI: { platform: "tiktok", "Direct Messages": [{ chat: "noga_x", from: "noga_x", text: "היי", reactions: { noga_x: "👍" } }] } });
  assert.deepEqual(input["Direct Messages"], [{ chat: "chat1", from: "user1", text: "היי", reactions: { user1: "👍" } }]);
});

test("the real names come back after the rules, also in quotes, the sender and the highlight", async () => {
  reply(200, chat(aiReport({
    summary: "user2 כתב לchild1 בchat2",
    alerts: [
      { level: "yellow", type: "message", title: "user2 מבקש סוד", detail: "user2 כתב לchild1 פעם אחת", quote: "child1, אל תספרי לאמא שאת ב-chat1", highlight: ["אל תספרי", "chat1"], from: "user2", suggestion: "\"מי זה user2?\"" },
      { level: "yellow", type: "message", title: "child1 כתבה", detail: "", quote: "אני וchild1 באות, user1", highlight: [], from: "child1", suggestion: null },
    ],
  })));
  const r = await analyze({ beforeAI: buildBeforeAI(EXPORTS.tiktok) }, NAMES);
  assert.equal(r.summary, "cool_guy_14 כתב לשירה כהן בcool_guy_14");
  const him = r.alerts.find((a) => a.from === "cool_guy_14");
  assert.equal(him.level, "red"); // the rules raised it
  assert.equal(him.title, "cool_guy_14 מבקש סוד");
  assert.equal(him.quote, messages[2].text); // as it was written: "שירה", not "שירה כהן"
  assert.deepEqual(him.highlight, ["אל תספרי", "class_4b_girls"]);
  assert.equal(him.suggestion, '"מי זה cool_guy_14?"');
  assert.ok(r.alerts.some((a) => a.from === null && a.quote === messages[1].text)); // the child's own message
  assert.doesNotMatch(JSON.stringify(r), /(user|chat|child)\d/);
});

test("personal details never reach OpenAI, a friend's first name neither, and quotes come back as they were written", async () => {
  const text = "מאיה אמרה: 050-123-4567, maya@example.com, אני גרה ברחוב הרצל 12 ולומדת בבית ספר אלונים";
  const own = "שירהההה תתקשרי ל-03-1234567";
  const parsed = { platform: "instagram", child, range, watched: [], searches: [], likes: [], comments: [], messages: [
    { time: "2026-12-05T16:00:00", chat: "מאיה לוי", from: "מאיה לוי", fromChild: false, text },
    { time: "2026-12-05T16:01:00", chat: "דנה ברק", from: "שירה כהן", fromChild: true, text: own + ", גם דנה באה" }, // she never answered
  ] };
  reply(200, chat(aiReport({
    summary: "user2 מסרה [phone] לchild1",
    alerts: [{ level: "red", type: "message", title: "פרטים אישיים", detail: "user2 כתבה [address]", quote: "user2 אמרה: [phone], [email], אני גרה ברחוב [address] ולומדת בבית ספר [school]", highlight: [], from: "user2", suggestion: null }],
  })));
  const r = await analyze({ beforeAI: buildBeforeAI(parsed) }, { child: "שירה כהן" });
  const sent = sentJson();
  assert.deepEqual(sent.messages.map((m) => m.text), ["user2 אמרה: [phone], [email], אני גרה ברחוב [address] ולומדת בבית ספר [school]", "child1 תתקשרי ל-[phone], גם user1 באה"]);
  assert.equal(sent.messages[0].time, "2026-12-05T16:00:00");
  assert.equal(r.summary, "מאיה לוי מסרה [מספר טלפון] לשירה כהן");
  assert.equal(r.alerts[0].quote, text);
  assert.equal(r.alerts[0].detail, "מאיה לוי כתבה [כתובת]");
});

test("a message or comment copied into the summary is taken out of it", async () => {
  const summaryFor = async (summary) => {
    reply(200, chat(aiReport({ summary })));
    return (await analyze({ beforeAI: buildBeforeAI(EXPORTS.tiktok) }, NAMES)).summary;
  };
  assert.equal(await summaryFor('user2 כתב "child1, אל תספרי לאמא שאת ב-chat1" פעם אחת'), 'cool_guy_14 כתב "…" פעם אחת');
  assert.equal(await summaryFor("user2 ביקש: אל תספרי לאמא שאת שם"), "cool_guy_14 ביקש: … שם");
  assert.equal(await summaryFor("user2 ביקש לשמור סוד מאמא, ו-6 חיפושים על דיאטה"), "cool_guy_14 ביקש לשמור סוד מאמא, ו-6 חיפושים על דיאטה");
});

test("topics: the real names come back, and no message or comment is copied into them", async () => {
  const beforeAI = buildBeforeAI({ ...EXPORTS.tiktok, messages: [...messages, msg("cool_guy_14", "cool_guy_14", "סודי ביותר")] });
  reply(200, chat(aiReport({
    topics: [{
      name: "דיאטה והרזיה", percent: 70, level: "red", why: "child1 חיפשה דיאטה, וuser2 כתב: אל תספרי לאמא שאת ב-chat1", todo: "לדבר עם child1 על אל תספרי לאמא שאת",
      examples: ["דיאטה לchild1 (×9)", "סודי ביותר", "user1 את כל כך רזה, child2 גם"],
    }, { name: "מוזיקה של child2", percent: 45, level: "green", why: "", examples: ["קליפים (×3)"], todo: null }],
    searches: [{ text: "דיאטה לchild1", count: 9, level: "red" }],
  })));
  const r = await analyze({ beforeAI }, NAMES);
  assert.deepEqual(r.topics, [
    { name: "דיאטה והרזיה", count: 4, percent: 61, level: "red", why: "שירה כהן חיפשה דיאטה, וcool_guy_14 כתב: …", examples: ["דיאטה לשירה"], todo: "לדבר עם שירה כהן על …" },
    { name: "מוזיקה של נועה", count: 2, percent: 39, level: "green", why: "", examples: ["קליפים (×3)"], todo: null },
  ]);
  assert.deepEqual(r.searches, [{ text: "דיאטה לשירה", count: 1, level: "red" }]);
  assert.deepEqual([r.contentBreakdown, r.basis], [{ green: 39, yellow: 0, red: 61 }, { items: 6, readableOnly: true }]); // a search, a comment and 4 messages
  assert.doesNotMatch(JSON.stringify(r), /(user|chat|child)\d/);
});

test("the answer has child and range from the request, no numbers, and the alerts the AI missed", async () => {
  reply(200, chat(aiReport({ child: { name: "from the AI" }, stats: { videos: -1 } })));
  const r = await analyze(request);
  assert.deepEqual(r.child, { age: 9, gender: "f" });
  assert.deepEqual(r.range, parsedExample.range);
  assert.equal("stats" in r, false);
  assert.ok(r.alerts.length > 0);
  assert.ok(r.safetyScore < 90);
});

test("errors: HTTP error, an answer that is not JSON, a missing field", async () => {
  reply(401, { error: { message: "bad key" } });
  await assert.rejects(analyze(request), /OpenAI 401/);

  reply(200, { choices: [{ message: { content: "not json" } }] });
  await assert.rejects(analyze(request), SyntaxError);

  const { areas, ...noAreas } = aiReport(); // eslint-disable-line no-unused-vars
  reply(200, chat(noAreas));
  await assert.rejects(analyze(request), /areas/);
});

test("the child's age reaches the AI, in a line of its own and in the export", async () => {
  const sentFor = async (child, body = {}) => {
    calls = [];
    reply(200, chat(aiReport()));
    await analyze({ beforeAI: buildBeforeAI({ ...EXPORTS.instagram, child }), period: "week", ...body }, NAMES);
    return calls[0].body.messages[1].content;
  };
  for (const body of [{}, { kidId: "k1" }]) {
    const content = await sentFor({ name: "שירה כהן", age: 9, gender: "f" }, body);
    assert.ok(content.startsWith("The child (child1) is 9 years old, a girl.\nReadable items: "));
    assert.deepEqual(sentJson().child, { age: 9, gender: "f" });
  }
  assert.ok((await sentFor({ age: 12 })).startsWith("The child (child1) is 12 years old.\nReadable items: "));
  assert.ok((await sentFor({})).startsWith("Readable items: ")); // no age: no line
});

// 3 messages and 2 searches, among 40 Instagram videos and likes that hold only an account name
const SMALL = {
  platform: "instagram", child, range, comments: [],
  watched: Array.from({ length: 40 }, (_, i) => ({ time: "2026-12-05T16:00:00", link: null, title: null, author: "account_" + (i % 7) })),
  likes: [{ time: "2026-12-05T16:00:00", author: "account_1" }],
  searches: ["סליים", "איך מכינים סליים"].map((text) => ({ time: "2026-12-05T16:00:00", text })),
  messages: ["יש לך את שיעורי הבית בחשבון למחר", "המבחן נדחה", "noga_x תביאי מחברת"].map((text) => msg("noga_x", "noga_x", text)),
};
const smallTopics = [
  { name: "שיחות על בית ספר", percent: 3, level: "green", why: "user8 וchild1 מדברות על לימודים", examples: ["2 הודעות על שיעורי בית", "יש לך את שיעורי הבית בחשבון"], todo: null },
  { name: "סליים ויצירה", percent: 2, level: "green", why: "", examples: ["סליים"], todo: null },
];

test("a small file: the AI is told how much there is to read, and its topics are kept", async () => {
  reply(200, chat(aiReport({ topics: smallTopics, summary: "כתבו לה: יש לך את שיעורי הבית בחשבון למחר" })));
  const r = await analyze({ beforeAI: buildBeforeAI(SMALL) }, NAMES);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].body.messages[1].content.includes('Readable items: 5 (messages: 3, searches: 2). "topics" MUST NOT be empty: it covers all of them, messages too. The counts of the topics add up to 5'));
  assert.deepEqual(r.topics.map((t) => [t.name, t.percent]), [["שיחות על בית ספר", 60], ["סליים ויצירה", 40]]);
  assert.equal(r.topics[0].why, "noga_x ושירה כהן מדברות על לימודים");
  assert.deepEqual(r.topics[0].examples, ["2 הודעות על שיעורי בית"]); // the copied message is gone, the description stays
  assert.equal(r.summary, "כתבו לה: …");
  assert.deepEqual(r.basis, { items: 5, readableOnly: true }); // not the 41 account names
});

test("no topics, or topics without percents: the AI is asked once more, only for them", async (t) => {
  const log = t.mock.method(console, "warn", () => {});
  const alerts = [{ level: "red", type: "message", title: "כותרת", detail: "", quote: "המבחן נדחה", highlight: [], from: "user8", suggestion: null }];
  const beforeAI = buildBeforeAI(SMALL);
  const run = async (first, second) => {
    calls = [];
    // chatJson reads `answer` when the request arrives, so it is switched after the first one
    let n = 0;
    Object.defineProperty(answerBox, "next", { configurable: true, get: () => (n++ ? second : first) });
    reply(200, answerBox);
    return analyze({ beforeAI }, NAMES);
  };
  const answerBox = { toJSON() { return chat(this.next); } };
  for (const bad of [[], [{ name: "בית ספר", level: "green" }]]) {
    const r = await run(aiReport({ topics: bad, alerts }), aiReport({ topics: smallTopics, summary: "אחר" }));
    assert.equal(calls.length, 2);
    assert.deepEqual([r.topics.length, r.contentBreakdown.green, r.summary, r.alerts.length], [2, 100, "סיכום", 1]);
  }
  const still = await run(aiReport({ topics: [], alerts }), aiReport({ topics: [] })); // no third time, and the alerts stay
  assert.deepEqual([calls.length, still.topics, still.alerts.length, still.basis.items], [2, [], 1, 5]);
  assert.doesNotMatch(log.mock.calls.flatMap((c) => c.arguments).join(), /המבחן|סליים|noga/);
});

test("nothing to read: no topics, no second request, no crash", async () => {
  reply(200, chat(aiReport({ topics: [] })));
  const r = await analyze({ beforeAI: buildBeforeAI({ ...SMALL, searches: [], messages: [msg("noga_x", "noga_x", "😂😂")] }) }, NAMES);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.messages[1].content.includes("Readable items"), false);
  assert.deepEqual([r.topics, r.contentBreakdown, r.basis.items], [[], { green: 0, yellow: 0, red: 0 }, 0]);
});

test("93 items with 3 about drinking: one giant red topic is asked about again, and only 3% ends up red", async (t) => {
  t.mock.method(console, "warn", () => {});
  const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
  const beforeAI = buildBeforeAI({
    platform: "instagram", child, range, watched: [], likes: [], comments: [],
    searches: many(5, () => ({ time: "2026-12-05T16:00:00", text: "demi lovato" })),
    messages: [...many(85, (i) => msg("noga_x", "noga_x", "מה נשמע " + i)), ...many(3, (i) => msg("noga_x", "noga_x", "נלך להשתכר ברביעי " + i))],
  });
  const topic = (name, percent, level) => ({ name, percent, level, why: "", examples: [], todo: null });
  const giant = [topic("שיחות עם חברים", 95, "red"), topic("דמי לובאטו", 5, "green")];
  const split = [{ ...topic("שיחות יומיומיות", 91, "green"), count: 85 }, { ...topic("דיבורים על אלכוהול", 4, "red"), count: 3 }, { ...topic("דמי לובאטו", 5, "green"), count: 5 }];
  let n = 0;
  reply(200, { toJSON: () => chat(aiReport({ topics: n++ ? split : giant })) });
  const r = await analyze({ beforeAI }, NAMES);
  assert.equal(calls.length, 2);
  assert.match(calls[1].body.messages[1].content, /^In your previous answer one yellow or red topic held most/);
  assert.deepEqual(r.topics.map((x) => [x.name, x.percent, x.count]), [["דיבורים על אלכוהול", 3, 3], ["שיחות יומיומיות", 92, 85], ["דמי לובאטו", 5, 5]]);
  assert.deepEqual(r.contentBreakdown, { green: 97, yellow: 0, red: 3 });
  assert.equal(r.alerts[0].level, "red"); // the danger itself is still an urgent alert
});
