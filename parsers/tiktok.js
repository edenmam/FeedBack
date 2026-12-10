function parseTikTok(data, child = {}) {
  // New: if the file arrived as text, turn it into an object
  if (typeof data === "string") data = JSON.parse(data);

  // New: some TikTok exports call this section "Your Activity"
  const act = data.Activity || data["Your Activity"] || {};
  const videoList = act["Video Browsing History"]?.VideoList || [];
  const searchList = act["Search History"]?.SearchList || [];

  // New: check that the date is valid; return null if it is not
  const toTime = s => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? s.replace(" ", "T") : null;

  // TikTok lists newest first, so reverse to go from oldest to newest
  const watched = [...videoList].reverse()
    .map(v => ({ time: toTime(v.Date), link: v.Link, title: null }))
    .filter(v => v.time); // New: skip broken rows

  const searches = [...searchList].reverse()
    .map(s => ({ time: toTime(s.Date), text: s.SearchTerm }))
    .filter(s => s.time && s.text);

  // Messages are grouped by chat; "me" is the child's username, to tell who sent each message
  const chats = data["Direct Messages"]?.["Chat History"]?.ChatHistory || {};
  const me = data.Profile?.["Profile Information"]?.ProfileMap?.userName;
  const messages = [];
  for (const [chatName, list] of Object.entries(chats)) {
    for (const m of [...list].reverse()) {
      if (!toTime(m.Date)) continue; // New: skip messages with a broken date
      messages.push({
        time: toTime(m.Date),
        chat: chatName.replace("Chat History with ", "").replace(":", ""),
        from: m.From,
        fromChild: m.From === me,
        text: m.Content,
      });
    }
  }
  // Put messages from all chats in time order
  messages.sort((a, b) => a.time.localeCompare(b.time));

  // New: if nothing was found, this is not a valid TikTok file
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

  // TikTok does not record watch time, so minutes are estimated at 24 seconds per video
  const stats = {
    videos: watched.length,
    minutes: Math.round(watched.length * 24 / 60),
    nightPercent: watched.length ? Math.round(nightCount / watched.length * 100) : 0, // New: avoid dividing by zero
    minutesPerDay: hours.map(day => Math.round(day.reduce((a, b) => a + b, 0) * 24 / 60)),
    hours,
  };

  // New: date range, from the earliest time to the latest
  const allTimes = [...watched, ...searches, ...messages].map(x => x.time).sort();
  const range = { from: allTimes[0].slice(0, 10), to: allTimes[allTimes.length - 1].slice(0, 10) };

  // New: screen-time limit, e.g. "60 minutes" becomes 60
  const limit = parseInt(data["App Settings"]?.Settings?.SettingsMap?.["Screen Time"], 10);
  const settings = { screenTimeLimitMin: limit > 0 ? limit : null };

  return {
    platform: "tiktok",
    child: { name: child.name || null, age: child.age != null ? Number(child.age) : null, gender: child.gender || null },
    range, settings, stats, watched, searches, messages,
  };
}

// Node uses module.exports; in the browser the function is available globally
if (typeof module !== "undefined") module.exports = { parseTikTok };