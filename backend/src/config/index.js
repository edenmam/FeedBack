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

module.exports = {
  port: process.env.PORT || 5180,
  paths: {
    root: ROOT,
    exampleReport: path.join(ROOT, "docs", "report-example.json"),
    public: path.join(ROOT, "public"), // the only folder served over HTTP
  },
  openai: {
    apiKey,
    baseUrl: env("OPENAI_BASE_URL", "https://api.openai.com/v1").replace(/\/+$/, ""),
    model: env("OPENAI_MODEL", "gpt-4o"), // e.g. gpt-4o-mini, cheaper
    enabled: apiKey.startsWith("sk-") && apiKey.length > 3, // otherwise: mock mode
  },
};
