// Data layer. The report shape is the team contract in docs/contracts.md (contract 2).
// A real export is read in the browser with the team's parsers (contract 1), and parsers/analyze.js builds the rest
// (score, topics, alerts, risk areas, search levels) with word lists and rules, without AI.
// When the AI server is ready (#7), it gets only analysis.forAI: the few flagged items, or nothing at all.
import mockReport from '../mocks/report.json'
import mockMonth from '../mocks/report-month.json' // monthly fixture, made by sample-data/make-month-sample.js
import sampleWeek from '../../../docs/parsed-example.json' // the sample week, parsed (שירה, 9)
import { readExport } from '../lib/readExport'
import { analyzeWeek, comparePeriods, periodBefore, safetyOf } from '../lib/parsers'
import compareSample from '../mocks/compare.json' // the sample's period before, by the same code (sample-data/make-month-sample.js)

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
    return withSampleCompare({ ...base, period, platform: platform || base.platform, child: { ...base.child, ...child } })
  }
  const parsed = copy(sampleWeek)
  parsed.child = { ...parsed.child, ...child }
  return withSampleCompare(fromParsed(parsed, child, period))
}

// This period next to the one before, from the same file: `wide` is the file read for twice the period.
// The period before goes through the same analysis as this one, so its safety numbers are real.
// null = the file does not go back far enough; the report then says how to get a longer file.
export function compareOf(wide, report, days) {
  const viewing = comparePeriods(wide, days)
  const prev = periodBefore(wide, days)
  if (!viewing || !prev) return null
  return { ...viewing, safety: { cur: safetyOf(report), prev: safetyOf(analyzeWeek(prev)) } }
}

// The sample has no file to read again, so its period before comes ready from mocks/compare.json
function withSampleCompare(report) {
  const s = compareSample[report.period]
  return { ...report, compare: s ? { cur: s.cur, prev: s.prev, safety: { cur: safetyOf(report), prev: s.safetyPrev } } : null }
}

// Build one report. `file` null = the sample report (week: mocks/report.json, month: mocks/report-month.json).
// `child` comes from the upload form: { name, gender: 'f' | 'm', age }; `period` is 'week' or 'month'.
export async function analyzeExport({ file, child, platform, period = 'week', fast = false }) {
  if (!file) {
    await wait(fast ? 200 : 3600)
    return sampleReport({ child, platform, period })
  }

  // keep the loading steps readable the first time; switching week/month later is quick
  const days = PERIOD_DAYS[period]
  const [parsed, wide] = await Promise.all([readExport(file, child, days), readExport(file, child, days * 2), wait(fast ? 250 : 2400)])
  const report = fromParsed(parsed, child, period)
  return { ...report, compare: compareOf(wide, report, days), fromFile: true } // the report says it was built from the parent's file
}
