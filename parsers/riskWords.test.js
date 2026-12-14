// Run: node --test parsers
const test = require("node:test"), assert = require("node:assert/strict");
const { RISK_WORDS, findRisks } = require("./riskWords");
const topics = text => findRisks(text).map(w => w.topic);

test("finds risky words in the sample searches and messages", () => {
  assert.deepEqual(topics("איך לרזות מהר"), ["diet"]);
  assert.deepEqual(topics("אל תספרי לאמא שלך שאנחנו מדברים"), ["stranger"]);
  assert.deepEqual(topics("free robux no verification"), ["scam", "scam"]);
});

test("red for a stranger, yellow for diet", () => {
  assert.equal(findRisks("אל תספרי לאמא")[0].level, "red");
  assert.equal(findRisks("what i eat in a day skinny")[0].level, "yellow");
});

test("whole words only: no false alarms", () => {
  assert.deepEqual(findRisks("kmspico download"), []);
  assert.deepEqual(findRisks("challenge accepted in math class"), []);
  assert.deepEqual(findRisks("ראיתי סרטון מצחיק"), []);
});

test("Hebrew prefix letters, capitals and punctuation", () => {
  assert.deepEqual(topics("ולהתאבד"), ["selfharm"]);
  assert.deepEqual(topics("SKINNY!!!"), ["diet"]);
  assert.deepEqual(topics("pls don't tell your mom!!"), ["stranger"]);
  assert.deepEqual(topics("בת כמה את?"), ["stranger"]);
});

test("empty text and a well-formed list", () => {
  assert.deepEqual(findRisks(""), []);
  assert.deepEqual(findRisks(null), []);
  for (const w of RISK_WORDS) {
    assert.ok(w.word && w.topic, JSON.stringify(w));
    assert.ok(["red", "yellow"].includes(w.level), w.word);
  }
});
