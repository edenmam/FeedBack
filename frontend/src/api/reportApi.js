// Data layer. The report shape is the team contract in docs/contracts.md (contract 2).
// A real export is read in the browser with the team's parsers (contract 1), and parsers/analyze.js builds the rest
// (score, topics, alerts, risk areas, search levels) with word lists and rules, without AI.
// For an uploaded file, the AI server (POST /api/analyze) also reads the whole period (beforeAI), hides the names before
// OpenAI, and its alerts join the rules' (lib/aiAlerts.js, #7). The topics are the AI's too, and its short summary is kept apart, as aiSummary. Without a working AI the report is the local analysis.
import mockReport from '../mocks/report.json'
import mockMonth from '../mocks/report-month.json' // monthly fixture, made by sample-data/make-month-sample.js
import sampleWeek from '../../../docs/parsed-example.json' // the sample week, parsed (שירה, 9)
import exampleAnswer from '../../../docs/report-example.json' // what the server answers in mock mode
import { buildRequest, mergeAlerts, mergeSearches, readAnswer } from '../lib/aiAlerts'
import { readExport } from '../lib/readExport'
import { supabase } from '../lib/supabase'
import { analyzeWeek, buildBeforeAI, comparePeriods, compareReports, periodBefore, safetyOf } from '../lib/parsers'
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

// One request to the AI server -> its answer. An identical request within a minute (the same file uploaded again) gets the
// same answer. A failed one is forgotten, so a new upload tries again.
const asked = new Map()
function askServer(body) {
  const key = JSON.stringify(body)
  if (!asked.has(key)) {
    asked.set(key, post(key).catch((e) => { asked.delete(key); throw e }))
    setTimeout(() => asked.delete(key), 60000)
  }
  return asked.get(key)
}

async function post(body) {
  // the server answers only a logged-in parent (when there is a login at all)
  const token = (await supabase?.auth.getSession())?.data.session?.access_token
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body,
    signal: AbortSignal.timeout(65000), // a little more than the server gives the AI (60 s)
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const answer = await res.json()
  // Without a key the server answers with the example report, and does not say so: that is not about this child
  if (answer.summary === exampleAnswer.summary) throw new Error('the server is in mock mode')
  return answer
}

const NOTHING = { alerts: [], summary: null, topics: [], contentBreakdown: null, basis: null, searches: [] }

// What the AI says about one parsed export -> { ai, ...readAnswer }. ai (kept in the report, for its note): null = nothing was sent,
// 'sent' = sent but no AI answer (server off, no key, no credits, an error), 'read' = the AI read it.
async function askAI(parsed, about) {
  const beforeAI = buildBeforeAI(parsed) // only for the server: the messages do not belong in the saved report
  const request = buildRequest(beforeAI, about)
  if (!request) return { ai: null, ...NOTHING }
  try {
    return { ai: 'read', ...readAnswer(await askServer(request), beforeAI) }
  } catch (e) {
    console.warn('AI analysis skipped:', e.message)
    return { ai: 'sent', ...NOTHING }
  }
}

// A parsed export (contract 1) -> the report (contract 2), by the local analysis and the AI's alerts, if any
function fromParsed(parsed, child, period, aiAlerts = []) {
  const { forAI, ...analysis } = analyzeWeek(parsed, (rules) => mergeAlerts(rules, aiAlerts)) // eslint-disable-line no-unused-vars -- forAI holds messages, which are not saved
  return {
    ...analysis, // summary, safetyScore, topics, searches, alerts, areas, patterns
    period,
    platform: parsed.platform,
    child: { ...mockReport.child, ...child },
    range: parsed.range,
    settings: parsed.settings,
    stats: { ...parsed.stats, messages: parsed.messages.length, searches: parsed.searches.length, daily: dailyMinutes(parsed) },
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
// null = the file does not go back far enough; then only a saved report can be compared with (compareReports).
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
// `kidId`: the child's id in the database, when they are already there: the server hides that child's name from the AI.
// `saved`: summaries of the child's earlier reports of this period (lib/pastReports.js), to compare the new one with.
export async function analyzeExport({ file, child, platform, period = 'week', fast = false, saved = [], kidId = null }) {
  if (!file) {
    await wait(fast ? 200 : 3600)
    return sampleReport({ child, platform, period })
  }

  // keep the loading steps readable the first time; switching week/month later is quick
  const days = PERIOD_DAYS[period]
  const [parsed, wide] = await Promise.all([readExport(file, child, days), readExport(file, child, days * 2), wait(fast ? 250 : 2400)])
  const { ai, alerts, summary, topics, contentBreakdown, basis, searches } = await askAI(parsed, { period, kidId, childName: child?.name || null })
  const local = fromParsed(parsed, child, period, alerts)
  const report = { ...local, topics, contentBreakdown, basis, searches: mergeSearches(local.searches, searches) }
  return { ...report, ai, aiSummary: summary, compare: compareReports(report, saved, days, compareOf(wide, report, days)), fromFile: true } // the report says it was built from the parent's file
}
