const { createHash, timingSafeEqual } = require("node:crypto");
const defaultSupabase = require("./supabase.service");

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const MAX_TIMER_MS = 2 ** 31 - 1;
const PAGE_SIZE = 1000;
const RESEND_URL = "https://api.resend.com/emails";
const DEFAULT_UPLOAD_URL = "http://localhost:5173/#upload";
const TABLE_MISSING = ["PGRST205", "42P01"];
const OFF = { enabled: false, enabledAt: null, lastSentAt: null };

const env = (name) => (process.env[name] ?? "").trim();
const fail = (status, message) => Object.assign(new Error(message), { status });
const reminderMode = () => (env("RESEND_API_KEY") && env("REMINDER_FROM") ? "resend" : "mock");
const escapeHtml = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const weekStart = ({ enabledAt, lastSentAt }) => Math.max(Date.parse(enabledAt) || 0, Date.parse(lastSentAt) || 0);

function nextReminderDate(state, now = new Date()) {
  if (!state.enabled) return null;
  const start = weekStart(state);
  const weeks = Math.max(1, Math.floor((now.getTime() - start) / WEEK_MS) + 1);
  return new Date(start + weeks * WEEK_MS).toISOString();
}

function buildReminderEmail(uploadUrl = env("APP_UPLOAD_URL") || DEFAULT_UPLOAD_URL) {
  const subject = "תזכורת שבועית: הגיע הזמן להעלות קובץ חדש ל-FeedBack";
  const intro = "עבר שבוע, וזה הזמן להוריד את קובץ הנתונים מהאפליקציה של הילד או הילדה ולהעלות אותו ל-FeedBack.";
  const benefit = "כך הדוח נשאר מעודכן, ואפשר לראות מה השתנה מהשבוע שעבר.";
  const footer = "אפשר לכבות את התזכורת בכל רגע במסך ההגדרות.";
  const href = escapeHtml(uploadUrl);
  const html = `<!doctype html>
<html lang="he" dir="rtl">
  <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
  <body style="margin:0;padding:24px 16px;background:#f6f5fb;color:#111827;font-family:Heebo,Arial,sans-serif;">
    <div dir="rtl" style="max-width:520px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e8eaf2;border-radius:22px;text-align:right;line-height:1.6;">
      <p style="margin:0 0 6px;color:#6366f1;font-size:13px;font-weight:700;">FeedBack</p>
      <h1 style="margin:0 0 14px;font-size:24px;line-height:1.25;">הגיע הזמן לדוח חדש</h1>
      <p style="margin:0 0 10px;font-size:16px;">${intro}</p>
      <p style="margin:0 0 22px;font-size:16px;">${benefit}</p>
      <a href="${href}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:#6366f1;color:#ffffff;font-size:17px;font-weight:700;text-decoration:none;">להעלאת הקובץ</a>
      <p style="margin:24px 0 0;color:#64748b;font-size:13px;">${footer}</p>
    </div>
  </body>
</html>`;
  const text = [intro, benefit, `להעלאת הקובץ: ${uploadUrl}`, footer].join("\n\n");
  return { subject, html, text };
}

function checkCronSecret(req) {
  const secret = env("REMINDER_CRON_SECRET");
  if (!secret) throw fail(503, "REMINDER_CRON_SECRET is not configured");
  const hash = (s) => createHash("sha256").update(s).digest();
  const given = req.headers.authorization ?? "";
  if (!timingSafeEqual(hash(given), hash(`Bearer ${secret}`))) throw fail(401, "wrong or missing cron secret");
}

