// Trends across weeks, from a short summary of each weekly report kept on the device. No AI: the AI never needs
// the earlier weeks, so they cost no tokens. Run the tests: node --test parsers

// The few things kept from each weekly report (contract 2 + patterns). Not the whole report: less storage, less private data.
function weekSummary(report) {
  return {
    to: report.range.to,
    minutes: Math.round(report.stats?.minutes || 0),
    score: report.safetyScore ?? null,
    nightPercent: report.stats?.nightPercent ?? null,
    alerts: (report.alerts || []).map(a => ({ type: a.type, level: a.level, topic: a.topic || null, from: a.from || null })),
    authors: (report.patterns?.authors || []).slice(0, 3).map(a => a.name),
    contacts: (report.patterns?.contacts || []).map(c => c.name),
  };
}

const TOPIC_NAMES = { diet: "דיאטה", challenge: "אתגרים מסוכנים", scam: "מטבעות בחינם", scary: "תוכן מפחיד", drugs: "וייפ וסמים", alcohol: "אלכוהול", selfharm: "פגיעה עצמית", sexual: "תוכן מיני" };
const RANK = { red: 0, yellow: 1, green: 2 };
const known = (weeks, key) => weeks.filter(w => w[key] !== null && w[key] !== undefined);
// true if each value is lower (or higher) than the one before it
const falling = v => v.every((x, i) => i === 0 || x < v[i - 1]);
const rising = v => v.every((x, i) => i === 0 || x > v[i - 1]);

// Saved weeks, oldest first -> what changed, most important first: [{ level, text }]. Needs 2 weeks or more.
function trendsOf(history = []) {
  const weeks = [...history].sort((a, b) => a.to.localeCompare(b.to));
  if (weeks.length < 2) return [];
  const now = weeks[weeks.length - 1];
  const before = weeks.slice(0, -1);
  const out = [];

  // 1. safety score over the last 3 weeks
  const scores = known(weeks, "score").slice(-3).map(w => w.score);
  if (scores.length === 3 && falling(scores)) out.push({ level: "yellow", text: `ציון הבטיחות יורד שלושה שבועות ברצף: ${scores.join(", ")}.` });
  if (scores.length === 3 && rising(scores)) out.push({ level: "green", text: `ציון הבטיחות עולה שלושה שבועות ברצף: ${scores.join(", ")}.` });

  // 2. night viewing over the last 3 weeks
  const nights = known(weeks, "nightPercent").slice(-3).map(w => w.nightPercent);
  if (nights.length === 3 && rising(nights) && nights[2] >= 10) out.push({ level: "yellow", text: `הצפייה בלילה עולה שלושה שבועות ברצף: ${nights.map(n => n + "%").join(", ")}.` });

  // 3. watching time against the average of the earlier weeks
  const avg = before.reduce((n, w) => n + w.minutes, 0) / before.length;
  if (avg && now.minutes > avg * 1.3) out.push({ level: "yellow", text: `זמן הצפייה עלה ב-${Math.round((now.minutes / avg - 1) * 100)}% לעומת השבועות הקודמים.` });
  if (avg && now.minutes < avg * 0.7) out.push({ level: "green", text: `זמן הצפייה ירד ב-${Math.round((1 - now.minutes / avg) * 100)}% לעומת השבועות הקודמים.` });

  // 4. the same person behind a message alert, again
  for (const from of new Set((now.alerts || []).filter(a => a.type === "message" && a.from).map(a => a.from))) {
    const times = weeks.filter(w => (w.alerts || []).some(a => a.type === "message" && a.from === from)).length;
    if (times >= 2) out.push({ level: "red", text: `${from} מופיע שוב בהתראות, כבר ${times} שבועות.` });
  }

  // 5. the same risky search topic, week after week (counted back from this week)
  for (const topic of new Set((now.alerts || []).filter(a => a.type === "search" && a.topic).map(a => a.topic))) {
    let streak = 0;
    for (let i = weeks.length - 1; i >= 0 && (weeks[i].alerts || []).some(a => a.type === "search" && a.topic === topic); i--) streak++;
    if (streak >= 3) out.push({ level: "red", text: `חיפושים על ${TOPIC_NAMES[topic] || topic} כבר ${streak} שבועות ברצף. זה כבר דפוס, לא מקרה.` });
  }

  // 6. a new favourite channel or account
  const seenAuthors = new Set(before.flatMap(w => w.authors || []));
  if (now.authors?.[0] && seenAuthors.size && !seenAuthors.has(now.authors[0])) {
    out.push({ level: "green", text: `ערוץ או חשבון חדש הפך לנצפה ביותר: ${now.authors[0]}.` });
  }

  // 7. people who wrote for the first time
  const seenContacts = new Set(before.flatMap(w => w.contacts || []));
  const fresh = (now.contacts || []).filter(c => !seenContacts.has(c));
  if (seenContacts.size && fresh.length) out.push({ level: "yellow", text: `אנשים שכתבו בפעם הראשונה: ${fresh.join(", ")}.` });

  return out.sort((a, b) => RANK[a.level] - RANK[b.level]).slice(0, 5);
}

if (typeof module !== "undefined") module.exports = { weekSummary, trendsOf };
