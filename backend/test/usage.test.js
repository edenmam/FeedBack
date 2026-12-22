// The daily limits of POST /api/analyze.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createUsage } = require("../src/services/usage.service");

test("each parent has their own daily limit", () => {
  const usage = createUsage({ perParent: 2, total: 10 }, () => "2026-12-22");
  assert.deepEqual([usage.take("a"), usage.take("a"), usage.take("a")], [true, true, false]);
  assert.equal(usage.take("b"), true);
});

test("all parents together have a daily limit, and a refused request is not counted", () => {
  const usage = createUsage({ perParent: 1, total: 2 }, () => "2026-12-22");
  assert.deepEqual([usage.take("a"), usage.take("a"), usage.take("b"), usage.take("c")], [true, false, true, false]);
});

test("a new day starts from 0", () => {
  let day = "2026-12-22";
  const usage = createUsage({ perParent: 1, total: 1 }, () => day);
  assert.deepEqual([usage.take("a"), usage.take("a")], [true, false]);
  day = "2026-12-23";
  assert.equal(usage.take("a"), true);
});
