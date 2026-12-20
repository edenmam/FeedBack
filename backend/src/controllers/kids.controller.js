// GET /api/kids and GET /api/reports: the logged-in parent's stored children and reports, from Supabase.
// Same answers as backend/supabase.js handle(): 503 not set up, 401 no login, 400 no kid, 502 read failed.
const supabase = require("../../supabase");
const { sendJson } = require("../utils/http");

// Checks Supabase and the login, then runs `read` with a client that reads as this parent
async function asLoggedInParent(req, res, read) {
  if (!supabase.configured())
    return sendJson(res, 503, { error: "Supabase is not set up on the server (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)" });
  const auth = await supabase.login(req);
  if (!auth) return sendJson(res, 401, { error: "login required" });
  try {
    await read(supabase.asParent(auth));
  } catch (e) {
    console.error("Supabase read failed:", e.message);
    sendJson(res, 502, { error: "could not read from Supabase" });
  }
}

// GET /api/kids: the children, each with their latest weekly and monthly report
function list(req, res) {
  return asLoggedInParent(req, res, async (db) => sendJson(res, 200, await supabase.listKids(db)));
}

// GET /api/reports?kid=...&period=week&limit=12: one child's reports, newest first
function reports(req, res, url) {
  return asLoggedInParent(req, res, async (db) => {
    const kid = url.searchParams.get("kid");
    if (!kid) return sendJson(res, 400, { error: "kid is required" });
    sendJson(res, 200, await supabase.listReports(db, { kid, period: url.searchParams.get("period") || "week", limit: url.searchParams.get("limit") }));
  });
}

module.exports = { list, reports };
