// All settings in one place. Loads the repo-root .env once (built into Node, no packages); no .env is fine.
// A variable already in the environment wins over .env, even when it is empty (the tests rely on this).
// Require this file before anything that reads process.env (services/supabase.service.js reads SUPABASE_* when it is called).
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..", "..");

try {
  process.loadEnvFile(path.join(ROOT, ".env"));
} catch {
  /* no .env: mock mode, and the Supabase routes answer 503 */
}

const env = (name, fallback = "") => (process.env[name] ?? fallback).trim();

const apiKey = env("OPENAI_API_KEY");

// A whole number from the environment, or the default when it is missing or not a number. 0 is a valid limit.
const count = (name, fallback) => (/^\d+$/.test(env(name)) ? Number(env(name)) : fallback);

module.exports = {
  port: process.env.PORT || 5180,
  production: env("NODE_ENV") === "production", // Render sets it. Online, POST /api/analyze always needs a login
  paths: {
    root: ROOT,
    exampleReport: path.join(ROOT, "docs", "report-example.json"),
    public: path.join(ROOT, "public"), // the old pages, in legacy/
    app: process.env.APP_DIR || path.join(ROOT, "frontend", "dist"), // the built app (npm run build); APP_DIR is for the tests
  },
  openai: {
    apiKey,
    baseUrl: env("OPENAI_BASE_URL", "https://api.openai.com/v1").replace(/\/+$/, ""),
    model: env("OPENAI_MODEL", "gpt-4o"), // e.g. gpt-4o-mini, cheaper
    enabled: apiKey.startsWith("sk-") && apiKey.length > 3, // otherwise: mock mode
  },
  // How many times POST /api/analyze may run in one day (UTC). One upload makes 2 requests (a weekly and a monthly report).
  limits: {
    perParent: count("AI_DAILY_LIMIT_PER_PARENT", 60),
    total: count("AI_DAILY_LIMIT_TOTAL", 300),
  },
};
