// Serves files from one folder only. Nothing outside it, and no dot files (.env, .git), is ever sent.
// `allow`: optional set of paths (relative to `dir`, with "/") that may be served; anything else gets 404.
const fs = require("fs");
const path = require("path");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

function notFound(res) {
  res.writeHead(404);
  res.end("not found");
}

// `urlPath` is already decoded ("/legacy/index.html"). A path ending in "/" means its index.html.
function createStatic({ dir, allow = null, index = "index.html" }) {
  const root = path.resolve(dir);
  return function serveStatic(res, urlPath) {
    if (urlPath.includes("\0")) return notFound(res);
    let rel = urlPath.replace(/^\/+/, "");
    if (rel === "" || rel.endsWith("/")) rel += index;
    if (allow && !allow.has(rel)) return notFound(res);

    const file = path.resolve(root, rel);
    const inside = path.relative(root, file);
    if (!inside || inside.startsWith("..") || path.isAbsolute(inside)) return notFound(res);
    if (inside.split(path.sep).some((part) => part.startsWith("."))) return notFound(res);

    fs.readFile(file, (err, data) => {
      if (err) return notFound(res); // missing, or a folder
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream" });
      res.end(data);
    });
  };
}

module.exports = { createStatic };
