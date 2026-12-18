// Analyzed reports saved in Supabase, read through the backend (server.js → backend/supabase.js).
// Needs a logged-in parent; the backend reads with their login, so it sees only their children.
import { supabase } from '../lib/supabase'

async function get(path) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('not logged in')
  const res = await fetch(path, { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || `HTTP ${res.status}`)
  return res.json()
}

// One child's past reports, newest first: [{ range_from, range_to, report, ... }]. For comparing weeks.
export const storedReports = (kidId, { period = 'week', limit = 12 } = {}) =>
  get(`/api/reports?${new URLSearchParams({ kid: kidId, period, limit })}`)

// The parent's children, each with their latest weekly and monthly report (the app's own shape)
export const storedKids = () => get('/api/kids')
