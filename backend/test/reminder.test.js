process.env.SUPABASE_URL = "";
process.env.SUPABASE_PUBLISHABLE_KEY = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.REMINDER_CRON_SECRET = "";
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createReminderService, nextReminderDate, buildReminderEmail } = require("../src/services/reminder.service");
const { createApp } = require("../src/app");

const DAY = 24 * 60 * 60 * 1000;
const EMAIL = "parent@example.com";
const START = "2026-12-01T10:00:00.000Z";

let clock, user, userError, table, tableMissing, requests, resendStatus, accounts, updateError;

const fakeDb = {
  auth: { getUser: async () => ({ data: { user }, error: userError }) },
  from: () => ({
    select: () => ({
      eq: (_column, id) => ({
        maybeSingle: async () => (tableMissing ? { data: null, error: { code: "PGRST205" } } : { data: table.get(id) ?? null, error: null }),
      }),
    }),
    upsert: async (row) => {
      if (tableMissing) return { error: { code: "PGRST205" } };
      table.set(row.parent_id, row);
      return { error: null };
    },
  }),
};
const fakeSupabase = {
  configured: () => true,
  login: async (req) => (req.headers.authorization === "Bearer good" ? { token: "good" } : null),
  asParent: () => fakeDb,
  asAdmin: () => null,
};
const fakeAdmin = {
  auth: {
    admin: {
      getUserById: async (id) => (accounts[id] ? { data: { user: { id, email: accounts[id] } }, error: null } : { data: { user: null }, error: new Error("User not found") }),
    },
  },
  from: () => ({
    select: () => ({
      eq: (column, value) => ({
        order: () => ({
          range: async (from, to) => {
            if (tableMissing) return { data: null, error: { code: "PGRST205" } };
            const rows = [...table.values()].filter((r) => r[column] === value);
            return { data: rows.slice(from, Math.min(to + 1, from + 2)), error: null };
          },
        }),
      }),
    }),
    update: (change) => ({
      eq: async (_column, id) => {
        if (updateError) return { error: updateError };
        table.set(id, { ...table.get(id), ...change });
        return { error: null };
      },
    }),
  }),
};
const adminSupabase = { ...fakeSupabase, asAdmin: () => fakeAdmin };
const fakeFetch = async (url, options) => {
  requests.push({ url, ...options, body: JSON.parse(options.body) });
  return new Response("{}", { status: resendStatus });
};

const parent = { headers: { authorization: "Bearer good" } };
const stranger = { headers: {} };
const service = (over = {}) => createReminderService({ supabase: fakeSupabase, fetch: fakeFetch, now: () => new Date(clock), ...over });
const status = (code) => (e) => e.status === code;
const daysAgo = (days) => new Date(clock - days * DAY).toISOString();
const addParent = (id, enabledDaysAgo, sentDaysAgo, enabled = true) => {
  accounts[id] = `${id}@example.com`;
  table.set(id, { parent_id: id, enabled, enabled_at: daysAgo(enabledDaysAgo), last_sent_at: sentDaysAgo == null ? null : daysAgo(sentDaysAgo) });
};
const runner = () => service({ supabase: adminSupabase });
const recipients = () => requests.map((r) => r.body.to[0]).sort();

test.beforeEach(() => {
  clock = Date.parse(START);
  user = { id: "u1", email: EMAIL };
  userError = null;
  table = new Map();
  tableMissing = false;
  requests = [];
  resendStatus = 200;
  accounts = {};
  updateError = null;
  process.env.RESEND_API_KEY = "re_test_not_real";
  process.env.REMINDER_FROM = "FeedBack <from@example.com>";
  process.env.APP_UPLOAD_URL = "https://app.example.com/#upload";
});

