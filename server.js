// Tiny static server: node server.js, then open http://localhost:5180
const http = require("http");
const fs = require("fs");
const path = require("path");
try { process.loadEnvFile(path.join(__dirname, ".env")); } catch { /* no .env: Supabase routes answer 503 */ }
const supabase = require("./backend/supabase");

const PORT = process.env.PORT || 5180;
const ROOT = __dirname;
const TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".mp4": "video/mp4", ".png": "image/png"};

http.createServer(async (req, res) => {
  // stored children and reports from Supabase, for the logged-in parent (backend/supabase.js)
  if (req.url.startsWith("/api/") && await supabase.handle(req, res, new URL(req.url, "http://localhost"))) return;
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(ROOT, urlPath === "/" ? "index.html" : urlPath);
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, {"Content-Type": TYPES[path.extname(file)] || "application/octet-stream"});
    res.end(data);
  });
}).listen(PORT, () => console.log(`FeedBack running at http://localhost:${PORT}`));
