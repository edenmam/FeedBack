// The system prompt for POST /api/analyze: an intro and four parts, joined into one prompt (one AI call per report).
// Part 0 (intro.js): what the input, beforeAI, looks like
// Part 1: the task and general rules · Part 2: content categories (each item on its own)
// Part 3: context (all the data together) · Part 4: risk levels and the report (contract 2)
// The server checks the answer afterwards (services/rules.service.js), so the rules here must stay in step with it:
// the alert types, the score bands, the night and limit thresholds, and the topic names in part 4.
// Changing any text here changes the prompt: backend/test/prompts.test.js will fail until its fingerprint is updated.
const { INTRO } = require("./intro");
const { TASK } = require("./task");
const { CONTENT_CATEGORIES } = require("./contentCategories");
const { CONTEXT_ANALYSIS } = require("./contextAnalysis");
const { REPORT } = require("./report");

// One system prompt, sent once per report
const SYSTEM_PROMPT = [INTRO, TASK, CONTENT_CATEGORIES, CONTEXT_ANALYSIS, REPORT].join("\n\n");

module.exports = { INTRO, TASK, CONTENT_CATEGORIES, CONTEXT_ANALYSIS, REPORT, SYSTEM_PROMPT };
