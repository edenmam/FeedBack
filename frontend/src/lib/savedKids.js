// The parent's children and their reports, kept in this browser (localStorage) so a refresh keeps them.
// Only the finished reports are kept, never the export file itself.
const KEY = 'feedback.kids.v1'

export function loadKids() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null')
    return Array.isArray(saved?.kids) ? saved : { kids: [], activeId: null }
  } catch {
    return { kids: [], activeId: null }
  }
}

// One point per uploaded week (end date + minutes), for the chart across weeks (#21).
// A week with the same end date replaces the old point; only the last 12 weeks are kept.
export function addWeek(history = [], week) {
  const to = week?.range?.to
  if (!to) return history
  return [...history.filter((h) => h.to !== to), { to, minutes: Math.round(week.stats?.minutes || 0) }]
    .sort((a, b) => a.to.localeCompare(b.to)).slice(-12)
}

// The sample child gets three earlier made-up weeks, so the chart shows in a demo
export function sampleHistory(week) {
  const end = new Date(week.range.to + 'T12:00:00Z')
  const back = (n) => new Date(end - n * 7 * 864e5).toISOString().slice(0, 10)
  return addWeek([{ to: back(3), minutes: 480 }, { to: back(2), minutes: 560 }, { to: back(1), minutes: 620 }], week)
}

export function saveKids(kids, activeId) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ kids, activeId }))
  } catch {
    // storage full or blocked (private mode): the app still works, it just won't remember after a refresh
  }
}
