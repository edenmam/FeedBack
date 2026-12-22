// The request handler: API routes, then the built app, then redirects, then the files in public/. One error boundary for all of them.
const fs = require("fs");
const path = require("path");
const config = require("./config"); // first: it loads .env
const { routes, redirects } = require("./routes");
const { createStatic } = require("./utils/static");
const { sendJson } = require("./utils/http");

function createApp() {
  // Only public/ and the built app are served over HTTP. Everything else in the repo (.env, server code, sample data) is never sent.
  const serveStatic = createStatic({ dir: config.paths.public });
  // The built app (npm run build) is served at "/". Without a build, "/" goes to the old report, as before.
  const appFiles = listFiles(config.paths.app);
  const serveApp = createStatic({ dir: config.paths.app });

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

      if (appFiles.has(urlPath === "/" ? "/index.html" : urlPath)) return serveApp(res, urlPath);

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

// The files of the built app as addresses ("/index.html", "/assets/index-abc.js"); empty when there is no build
function listFiles(dir) {
  if (!fs.existsSync(path.join(dir, "index.html"))) return new Set();
  return new Set(
    fs.readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => "/" + path.relative(dir, path.join(f.parentPath, f.name)).split(path.sep).join("/")),
  );
}

module.exports = { createApp };
