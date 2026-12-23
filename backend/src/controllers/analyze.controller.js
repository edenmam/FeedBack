// POST /api/analyze: { beforeAI, period, kidId, childName } in, the AI's report (contract 2, without the numbers) out.
// beforeAI comes from parsers/analyze.js buildBeforeAI, with the real usernames: they are hidden here, on the server, before
// anything goes to OpenAI (analyze.service.js). kidId and childName are only for hiding the children's names.
const { readBody, sendJson } = require("../utils/http");
const { isObject, problemWith } = require("../utils/beforeAI");
const config = require("../config");
const analyzeService = require("../services/analyze.service");
const supabase = require("../services/supabase.service");
const { createUsage } = require("../services/usage.service");

const MAX_BODY = 2 * 1024 * 1024; // a month of TikTok is about 0.6 MB
const usage = createUsage(config.limits);

// Who is asking: { id, db }, or null after answering 401 / 503. Every request costs money, so online (and wherever
// Supabase is set up) only a logged-in parent may ask. In development without Supabase there is no login: { id: "local" }.
// db reads as this parent, so Row Level Security shows only their children.
async function whoAsks(req, res) {
  if (!supabase.configured()) {
    if (!config.production) return { id: "local", db: null };
    sendJson(res, 503, { error: "Supabase is not set up on the server (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)" });
    return null;
  }
  const auth = await supabase.login(req);
  if (auth) return { id: auth.userClaims.id, db: supabase.asParent(auth) };
  sendJson(res, 401, { error: "login required" });
  return null;
}

// What is wrong with the body, or null
function problemWithBody(body) {
  if (!isObject(body)) return "the body must be an object";
  if (body.period != null && !["week", "month"].includes(body.period)) return "period must be week or month";
  for (const k of ["kidId", "childName"])
    if (body[k] != null && (typeof body[k] !== "string" || body[k].length > 200)) return `${k} must be a short text`;
  return problemWith(body.beforeAI);
}

// The names to hide: { typed, child, others }. kidId is looked up only among this parent's own children, so another
// parent's child is not found and its name is never read. Not found, or no kidId (a new child, not saved yet): all of
// the parent's children are "others".
async function namesToHide(db, { kidId, childName }) {
  const typed = childName ?? null;
  if (!db) return { typed };
  const kids = await supabase.listKidProfiles(db);
  const kid = kidId ? kids.find((k) => k.id === kidId) : undefined;
  return { typed, child: kid?.child?.name ?? null, others: kids.filter((k) => k !== kid).map((k) => k.child?.name).filter((n) => n !== typed) };
}

// POST /api/analyze: 400 a bad body, 401 no login, 429 over the daily limit
async function analyze(req, res) {
  const parent = await whoAsks(req, res);
  if (!parent) return;

  let body;
  try {
    body = JSON.parse(await readBody(req, MAX_BODY));
  } catch (e) {
    return sendJson(res, 400, {
      error:
        e.message === "too big" ? "הקובץ גדול מדי" : "הבקשה אינה JSON תקין",
    });
  }
  const problem = problemWithBody(body);
  if (problem) return sendJson(res, 400, { error: `הבקשה לא תקינה: ${problem}` });

  // When the names cannot be read, nothing is sent: a child's name could reach OpenAI
  let names;
  try {
    names = await namesToHide(parent.db, body);
  } catch (e) {
    console.error("Supabase read failed:", e.message);
    return sendJson(res, 502, { error: "could not read from Supabase" });
  }

  if (!usage.take(parent.id))
    return sendJson(res, 429, { error: "הגעתם למספר הבדיקות המרבי להיום. אפשר לנסות שוב מחר." });

  try {
    sendJson(res, 200, await analyzeService.analyze(body, names));
  } catch (e) {
    console.error("analyze failed:", e.message);
    sendJson(res, 502, { error: "הניתוח נכשל: " + e.message });
  }
}

module.exports = { analyze };
