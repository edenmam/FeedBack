// YouTube parser: Google Takeout watch-history.json + search-history.json -> the common format in docs/contracts.md.
// Works for any account language: it relies on links and fields, not on words like "Watched".

// YouTube Takeout has no watch duration, so minutes are estimated.
// shortcut: 4 minutes per video is a guess, replace if we get real durations
const MIN_PER_VIDEO = 4;
// The "Watched" / "Searched for" words depend on the account language; add new languages here when we see them
const WATCHED_PREFIX = /^(Watched |צפית ב-?|צפית ב )/;
const SEARCHED_PREFIX = /^(Searched for |חיפשת את |חיפשת )/;

function parseYouTube(watchData, searchData = [], child = {}, days = 7) {
  if (typeof watchData === "string") watchData = JSON.parse(watchData);
  if (typeof searchData === "string") searchData = JSON.parse(searchData);

  let watched = watchData
    .filter(v => !v.details) // only ads have "details", in every language
    .map(v => ({
      time: toIsraelTime(v.time),
      link: v.titleUrl || null,
      title: v.titleUrl ? v.title.replace(WATCHED_PREFIX, "") : null, // removed videos have no link and no real title
      author: v.subtitles?.[0]?.name || null, // the channel
    }))
    .reverse(); // Takeout lists newest first

  let searches = searchData
    .map(s => ({
      time: toIsraelTime(s.time),
      // the link is the same in every language; the title is only a fallback
      text: searchFromUrl(s.titleUrl) || s.title.replace(SEARCHED_PREFIX, ""),
    }))
    .reverse();

  // Keep only the last week of the file, so the report is about one week
  if (days) {
    const from = firstDayToKeep([...watched, ...searches], days);
    watched = watched.filter(x => x.time >= from);
    searches = searches.filter(x => x.time >= from);
  }

  if (!watched.length && !searches.length) {
    throw new Error("לא נמצאו נתונים בקובץ. האם זה הקובץ watch-history.json מיוטיוב?");
  }

  // Night = 23:00 to 06:00. Day of week: 0 = Sunday ... 6 = Saturday
  const isNight = h => h >= 23 || h < 6;
  const hourOf = t => Number(t.slice(11, 13));
  const dayOf = t => new Date(t.slice(0, 10) + "T00:00:00Z").getUTCDay();

  // A 7 x 24 table: how many videos in each hour of each day (for the clock chart)
  const hours = Array.from({ length: 7 }, () => Array(24).fill(0));
  watched.forEach(w => hours[dayOf(w.time)][hourOf(w.time)]++);
  const nightCount = watched.filter(w => isNight(hourOf(w.time))).length;

  const stats = {
    videos: watched.length,
    minutes: watched.length * MIN_PER_VIDEO,
    nightPercent: watched.length ? Math.round(nightCount / watched.length * 100) : 0,
    minutesPerDay: hours.map(day => day.reduce((a, b) => a + b, 0) * MIN_PER_VIDEO),
    hours,
  };

  const allTimes = [...watched, ...searches].map(x => x.time).sort();
  const range = { from: allTimes[0].slice(0, 10), to: allTimes[allTimes.length - 1].slice(0, 10) };

  return {
    platform: "youtube",
    child: { name: child.name || null, age: child.age != null ? Number(child.age) : null, gender: child.gender || null },
    range,
    settings: { screenTimeLimitMin: null }, // Takeout has no screen-time setting
    stats,
    watched,
    searches,
    messages: [], // YouTube has no private messages
  };
}

// "2026-12-09T18:47:12.345Z" -> "2026-12-09T20:47:12" in Israel time
function toIsraelTime(t) {
  return new Date(t).toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).replace(" ", "T");
}

// "https://www.youtube.com/results?search_query=funny+dogs" -> "funny dogs"; a missing or broken link -> null
function searchFromUrl(url) {
  try {
    return new URL(url).searchParams.get("search_query");
  } catch {
    return null;
  }
}

// The first date of the last `days` days, ending on the latest date in the file (not today: the file may be a few days old)
// e.g. latest "2026-12-09T22:45:09", days 7 -> "2026-12-03"
function firstDayToKeep(items, days) {
  const latest = items.map(x => x.time).sort().at(-1);
  if (!latest) return "";
  const end = new Date(latest.slice(0, 10) + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() - (days - 1));
  return end.toISOString().slice(0, 10);
}

// Node uses module.exports; in the browser the function is available globally
if (typeof module !== "undefined") module.exports = { parseYouTube };
