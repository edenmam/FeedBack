// Instagram parser: the JSON files from Instagram's "Download your information" -> the common format in docs/contracts.md.
// Instagram gives a folder of many small files, so this takes a list of them (parsed or as text), in any order.
// Each file is recognised by the field names Instagram uses in code (impressions_history_videos_watched, searches_keyword, ...),
// and values are read by position, not by label, because labels ("Author", "Time") are translated in other languages.
// Real exports from late 2026 use a newer shape: each file is a bare list of { timestamp, label_values } rows, so the
// file name (videos_watched.json, liked_posts.json, ...) is the only thing that says what the rows are. The browser passes
// { path, text } for each file for that reason; the older keyed shape is still read too.

// Instagram does not record watch time, so minutes are estimated like TikTok
const SEC_PER_VIDEO = 24;

function parseInstagram(files, child = {}, days = 7) {
  // Accept one file or a list; files that arrived as text are turned into objects
  // Each item may be a parsed file, its text, or { path, text } (the path says what a bare list of rows is)
  const list = [], named = [];
  for (const f of Array.isArray(files) ? files : [files]) {
    const named1 = f && typeof f === "object" && typeof f.path === "string" && "text" in f;
    const data = named1 ? f.text : f;
    const file = typeof data === "string" ? JSON.parse(data) : data;
    list.push(file);
    if (named1) named.push({ name: f.path.split("/").pop().toLowerCase(), file });
  }

  let watched = [], searches = [], messages = [], likes = [], comments = [];
  let me = null; // the child's display name, to tell who sent each message
  const threads = [];

  for (const file of list) {
    if (!file || typeof file !== "object") continue;
    // Videos (reels) and posts the child saw
    for (const key of ["impressions_history_videos_watched", "impressions_history_posts_seen"]) {
      for (const row of file[key] || []) {
        const time = rowTime(row);
        if (time) watched.push({ time, link: null, title: null, author: rowText(row) }); // author: the account that posted it
      }
    }
    // Searches: words, accounts and hashtags
    for (const key of ["searches_keyword", "searches_user", "searches_hashtag"]) {
      for (const row of file[key] || []) {
        const time = rowTime(row), text = rowText(row);
        if (time && text) searches.push({ time, text });
      }
    }
    // Likes (liked_posts.json): the account that posted is the row's title
    for (const row of file.likes_media_likes || []) {
      const ts = row.string_list_data?.[0]?.timestamp;
      if (ts) likes.push({ time: toIsraelTime(ts * 1000), author: fixText(row.title) || null });
    }
    // Comments the child wrote: post_comments_1.json is a bare list of rows, reels comments sit under a key.
    // The comment is the first text in the row (then the post's owner, then the time).
    const commentRows = Array.isArray(file) ? file.filter(r => r?.string_map_data) : file.comments_reels_comments || [];
    for (const row of commentRows) {
      const time = rowTime(row), text = rowText(row);
      if (time && text) comments.push({ time, text });
    }
    // The child's own name, from personal_information.json
    if (file.profile_user) me = fixText(rowValues(file.profile_user[0]).find(v => v.label === "Name" || v.label === "שם")?.value ?? me);
    // A chat: message_1.json has participants and messages
    if (Array.isArray(file.messages) && Array.isArray(file.participants)) threads.push(file);
  }

  // The newer shape: bare lists of { timestamp, label_values } rows, told apart by the file name
  for (const { name, file } of named) {
    if (!Array.isArray(file)) continue;
    const rows = file.filter(r => r && Array.isArray(r.label_values));
    if (name === "videos_watched.json" || name === "posts_viewed.json") {
      for (const row of rows) {
        const time = rowTime(row);
        if (time) watched.push({ time, link: null, title: null, author: ownerOf(row) });
      }
    } else if (name === "liked_posts.json") {
      for (const row of rows) {
        const time = rowTime(row);
        if (time) likes.push({ time, author: ownerOf(row) });
      }
    } else if (name === "recent_searches.json" || /^(word_or_phrase|tag|profile)_searches\.json$/.test(name)) {
      for (const row of rows) {
        const time = rowTime(row), text = rowText(row);
        if (time && text) searches.push({ time, text });
      }
    }
  }

  // If the name was not in the files, the child is the one person who is in every chat
  const names = threads.map(t => t.participants.map(p => fixText(p.name)));
  if (!me && names.length > 1) me = names[0].find(n => names.every(ns => ns.includes(n))) || null;

  for (const t of threads) {
    const others = t.participants.map(p => fixText(p.name)).filter(n => n !== me);
    const chat = fixText(t.title) || others.join(", ");
    for (const m of t.messages) {
      const text = fixText(m.content);
      if (!m.timestamp_ms || !text) continue; // skip photos, likes and broken rows
      const from = fixText(m.sender_name);
      messages.push({ time: toIsraelTime(m.timestamp_ms), chat, from, fromChild: from === me, text });
    }
  }

  // Oldest first, like the other parsers
  const byTime = (a, b) => a.time.localeCompare(b.time);
  watched.sort(byTime); searches.sort(byTime); messages.sort(byTime); likes.sort(byTime); comments.sort(byTime);

  // Keep only the last week of the file, so the report is about one week
  if (days) {
    const from = firstDayToKeep([...watched, ...searches, ...messages], days);
    watched = watched.filter(x => x.time >= from);
    searches = searches.filter(x => x.time >= from);
    messages = messages.filter(x => x.time >= from);
    likes = likes.filter(x => x.time >= from);
    comments = comments.filter(x => x.time >= from);
  }

  if (!watched.length && !searches.length && !messages.length) {
    throw new Error("לא נמצאו נתונים בקבצים. האם אלה הקבצים מאינסטגרם, בפורמט JSON?");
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

  const allTimes = [...watched, ...searches, ...messages].map(x => x.time).sort();
  const range = { from: allTimes[0].slice(0, 10), to: allTimes[allTimes.length - 1].slice(0, 10) };

  return {
    platform: "instagram",
    child: { name: child.name || null, age: child.age != null ? Number(child.age) : null, gender: child.gender || null },
    range,
    settings: { screenTimeLimitMin: null }, // the export has no screen-time setting
    stats,
    watched,
    searches,
    messages,
    likes,
    comments,
  };
}

// The values of one row, whatever their labels. Instagram writes rows in two shapes:
// { string_map_data: { "Time": { timestamp }, "Search": { value } } } or { label_values: [{ label, value, timestamp_value }] }
function rowValues(row) {
  if (!row) return [];
  if (Array.isArray(row.string_list_data)) return row.string_list_data.map(v => ({ label: "", ...v, value: v.value ?? row.title }));
  if (row.string_map_data) return Object.entries(row.string_map_data).map(([label, v]) => ({ label, ...v }));
  if (Array.isArray(row.label_values)) return row.label_values.map(v => ({ ...v, timestamp: v.timestamp ?? v.timestamp_value }));
  return [];
}
const rowTime = row => {
  const ts = row?.timestamp ?? rowValues(row).find(v => v.timestamp)?.timestamp;
  return ts ? toIsraelTime(ts * 1000) : null;
};
// Who posted it, in the newer shape: the "Owner" group of a row holds the account's Username (or Name)
const ownerOf = row => {
  const groups = (row.label_values || []).filter(v => Array.isArray(v.dict) && v.dict.some(d => Array.isArray(d.dict)));
  const group = groups.find(v => v.title === "Owner") || groups.find(v => v.dict.some(d => d.dict.some(x => x.label === "Username")));
  const inner = group?.dict.flatMap(d => d.dict || []) || [];
  return fixText((inner.find(v => v.label === "Username") || inner.find(v => v.value))?.value) || null;
};
const rowText = row => fixText(rowValues(row).find(v => typeof v.value === "string" && v.value)?.value ?? row?.title) || null;

// Instagram saves Hebrew and emoji as broken text ("×©××××" instead of "שלום"): the UTF-8 bytes read as Latin-1.
// This turns it back; text that is already fine is returned as is.
function fixText(s) {
  if (typeof s !== "string" || !/[\u0080-ÿ]/.test(s) || /[^\u0000-ÿ]/.test(s)) return s;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(s, c => c.charCodeAt(0)));
  } catch {
    return s; // real Latin-1 text (like "café"), not broken
  }
}

// Unix time in milliseconds -> "2026-12-09T20:47:12" in Israel time
function toIsraelTime(ms) {
  return new Date(ms).toLocaleString("sv-SE", { timeZone: "Asia/Jerusalem" }).replace(" ", "T");
}

// The first date of the last `days` days, ending on the latest date in the files (not today: the export may be a few days old)
function firstDayToKeep(items, days) {
  const latest = items.map(x => x.time).sort().at(-1);
  if (!latest) return "";
  const end = new Date(latest.slice(0, 10) + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() - (days - 1));
  return end.toISOString().slice(0, 10);
}

// Node uses module.exports; in the browser the function is available globally
if (typeof module !== "undefined") module.exports = { parseInstagram };
