// A child's earlier reports, as short summaries (summaryOf in parsers/compare.js), for comparing a new report with the
// week or month before. The export file is never kept, so a parent can upload a short file each time.
import { storedReports } from '../api/storedReports'
import { summaryOf } from './parsers'

const usable = (rep) => !!(rep?.fromFile && rep.range?.to) // the sample report is not about this child

// Everything saved about this child for one period: what the browser keeps on the child (kid.past), the report on
// screen (it may be from before kid.past existed), and, for a logged-in parent, the reports in the database.
export async function pastReports(kid, period, { cloud = false } = {}) {
  if (!kid) return []
  const here = [...(kid.past?.[period] ?? []), ...(usable(kid.reports?.[period]) ? [summaryOf(kid.reports[period])] : [])]
  if (!cloud) return here
  try {
    const rows = await storedReports(kid.id, { period })
    return [...here, ...rows.map((r) => r.report).filter(usable).map(summaryOf)]
  } catch (e) {
    console.warn('Saved reports not available, comparing without them:', e.message)
    return here // the new report still works, compared with the file itself
  }
}

// kid.past with the new reports added: { week: [...], month: [...] }, oldest first, the last 12 of each.
// The same app and end date replaces the old summary.
export function addPast(past = {}, reports) {
  const add = (period) => {
    const list = past[period] ?? []
    if (!usable(reports[period])) return list
    const s = summaryOf(reports[period])
    return [...list.filter((x) => x.to !== s.to || x.platform !== s.platform), s].sort((a, b) => a.to.localeCompare(b.to)).slice(-12)
  }
  return { week: add('week'), month: add('month') }
}
