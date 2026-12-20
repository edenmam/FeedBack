// Tests for backend/src/utils. Run from the repo root: node --test backend/test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { daysBetween } = require("../src/utils/dates");
const { createStatic } = require("../src/utils/static");

test("daysBetween counts both days", () => {
  assert.equal(daysBetween("2026-12-03", "2026-12-09"), 7);
  assert.equal(daysBetween("2026-12-09", "2026-12-09"), 1);
  assert.equal(daysBetween("2026-11-10", "2026-12-09"), 30);
  assert.equal(daysBetween("2026-03-25", "2026-03-31"), 7); // across a clock change
});

// Calls the handler with a fake response; resolves with what it sent
const serve = (handler, urlPath) =>
  new Promise((resolve) => {
    const res = {
      writeHead(status, headers = {}) { this.status = status; this.headers = headers; },
      end(body = "") { resolve({ status: this.status, headers: this.headers, body: String(body) }); },
    };
    handler(res, urlPath);
  });

// A folder with a page, a sub-folder, and secrets next to it and inside it
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "static-test-"));
const pub = path.join(tmp, "public");
fs.mkdirSync(path.join(pub, "legacy"), { recursive: true });
fs.writeFileSync(path.join(pub, "legacy", "index.html"), "<p>legacy</p>");
fs.writeFileSync(path.join(pub, "logo.png"), "png");
fs.writeFileSync(path.join(pub, ".env"), "SECRET=inside");
fs.writeFileSync(path.join(tmp, ".env"), "SECRET=outside");
fs.writeFileSync(path.join(tmp, "server.js"), "secret code");
test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test("serves files inside the folder, with index.html for a folder path", async () => {
  const s = createStatic({ dir: pub });
  let r = await serve(s, "/legacy/");
  assert.equal(r.status, 200);
  assert.equal(r.body, "<p>legacy</p>");
  assert.match(r.headers["Content-Type"], /text\/html/);
  r = await serve(s, "/legacy/index.html");
  assert.equal(r.status, 200);
  r = await serve(s, "/logo.png");
  assert.equal(r.headers["Content-Type"], "image/png");
});

test("never serves files outside the folder, dot files, folders or missing files", async () => {
  const s = createStatic({ dir: pub });
  for (const p of ["/../.env", "/../server.js", "/legacy/../../.env", "/.env", "/legacy/.env", "/legacy/../.env", "/legacy", "/missing.html", "/logo.png\0.html", "/" + tmp.replace(/\\/g, "/") + "/.env", "/C:/Windows/win.ini"]) {
    const r = await serve(s, p);
    assert.equal(r.status, 404, p);
    assert.doesNotMatch(r.body, /SECRET|secret/, p);
  }
});

test("with an allow-list, only those paths are served", async () => {
  const s = createStatic({ dir: pub, allow: new Set(["logo.png"]) });
  assert.equal((await serve(s, "/logo.png")).status, 200);
  assert.equal((await serve(s, "/legacy/index.html")).status, 404);
  assert.equal((await serve(s, "/")).status, 404);
});
