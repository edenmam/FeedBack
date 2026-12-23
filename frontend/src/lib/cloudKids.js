// The parent's children and their analyzed reports, kept in Supabase (supabase/schema.sql) for a logged-in parent.
// Same shape as savedKids.js: { kids: [{ id, child, platform, fromFile, prefs, history, reports: { week, month } }], activeId }.
// Reading goes through the backend; saving goes straight to Supabase as the logged-in parent.
// Each parent sees only their own rows (Row Level Security), so no parent id is sent from here.
import { supabase } from './supabase'
import { storedKids } from '../api/storedReports'

const ACTIVE = 'feedback.activeKid'

const kidRow = (k) => ({
  id: k.id, child: k.child, platform: k.platform ?? null, from_file: !!k.fromFile,
  prefs: k.prefs ?? null, history: k.history ?? [], updated_at: new Date().toISOString(),
})
const seen = new Map() // child id -> updated_at as this page last loaded or saved it
const reportRow = (kidId, period, rep) => ({
  kid_id: kidId, period, range_from: rep.range?.from ?? null, range_to: rep.range?.to, report: rep,
})

// Loaded through the backend (GET /api/kids, server.js), which reads Supabase as this parent
export async function loadCloudKids() {
  const list = await storedKids()
  seen.clear()
  list.forEach((k) => seen.set(k.id, Date.parse(k.updatedAt)))
  const activeId = localStorage.getItem(ACTIVE)
  return { kids: list, activeId: list.some((k) => k.id === activeId) ? activeId : list[0]?.id ?? null }
}

// Was a child added or changed from outside this page (the AI agent, another device)? A small question, asked often.
export async function cloudKidsChanged(kids) {
  const { data, error } = await supabase.from('kids').select('id, updated_at')
  if (error) throw error
  return data.length !== kids.length || data.some((k) => seen.get(k.id) !== Date.parse(k.updated_at))
}

// The child whose weekly report is new or different in the list from the database, or null
export function newReportFor(before, after) {
  const mark = (k) => {
    const w = k?.reports?.week
    return w ? [w.range?.to, w.platform, w.safetyScore, w.stats?.videos, w.stats?.messages].join() : ''
  }
  return after.find((k) => mark(k) && mark(k) !== mark(before.find((b) => b.id === k.id)))?.id ?? null
}

// Saves what changed between two lists of children: new or changed children and their reports, and removed ones.
// A child object is replaced whenever it changes (App never edits one in place), so comparing objects is enough.
export async function syncCloudKids(before, after, activeId) {
  try { localStorage.setItem(ACTIVE, activeId ?? '') } catch { /* private mode */ }
  const old = new Map(before.map((k) => [k.id, k]))
  const changed = after.filter((k) => old.get(k.id) !== k)
  const removed = before.filter((k) => !after.some((a) => a.id === k.id)).map((k) => k.id)

  if (changed.length) {
    const list = changed.map(kidRow)
    const { error } = await supabase.from('kids').upsert(list)
    if (error) throw error
    list.forEach((k) => seen.set(k.id, Date.parse(k.updated_at)))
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
