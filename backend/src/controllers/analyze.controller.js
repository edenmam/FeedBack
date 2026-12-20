// POST /api/analyze: contract 1 (parser output) in, contract 2 (report) out.
const { readBody, sendJson } = require("../utils/http");
const analyzeService = require("../services/analyze.service");

// POST /api/analyze: body = contract 1, answer = contract 2
async function analyze(req, res) {
  let parsed;
  try {
    parsed = JSON.parse(await readBody(req));
  } catch (e) {
    return sendJson(res, 400, {
      error:
        e.message === "too big" ? "הקובץ גדול מדי" : "הבקשה אינה JSON תקין",
    });
  }
  if (
    !parsed ||
    !parsed.stats ||
    !Array.isArray(parsed.searches) ||
    !Array.isArray(parsed.messages)
  ) {
    return sendJson(res, 400, {
      error: "הבקשה לא בפורמט חוזה 1 (חסרים stats, searches או messages)",
    });
  }

  try {
    sendJson(res, 200, await analyzeService.analyze(parsed));
  } catch (e) {
    console.error("analyze failed:", e.message);
    sendJson(res, 502, { error: "הניתוח נכשל: " + e.message });
  }
}

module.exports = { analyze };
