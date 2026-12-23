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
const body = fs.readFileSync(path.join(ROOT, "docs", "parsed-example.json"), "utf8");
const key = generateKeyPairSync("ec", { namedCurve: "P-256" });
const otherKey = generateKeyPairSync("ec", { namedCurve: "P-256" });
const children = [];
const links = new Set(["A".repeat(43), "B".repeat(43)]); // the working upload links of AI agents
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
const analyze = (base, jwt) =>
  fetch(`${base}/api/analyze`, { method: "POST", headers: { "Content-Type": "application/json", ...(jwt && { Authorization: `Bearer ${jwt}` }) }, body });

test.before(async () => {
  appDir = fs.mkdtempSync(path.join(os.tmpdir(), "feedback-app-"));
  fs.mkdirSync(path.join(appDir, "assets"));
  fs.writeFileSync(path.join(appDir, "index.html"), "<title>the new app</title>");
  fs.writeFileSync(path.join(appDir, "assets", "index-abc.js"), "1");
  supabase = http.createServer(async (req, res) => {
    if (req.url === "/rest/v1/rpc/agent_link_child") {
      let sent = "";
      for await (const c of req) sent += c;
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(links.has(JSON.parse(sent).token) ? { name: "x", gender: "f", age: 9 } : null));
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

test("an AI agent's upload link may use the AI too, with its own daily limit; a wrong one may not", async () => {
  const base = await start({ SUPABASE_URL: supabaseUrl, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", AI_DAILY_LIMIT_PER_PARENT: "2", AI_DAILY_LIMIT_TOTAL: "3" });
  const ask = (link) => fetch(`${base}/api/analyze`, { method: "POST", headers: { "Content-Type": "application/json", "X-Agent-Link": link }, body }).then((r) => r.status);
  for (const link of ["", "short", "C".repeat(43), "A".repeat(44)]) assert.equal(await ask(link), 401, link);
  assert.equal((await fetch(`${base}/api/analyze?link=${"A".repeat(43)}`, { method: "POST", body })).status, 401); // never from the address
  assert.deepEqual([await ask("A".repeat(43)), await ask("A".repeat(43)), await ask("A".repeat(43))], [200, 200, 429]);
  assert.deepEqual([await ask("B".repeat(43)), await ask("B".repeat(43))], [200, 429]); // the limit for everyone together
  // a link opens only the AI check, never the parent's children or reports
  for (const p of ["/api/kids", "/api/reports?kid=1"]) assert.equal((await fetch(base + p, { headers: { "X-Agent-Link": "A".repeat(43) } })).status, 401, p);
});
