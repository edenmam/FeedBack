// The server as it runs online: the built app at "/", and POST /api/analyze only for a logged-in parent, up to a daily limit.
// Supabase is a small local server with its own signing key, and there is no OpenAI key (mock mode, no cost).
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { generateKeyPairSync, sign } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const beforeAI = require(path.join(ROOT, "parsers", "analyze.js")).buildBeforeAI(require(path.join(ROOT, "docs", "parsed-example.json")));
const body = JSON.stringify({ beforeAI, period: "week" });
const key = generateKeyPairSync("ec", { namedCurve: "P-256" });
const otherKey = generateKeyPairSync("ec", { namedCurve: "P-256" });
const children = [];
let kidsFail = false, sentToAI = [];
const KIDS = { a: [{ id: "kid-a", child: { name: "שירה כהן" } }, { id: "kid-a2", child: { name: "יואב" } }], b: [{ id: "kid-b", child: { name: "תמר" } }] };
let supabase, supabaseUrl, appDir;

const listen = (s) => new Promise((r) => s.listen(0, () => r(s.address().port)));
async function freePort() {
  const s = http.createServer();
  const port = await listen(s);
  await new Promise((r) => s.close(r));
  return port;
}

async function start(env) {
  const port = await freePort();
  const child = spawn(process.execPath, ["backend/src/server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), NODE_ENV: "production", OPENAI_API_KEY: "", APP_DIR: appDir, SUPABASE_URL: "", SUPABASE_PUBLISHABLE_KEY: "", ...env },
  });
  children.push(child);
  await new Promise((resolve, reject) => {
    let log = "";
    const onData = (d) => { log += d; if (log.includes("running at")) resolve(); };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`server exited (${code}):\n${log}`)));
  });
  return `http://localhost:${port}`;
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(sub, { privateKey = key.privateKey, exp = Math.floor(Date.now() / 1000) + 600 } = {}) {
  const data = `${b64({ alg: "ES256", kid: "test", typ: "JWT" })}.${b64({ sub, exp, iss: `${supabaseUrl}/auth/v1`, aud: "authenticated", role: "authenticated" })}`;
  return `${data}.${sign("sha256", Buffer.from(data), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}
const analyze = (base, jwt, body_ = body) =>
  fetch(`${base}/api/analyze`, { method: "POST", headers: { "Content-Type": "application/json", ...(jwt && { Authorization: `Bearer ${jwt}` }) }, body: body_ });

test.before(async () => {
  appDir = fs.mkdtempSync(path.join(os.tmpdir(), "feedback-app-"));
  fs.mkdirSync(path.join(appDir, "assets"));
  fs.writeFileSync(path.join(appDir, "index.html"), "<title>the new app</title>");
  fs.writeFileSync(path.join(appDir, "assets", "index-abc.js"), "1");
  supabase = http.createServer((req, res) => {
    if (req.url.startsWith("/rest/v1/kids")) { // Row Level Security: only the rows of the parent in the token
      const { sub } = JSON.parse(Buffer.from(req.headers.authorization.split(".")[1], "base64url"));
      res.writeHead(kidsFail ? 500 : 200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(kidsFail ? { message: "down" } : KIDS[sub] ?? []));
    }
    if (req.url.startsWith("/openai/")) { // a stand-in for OpenAI: keeps what it was sent, answers an empty report
      let sent = "";
      req.on("data", (c) => (sent += c));
      return req.on("end", () => {
        const { content } = JSON.parse(sent).messages[1];
        sentToAI.push(JSON.parse(content.slice(content.indexOf("{")))); // after the lines about the child and the content
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ summary: "child1, child2", safetyScore: 90, topics: [], searches: [], alerts: [], areas: {} }) } }] }));
      });
    }
    res.writeHead(req.url.endsWith("/jwks.json") ? 200 : 404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ keys: [{ ...key.publicKey.export({ format: "jwk" }), kid: "test", alg: "ES256", use: "sig" }] }));
  });
  supabaseUrl = `http://localhost:${await listen(supabase)}`;
});

test.after(() => {
  children.forEach((c) => c.kill());
  supabase.close();
  fs.rmSync(appDir, { recursive: true, force: true });
});

test("the built app is at /, and the old pages stay in /legacy/", async () => {
  const base = await start();
  for (const p of ["/", "/index.html"]) assert.match(await (await fetch(base + p)).text(), /the new app/, p);
  assert.match((await fetch(`${base}/assets/index-abc.js`)).headers.get("content-type"), /javascript/);
  assert.equal((await fetch(`${base}/legacy/`)).status, 200);
  for (const p of ["/.env", "/assets/..%2f..%2f.env", "/assets", "/package.json", "/backend/src/server.js"])
    assert.equal((await fetch(base + p)).status, 404, p);
});

test("without Supabase settings, nobody can use the AI online", async () => {
  assert.equal((await analyze(await start())).status, 503);
});

test("the AI needs a valid login, and stops at the parent's daily limit", async () => {
  const base = await start({ SUPABASE_URL: supabaseUrl, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", AI_DAILY_LIMIT_PER_PARENT: "2" });
  assert.equal((await analyze(base)).status, 401);
  assert.equal((await analyze(base, "sb_publishable_test")).status, 401);
  assert.equal((await analyze(base, token("a", { privateKey: otherKey.privateKey }))).status, 401);
  assert.equal((await analyze(base, token("a", { exp: 1000 }))).status, 401);

  assert.equal((await analyze(base, token("a"))).status, 200);
  assert.equal((await analyze(base, token("a"))).status, 200);
  assert.equal((await analyze(base, token("a"))).status, 429);
  assert.equal((await analyze(base, token("b"))).status, 200);
});

test("kidId: only the parent's own children are read, and all their names are hidden", async () => {
  const base = await start({ SUPABASE_URL: supabaseUrl, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", OPENAI_API_KEY: "sk-test-not-real", OPENAI_BASE_URL: `${supabaseUrl}/openai` });
  const ask = async (parent, over) => {
    sentToAI = [];
    const texts = ["שירה ויואב באו", "תמר באה"].map((text) => ({ text }));
    const r = await analyze(base, token(parent), JSON.stringify({ beforeAI: { platform: "tiktok", Comment: texts }, ...over }));
    return { status: r.status, sent: sentToAI[0]?.Comment.map((c) => c.text), summary: (await r.json()).summary };
  };
  // the parent's own child: their name and the sibling's name are hidden, and come back
  assert.deepEqual(await ask("a", { kidId: "kid-a" }), { status: 200, sent: ["child1 וchild2 באו", "תמר באה"], summary: "שירה כהן, יואב" });
  // another parent's child: not found, so that name is neither read nor returned; the parent's own children are still hidden
  const other = await ask("a", { kidId: "kid-b" });
  assert.equal(other.status, 200);
  assert.deepEqual(other.sent, ["child2 וchild3 באו", "תמר באה"]);
  assert.doesNotMatch(other.summary, /תמר/);
  // a new child, not saved yet: the name typed in the form is hidden
  assert.deepEqual((await ask("new", { childName: "תמר" })).sent, ["שירה ויואב באו", "child1 באה"]);
  // the names cannot be read: nothing is sent to the AI
  kidsFail = true;
  assert.deepEqual(await ask("a", { kidId: "kid-a" }), { status: 502, sent: undefined, summary: undefined });
  kidsFail = false;
});
