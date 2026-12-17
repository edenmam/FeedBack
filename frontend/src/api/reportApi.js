// Data layer. The report shape is the team contract in docs/contracts.md (contract 2).
// A real export is read in the browser with the team's parsers (contract 1), and parsers/analyze.js builds the rest
// (score, topics, alerts, risk areas, search levels) with word lists and rules, without AI.
// When the AI server is ready (#7), it gets only analysis.forAI: the few flagged items, or nothing at all.
import mockReport from '../mocks/report.json'
import mockMonth from '../mocks/report-month.json' // monthly fixture, made by sample-data/make-month-sample.js
import sampleWeek from '../../../docs/parsed-example.json' // the sample week, parsed (שירה, 9)
import { readExport } from '../lib/readExport'
import { analyzeWeek } from '../lib/parsers'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const copy = (o) => JSON.parse(JSON.stringify(o))
export const PERIOD_DAYS = { week: 7, month: 30 }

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

// A parsed export (contract 1) -> the report (contract 2), by the local analysis
function fromParsed(parsed, child, period) {
  const { forAI, ...analysis } = analyzeWeek(parsed) // eslint-disable-line no-unused-vars -- forAI is for the AI server (#7)
  return {
    ...analysis, // summary, safetyScore, topics, searches, alerts, areas, patterns
    period,
    platform: parsed.platform,
    child: { ...mockReport.child, ...child },
    range: parsed.range,
    settings: parsed.settings,
    stats: { ...parsed.stats, messages: parsed.messages.length, daily: dailyMinutes(parsed) },
  }
}

// The sample report, straight away (no file to read). The week runs the same analysis as an upload, on the sample
// week (docs/parsed-example.json), so the demo shows everything a real file shows.
// shortcut: the month is still the fixed fixture; build it from sample-data/age9-month if the demo needs month patterns
export function sampleReport({ child, platform, period = 'week' }) {
  if (period === 'month') {
    const base = copy(mockMonth)
    return { ...base, period, platform: platform || base.platform, child: { ...base.child, ...child } }
  }
  const parsed = copy(sampleWeek)
  parsed.child = { ...parsed.child, ...child }
  return fromParsed(parsed, child, period)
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
  return { ...fromParsed(parsed, child, period), fromFile: true } // the report says it was built from the parent's file
}
