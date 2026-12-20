// Every address the server answers, besides the files in public/.
const analyzeController = require("../controllers/analyze.controller");
const kidsController = require("../controllers/kids.controller");

// path -> { METHOD: handler(req, res, url) }. A known path with another method gets 405.
const routes = {
  "/api/analyze": { POST: analyzeController.analyze },
  "/api/kids": { GET: kidsController.list },
  "/api/reports": { GET: kidsController.reports },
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
