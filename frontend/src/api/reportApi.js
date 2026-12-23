// Data layer. The report shape is the team contract in docs/contracts.md (contract 2).
// A real export is read in the browser with the team's parsers (contract 1), and parsers/analyze.js builds the rest
// (score, topics, alerts, risk areas, search levels) with word lists and rules, without AI.
// For an uploaded file, the AI server (POST /api/analyze) also reads the messages in analysis.forAI, without names, and its
// message alerts join the rules' (lib/aiAlerts.js, #7). Without a working AI the report is the local analysis.
import mockReport from '../mocks/report.json'
import mockMonth from '../mocks/report-month.json' // monthly fixture, made by sample-data/make-month-sample.js
import sampleWeek from '../../../docs/parsed-example.json' // the sample week, parsed (שירה, 9)
import exampleAnswer from '../../../docs/report-example.json' // what the server answers in mock mode
import { buildRequests, mergeAlerts, readAnswer } from '../lib/aiAlerts'
import { ExportError, readExport } from '../lib/readExport'
import { APPS } from '../lib/report'
import { emptyApps } from '../lib/uploadFiles'
import { supabase } from '../lib/supabase'
import { analyzeWeek, combineReports, comparePeriods, compareReports, periodBefore, safetyOf } from '../lib/parsers'
import compareSample from '../mocks/compare.json' // the sample's period before, by the same code (sample-data/make-month-sample.js)

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const copy = (o) => JSON.parse(JSON.stringify(o))
export const PERIOD_DAYS = { week: 7, month: 30 }

// Minutes on each date of the report, oldest first: [{ date: '2026-12-03', minutes }]. Days with nothing count as 0.
function dailyMinutes(parsed) {
  // each app has its own estimate per video, also when several apps are in one report
  const rate = (s) => (s?.videos ? s.minutes / s.videos : 0)
  const minutes = {}
  parsed.watched.forEach((w) => {
    const d = w.time.slice(0, 10)
    minutes[d] = (minutes[d] || 0) + rate(parsed.stats.byPlatform ? parsed.stats.byPlatform[w.platform] : parsed.stats)
  })
  const out = []
  for (let d = new Date(parsed.range.from + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= parsed.range.to; d.setUTCDate(d.getUTCDate() + 1)) {
    const key = d.toISOString().slice(0, 10)
    out.push({ date: key, minutes: Math.round(minutes[key] || 0) })
  }
  return out
}

// One request to the AI server -> its answer. The week and the month ask at about the same time and share many chats, so
// an identical request within a minute gets the same answer. A failed one is forgotten, so a new upload tries again.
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

// The AI's alerts for the messages of one parsed export -> { ai, alerts }. ai (kept in the report, for its note):
// null = nothing was sent, 'sent' = sent but no AI answer (server off, no key, no credits, an error), 'part' = the AI
// answered about some of the chats, 'read' = about all of them.
async function askAI(parsed) {
  const requests = buildRequests(parsed, analyzeWeek(parsed).forAI)
  const results = await Promise.allSettled(requests.map(async (r) => readAnswer(await askServer(r.body), r)))
  const done = results.filter((r) => r.status === 'fulfilled')
  const failed = results.find((r) => r.status === 'rejected')
  if (failed) console.warn(`AI analysis: ${results.length - done.length} of ${results.length} requests skipped:`, failed.reason.message)
  return {
    ai: !results.length ? null : !done.length ? 'sent' : failed ? 'part' : 'read',
    alerts: done.flatMap((r) => r.value),
  }
}

// A parsed export (contract 1) -> the report (contract 2), by the local analysis and the AI's message alerts, if any
function fromParsed(parsed, child, period, aiAlerts = []) {
  const { forAI, ...analysis } = analyzeWeek(parsed, (rules) => mergeAlerts(rules, aiAlerts)) // eslint-disable-line no-unused-vars -- forAI is for askAI
  return {
    ...analysis, // summary, safetyScore, topics, searches, alerts, areas, patterns
    period,
    platform: parsed.platform,
    ...(parsed.platforms && { platforms: parsed.platforms }), // several apps in one report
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

// Build one report. No `files` = the sample report (week: mocks/report.json, month: mocks/report-month.json).
// `child` comes from the upload form: { name, gender: 'f' | 'm', age }; `period` is 'week' or 'month'.
// `saved`: summaries of the child's earlier reports of this period (lib/pastReports.js), to compare the new one with.
// `files`: one export per app; several are joined into one report.
export async function analyzeExport({ files = [], child, platform, period = 'week', fast = false, saved = [] }) {
  if (!files.length) {
    await wait(fast ? 200 : 3600)
    return sampleReport({ child, platform, period })
  }

  // keep the loading steps readable the first time; switching week/month later is quick
  const days = PERIOD_DAYS[period]
  const read = async (n) => {
    if (files.length === 1) return readExport(files[0], child, n)
    const all = await Promise.all(files.map((f) => readExport(f, child, n).catch((e) => {
      throw e instanceof ExportError ? new ExportError(`${f.name}: ${e.message}`) : e // which of the files it was
    })))
    return combineReports(all, n)
  }
  const [parsed, wide] = await Promise.all([read(days), read(days * 2), wait(fast ? 250 : 2400)])
  const old = emptyApps(parsed)
  if (old.length) throw new ExportError(`בקובץ מ${old.map((a) => APPS[a]).join(' ומ')} אין פעילות מהתקופה של שאר הקבצים. מורידים קובץ חדש, או מכינים את הדוח בלעדיו.`)
  const { ai, alerts } = await askAI(parsed)
  const report = fromParsed(parsed, child, period, alerts)
  return { ...report, ai, compare: compareReports(report, saved, days, compareOf(wide, report, days)), fromFile: true } // the report says it was built from the parent's file
}