function createReminderService({
  supabase = defaultSupabase,
  fetch = (...args) => globalThis.fetch(...args),
  now = () => new Date(),
} = {}) {
  const memory = new Map();
  const delivered = new Map();
  let running = null;

  async function authenticate(req) {
    const auth = supabase.configured() ? await supabase.login(req) : null;
    if (!auth) throw fail(401, "login required");
    const db = supabase.asParent(auth);
    const { data, error } = await db.auth.getUser(auth.token);
    if (error) throw error.status >= 400 && error.status < 429 ? fail(401, "login required") : fail(502, "could not read the account");
    if (!data.user?.email) throw fail(404, "no email is stored for this account");
    return { db, id: data.user.id, email: data.user.email };
  }

  async function load({ db, id }) {
    const { data, error } = await db.from("reminders").select("enabled, enabled_at, last_sent_at").eq("parent_id", id).maybeSingle();
    if (TABLE_MISSING.includes(error?.code)) return memory.get(id) ?? OFF;
    if (error) throw error;
    return data ? { enabled: data.enabled, enabledAt: data.enabled_at, lastSentAt: data.last_sent_at } : OFF;
  }

  async function save({ db, id, email }, state) {
    const row = { parent_id: id, enabled: state.enabled, enabled_at: state.enabledAt, last_sent_at: state.lastSentAt };
    const { error } = await db.from("reminders").upsert(row, { onConflict: "parent_id" });
    if (TABLE_MISSING.includes(error?.code)) memory.set(id, { ...state, email });
    else if (error) throw error;
  }

  const view = (parent, state) => ({
    email: parent.email,
    enabled: state.enabled,
    nextReminderAt: nextReminderDate(state, now()),
    lastSentAt: state.lastSentAt,
    mode: reminderMode(),
  });

  async function deliver(to, { subject, html, text }, headers = {}) {
    let res;
    try {
      res = await fetch(RESEND_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ from: env("REMINDER_FROM"), to: [to], subject, html, text }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw fail(502, "could not reach Resend");
    }
    if (!res.ok) throw fail(502, `Resend refused the email (${res.status})`);
  }

  async function getSettings(req) {
    const parent = await authenticate(req);
    return view(parent, await load(parent));
  }

  async function setEnabled(req, enabled) {
    const parent = await authenticate(req);
    if (typeof enabled !== "boolean") throw fail(400, "enabled must be true or false");
    const state = await load(parent);
    if (state.enabled === enabled) return view(parent, state);
    const changed = { ...state, enabled, enabledAt: enabled ? now().toISOString() : null };
    await save(parent, changed);
    return view(parent, changed);
  }

  async function sendNow(req) {
    const parent = await authenticate(req);
    const state = await load(parent);
    const email = buildReminderEmail();
    if (reminderMode() === "mock") {
      console.log("[reminder] mock mode: the email was not sent");
      return { ...view(parent, state), sent: false, preview: { to: parent.email, ...email } };
    }
    await deliver(parent.email, email);
    const sent = { ...state, lastSentAt: now().toISOString() };
    try {
      await save(parent, sent);
    } catch (e) {
      console.error("[reminder] sent, but saving the date failed:", e.message);
    }
    return { ...view(parent, sent), sent: true };
  }

  function memoryStore() {
    return {
      rows: [...memory].map(([id, state]) => ({ id, ...state })).filter((row) => row.enabled),
      emailOf: async (row) => row.email,
      markSent: async (row, lastSentAt) => memory.set(row.id, { ...memory.get(row.id), lastSentAt }),
    };
  }

  async function openStore() {
    const admin = supabase.asAdmin();
    if (!admin) {
      console.warn("[reminder] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing: only reminders kept in memory are checked");
      return memoryStore();
    }
    const rows = [];
    for (;;) {
      const { data, error } = await admin
        .from("reminders")
        .select("parent_id, enabled_at, last_sent_at")
        .eq("enabled", true)
        .order("parent_id")
        .range(rows.length, rows.length + PAGE_SIZE - 1);
      if (TABLE_MISSING.includes(error?.code)) return memoryStore();
      if (error) throw error;
      if (!data.length) break;
      rows.push(...data.map((r) => ({ id: r.parent_id, enabledAt: r.enabled_at, lastSentAt: r.last_sent_at })));
    }
    return {
      rows,
      async emailOf({ id }) {
        const { data, error } = await admin.auth.admin.getUserById(id);
        if (error) throw error;
        return data.user?.email;
      },
      async markSent({ id }, lastSentAt) {
        const { error } = await admin.from("reminders").update({ last_sent_at: lastSentAt }).eq("parent_id", id);
        if (error) throw error;
      },
    };
  }

  async function sendIfDue(store, row, at) {
    const start = Math.max(weekStart(row), delivered.get(row.id) ?? 0);
    if (at.getTime() - start < WEEK_MS) return "skipped";
    const to = await store.emailOf(row);
    if (!to) throw new Error("no email is stored for this account");
    if (reminderMode() === "mock") {
      console.log("[reminder] mock mode: a due reminder was not sent");
      return "skipped";
    }
    await deliver(to, buildReminderEmail(), { "Idempotency-Key": `reminder-${row.id}-${start}` });
    delivered.set(row.id, at.getTime());
    try {
      await store.markSent(row, at.toISOString());
    } catch (e) {
      console.error("[reminder] sent, but saving the date failed:", e.message);
    }
    return "sent";
  }

  async function runAll(at) {
    const store = await openStore();
    const summary = { checked: store.rows.length, sent: 0, skipped: 0, errors: 0 };
    for (const row of store.rows) {
      try {
        summary[await sendIfDue(store, row, at)]++;
      } catch (e) {
        summary.errors++;
        console.error(`[reminder] parent ${row.id} failed:`, e.message);
      }
    }
    return summary;
  }

  function runDueReminders(at = now()) {
    running ??= runAll(at).finally(() => {
      running = null;
    });
    return running;
  }

  function startReminderScheduler() {
    if (env("NODE_ENV") === "test" || env("NODE_TEST_CONTEXT")) return null;
    const wanted = Number(env("REMINDER_CHECK_INTERVAL_MS"));
    const interval = wanted >= 1 && wanted <= MAX_TIMER_MS ? wanted : DAY_MS;
    const timer = setInterval(async () => {
      try {
        console.log("[reminder] daily check:", JSON.stringify(await runDueReminders()));
      } catch (e) {
        console.error("[reminder] daily check failed:", e.message);
      }
    }, interval);
    timer.unref();
    return timer;
  }

  return { getSettings, setEnabled, sendNow, runDueReminders, startReminderScheduler };
}

module.exports = { createReminderService, nextReminderDate, buildReminderEmail, checkCronSecret, ...createReminderService() };
