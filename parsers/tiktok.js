// TikTok parser: TikTok's "Download your data" JSON -> the common format in docs/contracts.md.
// Works for any app language: it looks for the field names TikTok uses in code (VideoList, Date, ...),
// not for section titles, which may be translated.

// TikTok does not record watch time, so minutes are estimated
const SEC_PER_VIDEO = 24;
// The chat title depends on the account language; add new languages here when we see them
const CHAT_PREFIX = /^(Chat History with |היסטוריית צ'אט עם |צ'אט עם )/i;

function parseTikTok(data, child = {}, days = 7) {
  // If the file arrived as text, turn it into an object
  if (typeof data === "string") data = JSON.parse(data);

  // Section titles ("Activity", "Your Activity", ...) can change, so search by field name at any depth.
  // Search the activity section first, so we get the watch history and not the child's own posted videos.
  const act = data.Activity || data["Your Activity"] || data;
  const videoList = findKey(act, "VideoList") || [];
  const searchList = findKey(act, "SearchList") || [];
  const chats = findKey(data, "ChatHistory") || {};
  const me = findKey(data, "ProfileMap")?.userName;
  const limit = parseInt(findKey(data, "SettingsMap")?.["Screen Time"], 10); // "60 minutes" or "60 דקות" -> 60

  // TikTok lists newest first, so reverse to go from oldest to newest
  let watched = [...videoList].reverse()
    .map(v => ({ time: toTime(v.Date || v.date), link: v.Link || v.link || null, title: null }))
    .filter(v => v.time); // skip broken rows

  let searches = [...searchList].reverse()
    .map(s => ({ time: toTime(s.Date || s.date), text: s.SearchTerm || s.searchTerm }))
    .filter(s => s.time && s.text);

  // Likes: only a time and a link, no creator. Comments: what the child wrote, with its time.
  let likes = (findKey(act, "ItemFavoriteList") || [])
    .map(l => ({ time: toTime(l.Date || l.date), author: null })).filter(l => l.time)
    .sort((a, b) => a.time.localeCompare(b.time));
  let comments = (findKey(data, "CommentsList") || [])
    .map(c => ({ time: toTime(c.Date || c.date), text: c.Comment || c.comment }))
    .filter(c => c.time && c.text).sort((a, b) => a.time.localeCompare(b.time));

  // Messages are grouped by chat; "me" is the child's username, to tell who sent each message
  let messages = [];
  for (const [chatName, list] of Object.entries(chats)) {
    for (const m of [...(list || [])].reverse()) {
      const time = toTime(m.Date || m.date);
      const from = m.From || m.from;
      if (!time) continue; // skip messages with a broken date
      messages.push({
        time,
        chat: chatName.replace(CHAT_PREFIX, "").replace(/:$/, ""),
        from,
        fromChild: from === me,
        text: m.Content || m.content,
      });
    }
  }
  // Put messages from all chats in time order
  messages.sort((a, b) => a.time.localeCompare(b.time));

  // Keep only the last week of the file, so the report is about one week
  if (days) {
    const from = firstDayToKeep([...watched, ...searches, ...messages], days);
    watched = watched.filter(x => x.time >= from);
    searches = searches.filter(x => x.time >= from);
    messages = messages.filter(x => x.time >= from);
    likes = likes.filter(x => x.time >= from);
    comments = comments.filter(x => x.time >= from);
  }

  // If nothing was found, this is not a valid TikTok file
  if (!watched.length && !searches.length && !messages.length) {
    throw new Error("לא נמצאו נתונים בקובץ. האם זה הקובץ מטיקטוק, בפורמט JSON?");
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
    minutes: Math.round(watched.length * SEC_PER_VIDEO / 60),
    nightPercent: watched.length ? Math.round(nightCount / watched.length * 100) : 0,
    minutesPerDay: hours.map(day => Math.round(day.reduce((a, b) => a + b, 0) * SEC_PER_VIDEO / 60)),
    hours,
  };

  // Date range, from the earliest time to the latest
  const allTimes = [...watched, ...searches, ...messages].map(x => x.time).sort();
  const range = { from: allTimes[0].slice(0, 10), to: allTimes[allTimes.length - 1].slice(0, 10) };

  return {
    platform: "tiktok",
    child: { name: child.name || null, age: child.age != null ? Number(child.age) : null, gender: child.gender || null },
    range,
    settings: { screenTimeLimitMin: limit > 0 ? limit : null },
    stats,
    watched,
    searches,
    messages,
    likes,
    comments,
  };
}

// Finds a field by name anywhere inside the object (first match wins)
function findKey(obj, name) {
  if (!obj || typeof obj !== "object") return undefined;
  if (name in obj) return obj[name];
  for (const value of Object.values(obj)) {
    const found = findKey(value, name);
    if (found !== undefined) return found;
  }
  return undefined;
}

// "2026-12-03 16:12:00" -> "2026-12-03T16:12:00"; a broken date -> null
// shortcut: times are kept as TikTok writes them; check against a real export whether they are UTC and convert like YouTube
function toTime(s) {
  return /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(s) ? s.slice(0, 19).replace(" ", "T") : null;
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
if (typeof module !== "undefined") module.exports = { parseTikTok };
