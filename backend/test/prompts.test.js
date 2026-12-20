// The system prompt must stay byte for byte what it was in prompts.js (repo root) before it was split
// into backend/src/prompts/. The fingerprints below were taken from that file (commit bfa610c).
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
  SYSTEM_PROMPT: [15097, "2ac80bf8b65d77bd342a6127f3c6a9073e76e80568fc2ae28af2d273a1b832d3"],
};

for (const [name, [length, hash]] of Object.entries(EXPECTED)) {
  test(`${name} is byte for byte the same as before the split`, () => {
    assert.equal(typeof prompts[name], "string");
    assert.equal(prompts[name].length, length, `${name}: length changed`);
    assert.equal(sha256(prompts[name]), hash, `${name}: text changed`);
  });
}

test("the system prompt is the four parts in order, with a blank line between them", () => {
  const { TASK, CONTENT_CATEGORIES, CONTEXT_ANALYSIS, REPORT, SYSTEM_PROMPT } = prompts;
  assert.equal(SYSTEM_PROMPT, `${TASK}\n\n${CONTENT_CATEGORIES}\n\n${CONTEXT_ANALYSIS}\n\n${REPORT}`);
});

test("no Windows line endings, whatever the checkout does", () => {
  // template literals turn CRLF into LF, so a Windows checkout sends the same bytes as a Linux one
  assert.equal(prompts.SYSTEM_PROMPT.includes("\r"), false);
});
