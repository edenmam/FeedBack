// One report across apps: joins the parsers' outputs (TikTok, YouTube, Instagram) into one result in the common format.
// Every video, search and message keeps a `platform` field, so the report can show where it came from.
// Adds two fields to contract 1: `platforms` (the apps in the report) and `stats.byPlatform` (videos and minutes per app).

function combineReports(reports, days = 7) {
  const list = (reports || []).filter(Boolean);
  if (!list.length) throw new Error("לא נמצאו נתונים. צריך להעלות לפחות קובץ אחד.");

  // Each app estimates minutes differently (TikTok 24 seconds a video, YouTube 4 minutes), so keep each app's own rate
  const rate = {};
  for (const r of list) rate[r.platform] = r.stats.videos ? r.stats.minutes / r.stats.videos : 0;

  const tag = (r, key) => (r[key] || []).map(x => ({ ...x, platform: r.platform }));
  const byTime = (a, b) => a.time.localeCompare(b.time);
  let watched = list.flatMap(r => tag(r, "watched")).sort(byTime);
  let searches = list.flatMap(r => tag(r, "searches")).sort(byTime);
  let messages = list.flatMap(r => tag(r, "messages")).sort(byTime);
  let likes = list.flatMap(r => tag(r, "likes")).sort(byTime); // YouTube has no likes or comments
  let comments = list.flatMap(r => tag(r, "comments")).sort(byTime);

  // The files may have been downloaded on different days: keep one week, ending on the latest date of them all
  if (days) {
    const latest = [...watched, ...searches, ...messages].map(x => x.time).sort().at(-1);
    const end = new Date(latest.slice(0, 10) + "T00:00:00Z");
    end.setUTCDate(end.getUTCDate() - (days - 1));
    const from = end.toISOString().slice(0, 10);
    watched = watched.filter(x => x.time >= from);
    searches = searches.filter(x => x.time >= from);
    messages = messages.filter(x => x.time >= from);
    likes = likes.filter(x => x.time >= from);
    comments = comments.filter(x => x.time >= from);
  }

  // Same numbers as each parser computes, but over all apps together
  const isNight = h => h >= 23 || h < 6;
  const hourOf = t => Number(t.slice(11, 13));
  const dayOf = t => new Date(t.slice(0, 10) + "T00:00:00Z").getUTCDay();
  const hours = Array.from({ length: 7 }, () => Array(24).fill(0));
  const minutesPerDay = Array(7).fill(0);
  const byPlatform = {};
  for (const w of watched) {
    hours[dayOf(w.time)][hourOf(w.time)]++;
    minutesPerDay[dayOf(w.time)] += rate[w.platform];
    const p = (byPlatform[w.platform] ??= { videos: 0, minutes: 0 });
    p.videos++;
    p.minutes += rate[w.platform];
  }
  for (const p of Object.values(byPlatform)) p.minutes = Math.round(p.minutes);
  const night = watched.filter(w => isNight(hourOf(w.time))).length;

  const allTimes = [...watched, ...searches, ...messages].map(x => x.time).sort();
  const child = list.find(r => r.child?.name)?.child || list[0].child;

  return {
    platform: "combined",
    platforms: list.map(r => r.platform),
    child,
    range: { from: allTimes[0].slice(0, 10), to: allTimes.at(-1).slice(0, 10) },
    settings: { screenTimeLimitMin: list.find(r => r.settings?.screenTimeLimitMin)?.settings.screenTimeLimitMin ?? null },
    stats: {
      videos: watched.length,
      minutes: Math.round(minutesPerDay.reduce((a, b) => a + b, 0)),
      nightPercent: watched.length ? Math.round(night / watched.length * 100) : 0,
      minutesPerDay: minutesPerDay.map(Math.round),
      hours,
      byPlatform,
    },
    watched,
    searches,
    messages,
    likes,
    comments,
  };
}

if (typeof module !== "undefined") module.exports = { combineReports };
