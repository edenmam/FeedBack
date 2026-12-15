// Data layer. The report shape is the team contract in docs/contracts.md (contract 2).
// Today: a real export is read in the browser with the team's parsers (contract 1), and the parts only the AI
// can make (score, topics, alerts, risk areas, search levels) still come from the sample report.
// When the AI server is ready (#7), analyzeExport sends contract 1 to it and returns its contract 2 answer.
import mockReport from '../mocks/report.json'
import mockMonth from '../mocks/report-month.json' // monthly fixture, made by sample-data/make-month-sample.js
import { readExport } from '../lib/readExport'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const copy = (o) => JSON.parse(JSON.stringify(o))
export const PERIOD_DAYS = { week: 7, month: 30 }

// Searches from the file, grouped by text with a count. No risk level until the AI rates them.
function groupSearches(searches = []) {
  const byText = new Map()
  searches.forEach(({ text }) => byText.set(text, (byText.get(text) || 0) + 1))
  return [...byText].map(([text, count]) => ({ text, count, level: null })).sort((a, b) => b.count - a.count).slice(0, 14)
}

// Minutes on each date of the report, oldest first: [{ date: '2026-12-03', minutes }]. Days with nothing count as 0.
function dailyMinutes(parsed) {
  const perVideo = parsed.stats.videos ? parsed.stats.minutes / parsed.stats.videos : 0
  const count = {}
  parsed.watched.forEach((w) => { const d = w.time.slice(0, 10); count[d] = (count[d] || 0) + 1 })
  const out = []
  for (let d = new Date(parsed.range.from + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= parsed.range.to; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10)
    out.push({ date: key, minutes: Math.round((count[key] || 0) * perVideo) })
  }
  return out
}

// The sample report, straight away (no file to read)
export function sampleReport({ child, platform, period = 'week' }) {
  const base = copy(period === 'month' ? mockMonth : mockReport)
  return { ...base, period, platform: platform || base.platform, child: { ...base.child, ...child } }
}

// Build one report. `file` null = the sample report (week: mocks/report.json, month: mocks/report-month.json).
// `child` comes from the upload form: { name, gender: 'f' | 'm', age }; `period` is 'week' or 'month'.
export async function analyzeExport({ file, child, platform, period = 'week', fast = false }) {
  if (!file) {
    await wait(fast ? 200 : 3600)
    return sampleReport({ child, platform, period })
  }

  // keep the loading steps readable the first time; switching week/month later is quick
  const [parsed] = await Promise.all([readExport(file, child, PERIOD_DAYS[period]), wait(fast ? 250 : 2400)])
  return {
    ...copy(mockReport), // summary, safetyScore, topics, alerts, areas: sample until the AI server exists
    period,
    platform: parsed.platform,
    child: { ...mockReport.child, ...child },
    range: parsed.range,
    settings: parsed.settings,
    stats: { ...parsed.stats, messages: parsed.messages.length, daily: dailyMinutes(parsed) },
    searches: groupSearches(parsed.searches),
    fromFile: true, // the report shows which parts are real and which are still sample
  }
}
