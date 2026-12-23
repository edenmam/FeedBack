// Baseline tests for server.js: what it serves, what it refuses, and /api/analyze in mock mode.
// Run from the repo root: node --test backend/test
// The server runs as a child process with an empty OpenAI key (mock mode: no OpenAI call, no cost)
// and no Supabase settings, whatever is in .env. An empty value in the environment wins over .env.
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const parsedExample = require(path.join(ROOT, "docs", "parsed-example.json"));
const { buildBeforeAI } = require(path.join(ROOT, "parsers", "analyze.js"));
const request = { beforeAI: buildBeforeAI(parsedExample), period: "week", kidId: null, childName: "שירה" };
const reportExample = require(path.join(ROOT, "docs", "report-example.json"));

let child, base;

// A free port, so the tests never clash with a server already running on 5180
const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => resolve(port)); });
    s.on("error", reject);
  });

test.before(async () => {
  const port = await freePort();
  base = `http://localhost:${port}`;
  child = spawn(process.execPath, ["server.js"], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), OPENAI_API_KEY: "", SUPABASE_URL: "", SUPABASE_PUBLISHABLE_KEY: "", NODE_ENV: "", APP_DIR: path.join(ROOT, "no-build") },
  });
  let log = "";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("server did not start:\n" + log)), 10000);
    const onData = (d) => { log += d; if (log.includes("running at")) { clearTimeout(timer); resolve(); } };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => { clearTimeout(timer); reject(new Error(`server exited (${code}):\n${log}`)); });
  });
  assert.match(log, /mock mode/, "tests must run in mock mode");
});

test.after(() => child?.kill());

const get = (p) => fetch(base + p);
const post = (p, body) => fetch(base + p, { method: "POST", headers: { "Content-Type": "application/json" }, body });

// ---------- static files ----------

test("serves the pages in public/legacy/", async () => {
  for (const [p, type] of [["/legacy/", "text/html"], ["/legacy/index.html", "text/html"], ["/legacy/mock-feedback.html", "text/html"], ["/legacy/prototype.html", "text/html"], ["/legacy/logo.png", "image/png"]]) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get("content-type"), new RegExp(type), p);
  }
});

test("the old addresses redirect to public/legacy/, keeping the query", async () => {
  const redirects = {
    "/": "/legacy/",
    "/index.html": "/legacy/index.html",
    "/mock-feedback.html?name=x&g=f": "/legacy/mock-feedback.html?name=x&g=f",
    "/prototype.html": "/legacy/prototype.html",
    "/logo.png": "/legacy/logo.png",
  };
  for (const [from, to] of Object.entries(redirects)) {
    const r = await fetch(base + from, { redirect: "manual" });
    assert.equal(r.status, 302, from);
    assert.equal(r.headers.get("location"), to, from);
  }
  // and following it lands on the page
  const r = await get("/");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type"), /text\/html/);
});

test("never serves .env or other repo files", async () => {
  const blocked = [
    "/.env", "/.env.example", "/server.js", "/prompts.js", "/backend/supabase.js", "/parsers/analyze.js",
    "/backend/src/config/index.js", "/backend/src/prompts/index.js", "/backend/src/services/openai.client.js",
    "/docs/report-example.json", "/sample-data/age9/user_data_tiktok.json", "/package.json",
    "/..%2f.env", "/%2e%2e/.env", "/./.env", "/%2e/.env", "/.%65nv", "/logo.png/../.env", "/backend/../.env",
    "/index.html%00.env",
    "/legacy/../.env", "/legacy/..%2f..%2f.env", "/legacy/%2e%2e/%2e%2e/.env", "/legacy/..\\..\\.env", "/legacy/.env",
    "/public/legacy/index.html", "/legacy/index.html%00.png", "/legacy",
  ];
  for (const p of blocked) {
    const r = await get(p);
    const body = await r.text();
    assert.equal(r.status, 404, p);
    assert.doesNotMatch(body, /OPENAI|SUPABASE|sk-/, p);
  }
});

test("a malformed URL gets 400 and the server keeps running", async () => {
  const r = await get("/%E0%A4%A");
  assert.equal(r.status, 400);
  assert.equal((await get("/")).status, 200);
});

// ---------- POST /api/analyze (mock mode) ----------

test("mock mode answers in contract 2 without the numbers, with child and range from the request", async () => {
  const r = await post("/api/analyze", JSON.stringify(request));
  assert.equal(r.status, 200);
  const report = await r.json();
  assert.deepEqual(Object.keys(report).sort(), Object.keys(reportExample).filter((k) => k !== "stats").sort());
  assert.deepEqual(report.child, { age: 9, gender: "f" });
  assert.deepEqual(report.range, parsedExample.range);
  // the rest is the example report
  assert.equal(report.safetyScore, reportExample.safetyScore);
  assert.deepEqual(report.alerts, reportExample.alerts);
});

test("missing and empty sections are fine", async () => {
  for (const beforeAI of [{ platform: "youtube" }, { platform: "instagram", messages: [] }, { platform: "tiktok", Activity: null, Comment: null }])
    assert.equal((await post("/api/analyze", JSON.stringify({ beforeAI }))).status, 200, JSON.stringify(beforeAI));
});

test("a body of 1.9 MB passes, one over 2 MB gets 400", async () => {
  const big = (bytes) => JSON.stringify({ beforeAI: { platform: "tiktok", Comment: [{ text: "a".repeat(bytes) }] } });
  assert.equal((await post("/api/analyze", big(1.9 * 1024 * 1024))).status, 200);
  const over = await post("/api/analyze", big(2.1 * 1024 * 1024)).catch(() => null); // the server may close the connection first
  if (over) assert.equal(over.status, 400);
});

test("a body that is not JSON gets 400", async () => {
  const r = await post("/api/analyze", "not json");
  assert.equal(r.status, 400);
  assert.ok((await r.json()).error);
});

test("a body without a valid beforeAI gets 400", async () => {
  const bad = [null, [], {}, { beforeAI: null }, { beforeAI: [] }, { beforeAI: {} }, { beforeAI: { platform: "combined" } }, { beforeAI: { platform: "toString" } },
    { beforeAI: { platform: "youtube", watchHistory: {} } }, { beforeAI: { platform: "tiktok", Activity: { VideoList: "x" } } }, { beforeAI: { platform: "youtube", riskWarnings: 5 } },
    { ...request, period: "year" }, { ...request, kidId: 7 }, { ...request, childName: {} }, parsedExample];
  for (const body of bad) {
    const r = await post("/api/analyze", JSON.stringify(body));
    assert.equal(r.status, 400, JSON.stringify(body).slice(0, 80));
  }
});

test("an API address with the wrong method gets 405", async () => {
  assert.equal((await get("/api/analyze")).status, 405);
  assert.equal((await post("/api/kids", "{}")).status, 405);
  assert.equal((await post("/api/reports", "{}")).status, 405);
});

test("an unknown API address gets 404", async () => {
  assert.equal((await get("/api/nothing")).status, 404);
  assert.equal((await post("/api/nothing", "{}")).status, 404);
});

// ---------- Supabase routes without settings ----------

test("the Supabase routes answer 503 when Supabase is not set up", async () => {
  for (const p of ["/api/kids", "/api/reports?kid=1&period=week"]) {
    const r = await get(p);
    assert.equal(r.status, 503, p);
  }
});
