// The parent's children and their analyzed reports, kept in Supabase (supabase/schema.sql) for a logged-in parent.
// Same shape as savedKids.js: { kids: [{ id, child, platform, fromFile, prefs, history, reports: { week, month } }], activeId }.
// Each parent sees only their own rows (Row Level Security), so no parent id is sent from here.
import { supabase } from './supabase'

const ACTIVE = 'feedback.activeKid'

const kidRow = (k) => ({
  id: k.id, child: k.child, platform: k.platform ?? null, from_file: !!k.fromFile,
  prefs: k.prefs ?? null, history: k.history ?? [], updated_at: new Date().toISOString(),
})
const reportRow = (kidId, period, rep) => ({
  kid_id: kidId, period, range_from: rep.range?.from ?? null, range_to: rep.range?.to, report: rep,
})

export async function loadCloudKids() {
  const [kids, reports] = await Promise.all([
    supabase.from('kids').select('*').order('updated_at'),
    // newest first, so the first report found for a child and period is the latest one
    supabase.from('reports').select('kid_id, period, report').order('range_to', { ascending: false }).order('created_at', { ascending: false }),
  ])
  if (kids.error) throw kids.error
  if (reports.error) throw reports.error
  const latest = {}
  for (const r of reports.data) {
    latest[r.kid_id] ??= {}
    latest[r.kid_id][r.period] ??= r.report
  }
  const list = kids.data.map((k) => ({
    id: k.id, child: k.child, platform: k.platform, fromFile: k.from_file,
    prefs: k.prefs ?? undefined, history: k.history ?? [], reports: latest[k.id] ?? {},
  }))
  const activeId = localStorage.getItem(ACTIVE)
  return { kids: list, activeId: list.some((k) => k.id === activeId) ? activeId : list[0]?.id ?? null }
}

// Saves what changed between two lists of children: new or changed children and their reports, and removed ones.
// A child object is replaced whenever it changes (App never edits one in place), so comparing objects is enough.
export async function syncCloudKids(before, after, activeId) {
  try { localStorage.setItem(ACTIVE, activeId ?? '') } catch { /* private mode */ }
  const old = new Map(before.map((k) => [k.id, k]))
  const changed = after.filter((k) => old.get(k.id) !== k)
  const removed = before.filter((k) => !after.some((a) => a.id === k.id)).map((k) => k.id)

  if (changed.length) {
    const { error } = await supabase.from('kids').upsert(changed.map(kidRow))
    if (error) throw error
    const rows = changed.flatMap((k) => ['week', 'month']
      .filter((p) => k.reports?.[p]?.range?.to && k.reports[p] !== old.get(k.id)?.reports?.[p])
      .map((p) => reportRow(k.id, p, k.reports[p])))
    if (rows.length) {
      const res = await supabase.from('reports').upsert(rows)
      if (res.error) throw res.error
    }
  }
  if (removed.length) {
    const { error } = await supabase.from('kids').delete().in('id', removed) // reports go with them (on delete cascade)
    if (error) throw error
  }
}
