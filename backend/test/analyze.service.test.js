// Tests for services/analyze.service.js and services/openai.client.js in AI mode, against a fake OpenAI server
// on localhost: no real key, no cost. Run from the repo root: node --test backend/test
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("node:path");

const parsedExample = require(path.join(__dirname, "..", "..", "docs", "parsed-example.json"));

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
  await analyze(parsedExample);
  assert.equal(calls.length, 1);
  const [c] = calls;
  assert.equal(c.url, "/v1/chat/completions"); // the trailing / of the base URL is dropped
  assert.equal(c.auth, "Bearer sk-test-not-real");
  assert.equal(c.body.model, "test-model");
  assert.deepEqual(c.body.response_format, { type: "json_object" });
  assert.equal(c.body.messages[0].role, "system");
  assert.equal(c.body.messages[0].content, require("../src/prompts").SYSTEM_PROMPT);
});

test("the AI never gets the child's name field or the video links", async () => {
  reply(200, chat(aiReport()));
  await analyze(parsedExample);
  const sent = calls[0].body.messages[1].content;
  // only age and gender; the name can still appear inside a message someone wrote, which is sent on purpose
  assert.deepEqual(JSON.parse(sent).child, { age: parsedExample.child.age, gender: parsedExample.child.gender });
  assert.doesNotMatch(sent, /"name"/);
  const link = parsedExample.watched.find((w) => w.link)?.link;
  assert.ok(link, "the sample has links to look for");
  assert.equal(sent.includes(link), false);
});

test("the answer is contract 2: child, range and stats copied, the rest from the AI after the rules", async () => {
  reply(200, chat(aiReport({ child: { name: "from the AI" }, stats: { videos: -1 } })));
  const r = await analyze(parsedExample);
  assert.deepEqual(r.child, parsedExample.child);
  assert.deepEqual(r.range, parsedExample.range);
  assert.deepEqual(r.stats, parsedExample.stats);
  // the sample has red alerts the AI "missed", so the rules add them and the score drops from 90
  assert.ok(r.alerts.length > 0);
  assert.ok(r.safetyScore < 90);
});

test("buildAIInput: risk words are marked, the child's own messages say so", () => {
  const input = buildAIInput(parsedExample);
  assert.equal(input.platform, parsedExample.platform);
  assert.equal(input.searches.length, parsedExample.searches.length);
  assert.ok(input.searches.some((s) => s.riskWords), "the sample has risky searches");
  const own = parsedExample.messages.find((m) => m.fromChild);
  if (own) assert.ok(input.messages.some((m) => m.from === "הילד/ה" && m.text === own.text));
});

test("errors: HTTP error, an answer that is not JSON, a missing field", async () => {
  reply(401, { error: { message: "bad key" } });
  await assert.rejects(analyze(parsedExample), /OpenAI 401/);

  reply(200, { choices: [{ message: { content: "not json" } }] });
  await assert.rejects(analyze(parsedExample), SyntaxError);

  const { areas, ...noAreas } = aiReport(); // eslint-disable-line no-unused-vars
  reply(200, chat(noAreas));
  await assert.rejects(analyze(parsedExample), /areas/);
});
