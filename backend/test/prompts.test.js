// The system prompt must stay byte for byte what it was in prompts.js (repo root) before it was split
// into backend/src/prompts/. The fingerprints of the four parts were taken from that file (commit bfa610c).
// INTRO was added later, before them: OLD_PROMPT below is the whole prompt as it was, and it must stay complete after the intro.
// Run from the repo root: node --test backend/test
//
// If you change the prompt on purpose, this test fails: run the line below, check the parts you meant to change
// are the only ones that changed, and paste the new values here in the same commit as the prompt change.
//   node -e "const p=require('./backend/src/prompts');for(const k in p)console.log(k,p[k].length,require('crypto').createHash('sha256').update(p[k]).digest('hex'))"
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const prompts = require("../src/prompts");

const sha256 = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");

const EXPECTED = {
  TASK: [2364, "804d193dfb00b38546fc773c1415aeb517809e70ca126dae270c457dc237598c"],
  CONTENT_CATEGORIES: [6106, "e2c0245f15d08e9b741ddab060ce55e4bc22e0689d166fba1773a129b52bb24a"],
  CONTEXT_ANALYSIS: [2217, "a22e36c0103285c64e41bfba1f74a36f3a427b19fd718fe42cd78bbd6ef61b42"],
  REPORT: [4404, "e773595cc097f6e0653154107544c842eaf62ef658c70a5db40a34ea06ad3ac3"],
  INTRO: [5549, "6733e003bc74e6bece460dc9dfcb5ce6914335b2017e6b8283e3246a51ad74e4"],
  SYSTEM_PROMPT: [20648, "bf408028caee1a01c03342321c328b90e9e36802d10e322da89084e309751b92"],
};

const OLD_PROMPT = [15097, "2ac80bf8b65d77bd342a6127f3c6a9073e76e80568fc2ae28af2d273a1b832d3"];

for (const [name, [length, hash]] of Object.entries(EXPECTED)) {
  test(`${name} is byte for byte what it should be`, () => {
    assert.equal(typeof prompts[name], "string");
    assert.equal(prompts[name].length, length, `${name}: length changed`);
    assert.equal(sha256(prompts[name]), hash, `${name}: text changed`);
  });
}

test("the system prompt is the intro and the four parts in order, with a blank line between them", () => {
  const { INTRO, TASK, CONTENT_CATEGORIES, CONTEXT_ANALYSIS, REPORT, SYSTEM_PROMPT } = prompts;
  assert.equal(SYSTEM_PROMPT, `${INTRO}\n\n${TASK}\n\n${CONTENT_CATEGORIES}\n\n${CONTEXT_ANALYSIS}\n\n${REPORT}`);
});

test("the intro was only added before the old prompt, which is complete and unchanged", () => {
  const old = prompts.SYSTEM_PROMPT.slice(prompts.INTRO.length + 2);
  assert.deepEqual([old.length, sha256(old)], OLD_PROMPT);
});

test("the intro names every key that buildBeforeAI makes", () => {
  const { buildBeforeAI } = require("../../parsers/analyze.js");
  const child = { age: 9, gender: "f" }, range = { from: "2026-12-03", to: "2026-12-09" };
  for (const platform of ["youtube", "instagram", "tiktok"]) {
    const b = buildBeforeAI({ platform, child, range, watched: [], searches: [], likes: [], comments: [], messages: [] });
    for (const key of [...Object.keys(b), ...Object.keys(b.Activity ?? {})]) assert.ok(prompts.INTRO.includes(key), `${platform}: ${key}`);
  }
});

test("no Windows line endings, whatever the checkout does", () => {
  // template literals turn CRLF into LF, so a Windows checkout sends the same bytes as a Linux one
  assert.equal(prompts.SYSTEM_PROMPT.includes("\r"), false);
});
