// This week (or month) vs. the one before it, from one export file: the file already holds weeks of history, so no
// saved report is needed. Run the tests: node --test parsers
//
// Input: any parser's output for twice the period (parseTikTok(file, child, 14) for a week, 60 for a month;
// readExport(file, child, 14) in the app).
// - periodBefore(wide, days): the period before, cut out of the file as its own contract 1, so the same analysis
//   (analyze.js) can score it: the safety numbers of the period before are real, not sample
// - comparePeriods(wide, days): viewing numbers of this period and the one before, side by side
// - safetyOf(report): the safety part of a report (contract 2), the same way for both periods
// - compareWeeks(wide): the first version, kept for the tests: this week vs. last week with the change of each number

const isNight = h => h >= 23 || h < 6; // same as the parsers
const hourOf = t => Number(t.slice(11, 13));
const dayOf = t => new Date(t.slice(0, 10) + "T00:00:00Z").getUTCDay();

// "2026-12-09", -6 -> "2026-12-03"
function addDays(date, n) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const daysBetween = (from, to) => Math.round((new Date(to + "T00:00:00Z") - new Date(from + "T00:00:00Z")) / 864e5) + 1;

// Where the two periods are in the file, or null when the file does not go back far enough to compare fairly.
// The period ends on the last date in the file (like the parsers); the one before ends the day before it starts.
function periods(wide, days) {
  const to = wide?.range?.to;
  if (!to || !wide.watched) return null;
  const curFrom = addDays(to, -(days - 1));
  const prevTo = addDays(curFrom, -1);
  const first = [...wide.watched, ...(wide.searches || []), ...(wide.messages || [])].map(x => x.time.slice(0, 10)).sort()[0];
  if (!first || first > prevTo) return null;
  // The file's first day is usually cut (the export starts mid-day), so when the file starts inside the period
  // before, skip that day. Less than half of the period before is too little to compare: no arrows at all.
  const prevFrom = first > addDays(curFrom, -days) ? addDays(first, 1) : addDays(curFrom, -days);
  if (daysBetween(prevFrom, prevTo) < Math.ceil(days / 2)) return null;
  return { cur: { from: curFrom, to }, prev: { from: prevFrom, to: prevTo } };
}

// The part of a contract 1 between two dates, with its own stats (the same ones the parsers make)
function slice(wide, from, to) {
  const inside = x => { const d = x.time.slice(0, 10); return d >= from && d <= to; };
  const out = { ...wide, range: { from, to } };
  for (const [key, value] of Object.entries(wide)) {
    if (Array.isArray(value) && value.length && value[0] && typeof value[0].time === "string") out[key] = value.filter(inside);
  }
  // Minutes per video differ by app (TikTok 24 seconds, YouTube 4 minutes), so take the parser's own estimate
  const perVideo = wide.stats?.videos ? wide.stats.minutes / wide.stats.videos : 0;
  const hours = Array.from({ length: 7 }, () => Array(24).fill(0));
  out.watched.forEach(w => hours[dayOf(w.time)][hourOf(w.time)]++);
  const night = out.watched.filter(w => isNight(hourOf(w.time))).length;
  out.stats = {
    videos: out.watched.length,
    minutes: Math.round(out.watched.length * perVideo),
    nightPercent: out.watched.length ? Math.round(night / out.watched.length * 100) : 0,
    minutesPerDay: hours.map(day => Math.round(day.reduce((a, b) => a + b, 0) * perVideo)),
    hours,
  };
  return out;
}

// The period before, as its own contract 1 (null when the file does not go back far enough)
function periodBefore(wide, days = 7) {
  const p = periods(wide, days);
  if (!p) return null;
  const prev = slice(wide, p.prev.from, p.prev.to);
  return prev.watched.length || prev.searches.length ? prev : null;
}

// The numbers we compare, for one period
function viewing(parsed) {
  const { from, to } = parsed.range;
  return {
    from, to, days: daysBetween(from, to),
    videos: parsed.stats.videos,
    minutes: parsed.stats.minutes,
    nightPercent: parsed.stats.nightPercent,
    searches: (parsed.searches || []).length,
    messages: (parsed.messages || []).length,
  };
}

// -> { cur, prev } with the viewing numbers of each period, or null when there is nothing to compare with
function comparePeriods(wide, days = 7) {
  const p = periods(wide, days);
  const prev = periodBefore(wide, days);
  if (!p || !prev) return null;
  return { cur: viewing(slice(wide, p.cur.from, p.cur.to)), prev: viewing(prev) };
}

// The safety part of a report (contract 2): score, share of content by level, urgent alerts, suspicious messages, areas
function safetyOf(report) {
  const sum = { green: 0, yellow: 0, red: 0 };
  (report.topics || []).forEach(t => (sum[t.level] = (sum[t.level] || 0) + t.percent));
  const all = sum.green + sum.yellow + sum.red;
  const alerts = report.alerts || [];
  return {
    safetyScore: report.safetyScore ?? null,
    okPercent: all ? Math.round((sum.green + sum.yellow) / all * 100) : null, // content that is not red
    urgent: alerts.filter(a => a.level === "red").length,
    suspicious: alerts.filter(a => a.type === "message" && a.level === "red").length,
    areas: report.areas || {},
  };
}

// This week vs. last week, each number with its change (the first version of this file)
function compareWeeks(wide) {
  const end = wide.range.to;
  const thisWeek = { from: addDays(end, -6), to: end };
  const lastWeek = { from: addDays(end, -13), to: addDays(end, -7) };
  const now = viewing(slice(wide, thisWeek.from, thisWeek.to));
  const prev = viewing(slice(wide, lastWeek.from, lastWeek.to));
  // No activity at all last week = the file does not go back that far: no comparison, so no misleading arrows
  const hasPrev = prev.videos + prev.searches + prev.messages > 0;
  const changes = {};
  for (const key of ["videos", "minutes", "nightPercent", "searches", "messages"]) {
    changes[key] = { now: now[key], prev: hasPrev ? prev[key] : null, change: hasPrev ? now[key] - prev[key] : null };
  }
  return { thisWeek, lastWeek: hasPrev ? lastWeek : null, ...changes };
}

if (typeof module !== "undefined") module.exports = { compareWeeks, comparePeriods, periodBefore, safetyOf };
