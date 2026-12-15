// Monthly fixture: a FAKE month of TikTok data for the age-9 sample child, plus the monthly sample report.
// The last week is exactly age9/user_data_tiktok.json; the 4 weeks before it are copies of that week,
// moved back 7/14/21/28 days with some videos and searches left out, so each week looks a bit different.
// Run: node sample-data/make-month-sample.js
//   →  sample-data/age9-month/user_data_tiktok.json      (the export, as TikTok would give it)
//   →  sample-data/TikTok_Data_age9_month.zip             (the same, zipped, to upload in the app)
//   →  frontend/src/mocks/report-month.json               (the monthly report the app shows for "sample data")
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { parseTikTok } = require("../parsers/tiktok.js");

const week = require("./age9/user_data_tiktok.json");
const mock = require("../frontend/src/mocks/report.json");
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const find = (o, k) => { if (!o || typeof o !== "object") return; if (k in o) return o[k]; for (const v of Object.values(o)) { const f = find(v, k); if (f !== undefined) return f; } };
const back = (s, days) => { const t = new Date(s.replace(" ", "T") + "Z"); t.setUTCDate(t.getUTCDate() - days); return t.toISOString().slice(0, 19).replace("T", " "); };

// 1. the export: older weeks are lighter, viewing grows towards the latest week
const month = JSON.parse(JSON.stringify(week));
for (const key of ["VideoList", "SearchList"]) {
  const list = find(month, key), base = [...list];
  [[7, 0.8], [14, 0.6], [21, 0.5], [28, 0.4]].forEach(([d, keep]) =>
    base.forEach(v => { if (rnd() < keep) list.push({ ...v, Date: back(v.Date, d) }); }));
  list.sort((a, b) => b.Date.localeCompare(a.Date)); // TikTok lists newest first
}
const dir = path.join(__dirname, "age9-month");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "user_data_tiktok.json"), JSON.stringify(month, null, 2));
const zip = path.join(__dirname, "TikTok_Data_age9_month.zip");
fs.rmSync(zip, { force: true });
execFileSync("zip", ["-qj", zip, path.join(dir, "user_data_tiktok.json")]);

// 2. the monthly sample report: the numbers come from the month file (same steps as frontend/src/api/reportApi.js);
// summary, score, topics, alerts and areas stay the weekly sample's until the AI server exists
const p = parseTikTok(month, mock.child, 30);
const perVideo = p.stats.minutes / p.stats.videos;
const count = {};
p.watched.forEach(w => { const d = w.time.slice(0, 10); count[d] = (count[d] || 0) + 1; });
const daily = [];
for (let d = new Date(p.range.from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= p.range.to; d.setUTCDate(d.getUTCDate() + 1)) {
  const key = d.toISOString().slice(0, 10);
  daily.push({ date: key, minutes: Math.round((count[key] || 0) * perVideo) });
}
const levels = Object.fromEntries(mock.searches.map(s => [s.text, s.level])); // keep the sample's risk colours
const bySearch = new Map();
p.searches.forEach(({ text }) => bySearch.set(text, (bySearch.get(text) || 0) + 1));
const searches = [...bySearch].map(([text, n]) => ({ text, count: n, level: levels[text] ?? "green" }))
  .sort((a, b) => b.count - a.count).slice(0, 14);

const report = {
  ...mock,
  period: "month",
  range: p.range,
  settings: p.settings,
  stats: { ...p.stats, messages: p.messages.length, daily },
  searches,
};
fs.writeFileSync(path.join(__dirname, "../frontend/src/mocks/report-month.json"), JSON.stringify(report, null, 2) + "\n");
console.log(`month: ${p.range.from} – ${p.range.to}, ${p.stats.videos} videos, ${p.searches.length} searches`);
