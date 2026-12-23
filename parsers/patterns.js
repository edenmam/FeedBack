// Patterns in the raw data (contract 1), by counting only: who the child watches and talks to, and how long they watch.
// Run the tests: node --test parsers
const { classifyTitle } = typeof require !== "undefined" ? require("./topics") : globalThis;

const SESSION_GAP_MIN = 10; // a break longer than this ends a viewing session
const minutesBetween = (a, b) => (new Date(b) - new Date(a)) / 6e4;

// Most watched channels (YouTube) or accounts (Instagram). TikTok has no author in its file, so this is empty there.
// An author whose name matches a yellow topic ("fit.teen.diet" -> diet) gets that level, so the report can mark it.
function topAuthors(watched, n = 5) {
  const count = new Map();
  watched.filter(w => w.author).forEach(w => count.set(w.author, (count.get(w.author) || 0) + 1));
  const total = [...count.values()].reduce((a, b) => a + b, 0);
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, c]) => ({
    name, count: c, percent: Math.round(c / total * 100),
    level: classifyTitle(name.replace(/[._-]+/g, " ")).level,
  }));
}

// Who wrote to the child the most (not the child), across all chats
function topContacts(messages, n = 5) {
  const count = new Map();
  messages.filter(m => !m.fromChild).forEach(m => count.set(m.from, (count.get(m.from) || 0) + 1));
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, c]) => ({ name, messages: c }));
}

// The longest run of watching with no break over SESSION_GAP_MIN minutes: when it started, how many videos,
// and their minutes by the app's estimate per video (the same estimate as stats.minutes, so the numbers agree)
function longestSession(watched, minutesOf) {
  let best = null, start = null, prev = null, videos = 0, minutes = 0;
  for (const w of watched) {
    if (!prev || minutesBetween(prev.time, w.time) > SESSION_GAP_MIN) { start = w; videos = 0; minutes = 0; }
    videos++;
    minutes += minutesOf(w);
    if (!best || videos > best.videos) best = { start: start.time, videos, minutes: Math.round(minutes) };
    prev = w;
  }
  return best;
}

// Nights with viewing between 23:00 and 06:00. A view after midnight counts for the evening before.
function lateNights(watched) {
  const nights = new Set();
  for (const w of watched) {
    const h = Number(w.time.slice(11, 13));
    if (h >= 23) nights.add(w.time.slice(0, 10));
    else if (h < 6) nights.add(new Date(new Date(w.time.slice(0, 10) + "T12:00:00Z") - 864e5).toISOString().slice(0, 10));
  }
  return nights.size;
}

function patternsOf(parsed) {
  const watched = [...(parsed.watched || [])].sort((a, b) => a.time.localeCompare(b.time));
  // several apps in one report (combine.js): each app keeps its own minutes per video
  const rate = s => (s?.videos ? s.minutes / s.videos : 0);
  const minutesOf = w => rate(parsed.stats?.byPlatform ? parsed.stats.byPlatform[w.platform] : parsed.stats);
  const hours = Array(24).fill(0);
  watched.forEach(w => hours[Number(w.time.slice(11, 13))]++);
  return {
    authors: topAuthors(watched),
    contacts: topContacts(parsed.messages || []),
    longestSession: longestSession(watched, minutesOf),
    busiestHour: watched.length ? hours.indexOf(Math.max(...hours)) : null,
    lateNights: lateNights(watched),
    // likes: how many and how many at night (TikTok has no creator for them, Instagram has the account)
    likes: { count: (parsed.likes || []).length, night: (parsed.likes || []).filter(l => { const h = Number(l.time.slice(11, 13)); return h >= 23 || h < 6; }).length, authors: topAuthors(parsed.likes || [], 3) },
    comments: (parsed.comments || []).length,
  };
}

if (typeof module !== "undefined") module.exports = { patternsOf };
