// POST /api/analyze: contract 1 (parser output) in, contract 2 (report) out.
const { readBody, sendJson } = require("../utils/http");
const config = require("../config");
const analyzeService = require("../services/analyze.service");
const supabase = require("../services/supabase.service");
const { createUsage } = require("../services/usage.service");

const MAX_BODY = 2 * 1024 * 1024; // the app sends only the messages worth reading, far less than this
const usage = createUsage(config.limits);

// Who is asking: { id }, or null after answering 401 / 503. Every request costs money, so online (and wherever
// Supabase is set up) only a logged-in parent may ask, or their AI agent with a working upload link. In development without Supabase there is no login: { id: "local" }.
async function whoAsks(req, res) {
  if (!supabase.configured()) {
    if (!config.production) return { id: "local" };
    sendJson(res, 503, { error: "Supabase is not set up on the server (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)" });
    return null;
  }
  const auth = await supabase.login(req);
  if (auth) return { id: auth.userClaims.id };
  const link = await supabase.agentLink(req); // the parent's AI agent, with the same daily limits
  if (link) return link;
  sendJson(res, 401, { error: "login required" });
  return null;
}

// POST /api/analyze: body = contract 1, answer = contract 2. 401 no login, 429 over the daily limit
async function analyze(req, res) {
  const parent = await whoAsks(req, res);
  if (!parent) return;

  let parsed;
  try {
    parsed = JSON.parse(await readBody(req, MAX_BODY));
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

  if (!usage.take(parent.id))
    return sendJson(res, 429, { error: "הגעתם למספר הבדיקות המרבי להיום. אפשר לנסות שוב מחר." });

  try {
    sendJson(res, 200, await analyzeService.analyze(parsed));
  } catch (e) {
    console.error("analyze failed:", e.message);
    sendJson(res, 502, { error: "הניתוח נכשל: " + e.message });
  }
}

module.exports = { analyze };
