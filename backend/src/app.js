// The request handler: API routes, then redirects, then the files in public/. One error boundary for all of them.
const config = require("./config"); // first: it loads .env
const { routes, redirects } = require("./routes");
const { createStatic } = require("./utils/static");
const { sendJson } = require("./utils/http");

function createApp() {
  // Only public/ is served over HTTP. Everything else in the repo (.env, server code, sample data) is never sent.
  const serveStatic = createStatic({ dir: config.paths.public });

  return async function app(req, res) {
    try {
      const url = new URL(req.url, "http://localhost");
      let urlPath;
      try {
        urlPath = decodeURIComponent(url.pathname);
      } catch {
        return sendJson(res, 400, { error: "bad URL" }); // e.g. "/%E0%A4%A"
      }

      const route = routes[urlPath];
      if (route) {
        const handler = route[req.method];
        if (!handler) return sendJson(res, 405, { error: `use ${Object.keys(route).join(" or ")}` });
        return await handler(req, res, url);
      }

      if (redirects[urlPath]) {
        res.writeHead(302, { Location: redirects[urlPath] + url.search }); // keeps ?name=... for mock-feedback.html
        return res.end();
      }

      serveStatic(res, urlPath);
    } catch (e) {
      console.error("request failed:", req.method, req.url, e);
      if (!res.headersSent) sendJson(res, 500, { error: "server error" });
      else res.end();
    }
  };
}

module.exports = { createApp };
