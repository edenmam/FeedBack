// The parent's children and their reports, kept in this browser (localStorage) so a refresh keeps them.
// Only the finished reports are kept, never the export file itself.
import { weekSummary } from './parsers'

const KEY = 'feedback.kids.v1'

export function loadKids() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null')
    return Array.isArray(saved?.kids) ? saved : { kids: [], activeId: null }
  } catch {
    return { kids: [], activeId: null }
  }
}

// One short summary per uploaded week (parsers/trends.js), for the chart across weeks (#21) and the trends.
// A week with the same end date replaces the old one; only the last 12 weeks are kept.
// shortcut: kept in this browser only; when the team's database exists, save these summaries there instead
export function addWeek(history = [], week) {
  const to = week?.range?.to
  if (!to) return history
  return [...history.filter((h) => h.to !== to), weekSummary(week)]
    .sort((a, b) => a.to.localeCompare(b.to)).slice(-12)
}

// The sample child gets three earlier made-up weeks, so the chart shows in a demo
export function sampleHistory(week) {
  const end = new Date(week.range.to + 'T12:00:00Z')
  const back = (n) => new Date(end - n * 7 * 864e5).toISOString().slice(0, 10)
  // made-up earlier weeks that show a few trends: the score falling, night viewing rising, the same stranger again, diet again
  const diet = { type: 'search', level: 'yellow', topic: 'diet', from: null }
  const stranger = { type: 'message', level: 'red', topic: 'stranger', from: 'model.agency_il' }
  return addWeek([
    { to: back(3), minutes: 480, score: 71, nightPercent: 4, alerts: [], authors: [], contacts: ['maya.bff', 'mom_rachel'] },
    { to: back(2), minutes: 560, score: 58, nightPercent: 6, alerts: [diet], authors: [], contacts: ['maya.bff', 'mom_rachel', 'noga_x'] },
    { to: back(1), minutes: 620, score: 47, nightPercent: 8, alerts: [diet, stranger], authors: [], contacts: ['maya.bff', 'model.agency_il', 'noga_x'] },
  ], week)
}

export function saveKids(kids, activeId) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ kids, activeId }))
  } catch {
    // storage full or blocked (private mode): the app still works, it just won't remember after a refresh
  }
}
