// Every address the server answers, besides the files in public/.
const analyzeController = require("../controllers/analyze.controller");
const kidsController = require("../controllers/kids.controller");
const reminders = require("../services/reminder.service");
const { readBody, sendJson } = require("../utils/http");

const reminderRoute = (action) => async (req, res) => {
  try {
    sendJson(res, 200, await action(req));
  } catch (e) {
    console.error("reminder failed:", e.message);
    sendJson(res, e.status ?? 502, { error: e.status ? e.message : "could not read or save the reminder" });
  }
};

async function toggleReminder(req) {
  const body = await readBody(req, 1024).then(JSON.parse).catch(() => null);
  return reminders.setEnabled(req, body?.enabled);
}

async function runReminders(req) {
  reminders.checkCronSecret(req);
  return reminders.runDueReminders();
}

// path -> { METHOD: handler(req, res, url) }. A known path with another method gets 405.
const routes = {
  "/api/analyze": { POST: analyzeController.analyze },
  "/api/kids": { GET: kidsController.list },
  "/api/reports": { GET: kidsController.reports },
  "/api/reminders": { GET: reminderRoute(reminders.getSettings), PUT: reminderRoute(toggleReminder) },
  "/api/reminders/send": { POST: reminderRoute(reminders.sendNow) },
  "/api/reminders/run": { POST: reminderRoute(runReminders) },
};

// The old single-page report and mockups now live in public/legacy/. The old addresses still work.
const redirects = {
  "/": "/legacy/",
  "/index.html": "/legacy/index.html",
  "/mock-feedback.html": "/legacy/mock-feedback.html",
  "/prototype.html": "/legacy/prototype.html",
  "/logo.png": "/legacy/logo.png",
};

module.exports = { routes, redirects };
