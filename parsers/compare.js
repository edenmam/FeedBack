// This week vs. last week, from one export file: the file already holds weeks of history, so no saved report is needed.
// Input: any parser's output for the last 14 days (parseTikTok(file, child, 14), or readExport(file, child, 14) in the app).
// Output: for each number, this week, last week and the change, so the report can show up and down arrows.

function compareWeeks(parsed) {
  // The week ends on the last date in the file; last week is the 7 days before it
  const end = parsed.range.to;
  const thisFrom = addDays(end, -6), prevFrom = addDays(end, -13);
  const inWeek = (x, from, to) => x.time.slice(0, 10) >= from && x.time.slice(0, 10) <= to;

  // Minutes per video differ by app (TikTok 24 seconds, YouTube 4 minutes), so take the parser's own estimate
  const minPerVideo = parsed.stats.videos ? parsed.stats.minutes / parsed.stats.videos : 0;
  const isNight = t => { const h = Number(t.slice(11, 13)); return h >= 23 || h < 6; };

  const week = (from, to) => {
    const watched = parsed.watched.filter(x => inWeek(x, from, to));
    const night = watched.filter(w => isNight(w.time)).length;
    return {
      videos: watched.length,
      minutes: Math.round(watched.length * minPerVideo),
      nightPercent: watched.length ? Math.round(night / watched.length * 100) : 0,
      searches: parsed.searches.filter(x => inWeek(x, from, to)).length,
      messages: parsed.messages.filter(x => inWeek(x, from, to)).length,
    };
  };
  const now = week(thisFrom, end), prev = week(prevFrom, addDays(thisFrom, -1));

  // No activity at all last week = the file does not go back that far: no comparison, so no misleading arrows
  const hasPrev = prev.videos + prev.searches + prev.messages > 0;
  const changes = {};
  for (const key of Object.keys(now)) {
    changes[key] = { now: now[key], prev: hasPrev ? prev[key] : null, change: hasPrev ? now[key] - prev[key] : null };
  }
  return { thisWeek: { from: thisFrom, to: end }, lastWeek: hasPrev ? { from: prevFrom, to: addDays(thisFrom, -1) } : null, ...changes };
}

// "2026-12-09", -6 -> "2026-12-03"
function addDays(date, n) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

if (typeof module !== "undefined") module.exports = { compareWeeks };