test("mock mode when either setting is missing: a preview, nothing sent, no last-sent date", async (t) => {
  const log = t.mock.method(console, "log", () => {});
  for (const name of ["RESEND_API_KEY", "REMINDER_FROM"]) {
    const value = process.env[name];
    process.env[name] = "";
    const result = await service().sendNow(parent);
    process.env[name] = value;
    assert.equal(result.mode, "mock");
    assert.equal(result.sent, false);
    assert.equal(result.lastSentAt, null);
    assert.equal(result.preview.to, EMAIL);
    assert.match(result.preview.html, /https:\/\/app\.example\.com\/#upload/);
  }
  assert.equal(requests.length, 0);
  assert.equal(log.mock.callCount(), 2);
});

test("resend mode: one API call to the signed-in parent's email, and the date is saved", async () => {
  const result = await service().sendNow(parent);
  assert.equal(requests.length, 1);
  const [request] = requests;
  assert.equal(request.url, "https://api.resend.com/emails");
  assert.equal(request.method, "POST");
  assert.equal(request.headers.Authorization, "Bearer re_test_not_real");
  assert.deepEqual(request.body.to, [EMAIL]);
  assert.equal(request.body.from, "FeedBack <from@example.com>");
  assert.match(request.body.html, /dir="rtl"/);
  assert.equal(result.mode, "resend");
  assert.equal(result.sent, true);
  assert.equal(result.preview, undefined);
  assert.equal(table.get("u1").last_sent_at, START);
});

test("an email in the request is ignored", async () => {
  await service().sendNow({ ...parent, body: { email: "other@example.com" }, email: "other@example.com" });
  assert.deepEqual(requests[0].body.to, [EMAIL]);
});

test("Resend refuses or cannot be reached: 502 without the key, and no last-sent date", async () => {
  resendStatus = 403;
  await assert.rejects(service().sendNow(parent), (e) => e.status === 502 && !e.message.includes("re_test"));
  const offline = service({ fetch: async () => { throw new Error("offline"); } });
  await assert.rejects(offline.sendNow(parent), status(502));
  assert.equal(table.size, 0);
});

test("no signed-in parent is 401, an account without an email is 404, and nothing is sent", async () => {
  const actions = (s, req) => [s.getSettings(req), s.setEnabled(req, true), s.sendNow(req)];
  for (const action of actions(service(), stranger)) await assert.rejects(action, status(401));
  for (const action of actions(service({ supabase: { ...fakeSupabase, configured: () => false } }), parent)) await assert.rejects(action, status(401));
  user = { id: "u1" };
  for (const action of actions(service(), parent)) await assert.rejects(action, status(404));
  user = null;
  userError = { status: 403 };
  for (const action of actions(service(), parent)) await assert.rejects(action, status(401));
  userError = { status: 503 };
  await assert.rejects(service().getSettings(parent), status(502));
  assert.equal(requests.length, 0);
});

test("nextReminderDate: null when off, 7 days after turning on or sending, never in the past", () => {
  const at = (days) => new Date(Date.parse(START) + days * DAY);
  assert.equal(nextReminderDate({ enabled: false, enabledAt: null, lastSentAt: START }, at(0)), null);
  assert.equal(nextReminderDate({ enabled: true, enabledAt: START, lastSentAt: null }, at(0)), at(7).toISOString());
  assert.equal(nextReminderDate({ enabled: true, enabledAt: START, lastSentAt: at(3).toISOString() }, at(3)), at(10).toISOString());
  assert.equal(nextReminderDate({ enabled: true, enabledAt: START, lastSentAt: null }, at(7)), at(14).toISOString());
  assert.equal(nextReminderDate({ enabled: true, enabledAt: START, lastSentAt: null }, at(20)), at(21).toISOString());
});

test("turning on and off: saved per parent, and turning on twice keeps the date", async () => {
  const s = service();
  assert.deepEqual(await s.getSettings(parent), { email: EMAIL, enabled: false, nextReminderAt: null, lastSentAt: null, mode: "resend" });
  const on = await s.setEnabled(parent, true);
  assert.equal(on.enabled, true);
  assert.equal(on.nextReminderAt, new Date(clock + 7 * DAY).toISOString());
  clock += 2 * DAY;
  assert.equal((await s.setEnabled(parent, true)).nextReminderAt, on.nextReminderAt);
  assert.equal((await service().getSettings(parent)).enabled, true);
  user = { id: "u2", email: "second@example.com" };
  assert.equal((await s.getSettings(parent)).enabled, false);
  user = { id: "u1", email: EMAIL };
  const off = await s.setEnabled(parent, false);
  assert.equal(off.enabled, false);
  assert.equal(off.nextReminderAt, null);
  for (const bad of ["true", 1, undefined]) await assert.rejects(s.setEnabled(parent, bad), status(400));
});

test("without the reminders table the state is kept in memory", async () => {
  tableMissing = true;
  const s = service();
  await s.setEnabled(parent, true);
  assert.equal((await s.getSettings(parent)).enabled, true);
  assert.equal((await s.sendNow(parent)).lastSentAt, START);
  assert.equal((await service().getSettings(parent)).enabled, false);
});

test("the email is Hebrew, has the upload link, and escapes it", () => {
  const email = buildReminderEmail('https://app.example.com/?a=1&b="x"');
  assert.match(email.subject, /תזכורת שבועית/);
  assert.match(email.html, /href="https:\/\/app\.example\.com\/\?a=1&amp;b=&quot;x&quot;"/);
  assert.match(email.text, /https:\/\/app\.example\.com/);
});

test("the routes need a login", async (t) => {
  t.mock.method(console, "error", () => {});
  const server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`;
  const calls = [["GET", "/api/reminders"], ["PUT", "/api/reminders"], ["POST", "/api/reminders/send"]];
  for (const [method, path] of calls) {
    const res = await fetch(base + path, { method, body: method === "PUT" ? '{"enabled":true}' : undefined });
    assert.equal(res.status, 401, `${method} ${path}`);
  }
  assert.equal((await fetch(base + "/api/reminders/send")).status, 405);
});

test("runDueReminders sends after 7 days and skips disabled parents and newer dates", async () => {
  addParent("never-sent", 7);
  addParent("sent-long-ago", 30, 8);
  addParent("sent-recently", 30, 6);
  addParent("just-enabled", 1);
  addParent("enabled-again", 2, 40);
  addParent("disabled", 30, 30, false);
  assert.deepEqual(await runner().runDueReminders(new Date(clock)), { checked: 5, sent: 2, skipped: 3, errors: 0 });
  assert.deepEqual(recipients(), ["never-sent@example.com", "sent-long-ago@example.com"]);
  assert.equal(table.get("never-sent").last_sent_at, START);
  assert.equal(table.get("sent-long-ago").last_sent_at, START);
  assert.equal(table.get("sent-recently").last_sent_at, daysAgo(6));
  assert.equal(table.get("disabled").last_sent_at, daysAgo(30));
});

test("runDueReminders is due at exactly 7 days, not a millisecond before", async () => {
  addParent("u1", 7);
  assert.equal((await runner().runDueReminders(new Date(clock - 1))).sent, 0);
  assert.equal((await runner().runDueReminders(new Date(clock))).sent, 1);
});

test("runDueReminders does not send twice: same day, after a restart, or at the same time", async () => {
  addParent("u1", 10);
  const s = runner();
  await Promise.all([s.runDueReminders(), s.runDueReminders()]);
  assert.equal(requests.length, 1);
  clock += DAY / 2;
  assert.deepEqual(await s.runDueReminders(), { checked: 1, sent: 0, skipped: 1, errors: 0 });
  assert.deepEqual(await runner().runDueReminders(), { checked: 1, sent: 0, skipped: 1, errors: 0 });
  assert.equal(requests.length, 1);
  clock += 7 * DAY;
  assert.equal((await s.runDueReminders()).sent, 1);
  assert.notEqual(requests[0].headers["Idempotency-Key"], requests[1].headers["Idempotency-Key"]);
});

test("runDueReminders keeps last_sent_at when the send fails, and retries on the next run", async (t) => {
  t.mock.method(console, "error", () => {});
  addParent("u1", 30, 9);
  const before = table.get("u1").last_sent_at;
  resendStatus = 500;
  assert.deepEqual(await runner().runDueReminders(), { checked: 1, sent: 0, skipped: 0, errors: 1 });
  assert.equal(table.get("u1").last_sent_at, before);
  resendStatus = 200;
  assert.equal((await runner().runDueReminders()).sent, 1);
  assert.equal(requests[0].headers["Idempotency-Key"], requests[1].headers["Idempotency-Key"]);
});

test("runDueReminders: one failing account does not stop the others", async (t) => {
  t.mock.method(console, "error", () => {});
  addParent("a", 8);
  addParent("b", 8);
  addParent("c", 8);
  delete accounts.b;
  assert.deepEqual(await runner().runDueReminders(), { checked: 3, sent: 2, skipped: 0, errors: 1 });
  assert.equal(table.get("b").last_sent_at, null);
});

test("runDueReminders: a sent email whose date was not saved is not sent again by this server", async (t) => {
  t.mock.method(console, "error", () => {});
  addParent("u1", 8);
  updateError = new Error("database is down");
  const s = runner();
  assert.equal((await s.runDueReminders()).sent, 1);
  assert.equal((await s.runDueReminders()).skipped, 1);
  assert.equal(requests.length, 1);
});

test("runDueReminders in mock mode sends nothing and keeps last_sent_at", async (t) => {
  t.mock.method(console, "log", () => {});
  process.env.RESEND_API_KEY = "";
  addParent("u1", 8);
  assert.deepEqual(await runner().runDueReminders(), { checked: 1, sent: 0, skipped: 1, errors: 0 });
  assert.equal(requests.length, 0);
  assert.equal(table.get("u1").last_sent_at, null);
});

test("runDueReminders without the service role key uses the reminders kept in memory", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  tableMissing = true;
  const s = service();
  assert.deepEqual(await s.runDueReminders(), { checked: 0, sent: 0, skipped: 0, errors: 0 });
  await s.setEnabled(parent, true);
  clock += 7 * DAY;
  assert.equal((await s.runDueReminders()).sent, 1);
  assert.deepEqual(recipients(), [EMAIL]);
  assert.equal((await s.getSettings(parent)).lastSentAt, new Date(clock).toISOString());
  assert.equal((await s.runDueReminders()).skipped, 1);
  assert.match(warn.mock.calls[0].arguments[0], /SUPABASE_SERVICE_ROLE_KEY/);
});

test("the scheduler: off in tests, one unref'd timer, safe interval, and a failed run does not throw", async (t) => {
  assert.equal(service().startReminderScheduler(), null);
  const context = process.env.NODE_TEST_CONTEXT;
  t.after(() => {
    process.env.NODE_TEST_CONTEXT = context;
    delete process.env.REMINDER_CHECK_INTERVAL_MS;
  });
  process.env.NODE_TEST_CONTEXT = "";
  const timers = [];
  const unref = t.mock.fn();
  t.mock.method(globalThis, "setInterval", (tick, ms) => {
    timers.push({ tick, ms });
    return { unref };
  });
  t.mock.method(console, "log", () => {});
  const error = t.mock.method(console, "error", () => {});
  for (const value of ["", "3600000", "0", "-5", "abc", "99999999999"]) {
    process.env.REMINDER_CHECK_INTERVAL_MS = value;
    runner().startReminderScheduler();
  }
  assert.deepEqual(timers.map((x) => x.ms), [DAY, 3600000, DAY, DAY, DAY, DAY]);
  assert.equal(unref.mock.callCount(), 6);
  addParent("u1", 8);
  await timers[0].tick();
  assert.equal(requests.length, 1);
  service({ supabase: { ...fakeSupabase, asAdmin: () => { throw new Error("bad key"); } } }).startReminderScheduler();
  await timers.at(-1).tick();
  assert.equal(error.mock.callCount(), 1);
});

test("POST /api/reminders/run: 503 without a configured secret, 401 for a wrong one, a summary for the right one", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  const server = http.createServer(createApp());
  await new Promise((r) => server.listen(0, r));
  t.after(() => {
    server.close();
    process.env.REMINDER_CRON_SECRET = "";
  });
  const run = (authorization) =>
    fetch(`http://localhost:${server.address().port}/api/reminders/run`, { method: "POST", headers: authorization ? { authorization } : {} });
  process.env.REMINDER_CRON_SECRET = "";
  for (const header of [undefined, "Bearer ", "Bearer anything"]) assert.equal((await run(header)).status, 503);
  process.env.REMINDER_CRON_SECRET = "test-cron-secret";
  for (const header of [undefined, "Bearer wrong", "test-cron-secret", "Bearer test-cron-secret2"]) assert.equal((await run(header)).status, 401);
  const ok = await run("Bearer test-cron-secret");
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { checked: 0, sent: 0, skipped: 0, errors: 0 });
});
