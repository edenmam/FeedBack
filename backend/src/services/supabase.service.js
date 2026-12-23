// The backend's read access to Supabase (the routes are in controllers/kids.controller.js): the stored children and analyzed reports of the logged-in parent.
// Uses @supabase/server: verifyAuth checks the parent's login token (Authorization: Bearer ...) against the
// project's signing keys, and createContextClient reads as that parent, so Row Level Security
// (supabase/schema.sql) lets the backend see only their rows. No secret key is needed for that.
// Only the scheduled reminders (reminder.service.js) use asAdmin, which needs SUPABASE_SERVICE_ROLE_KEY.
// Settings: SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the root .env (see .env.example).
// Install once: cd backend && npm install
const { createHash } = require('node:crypto')
const { createClient } = require('@supabase/supabase-js')
const { verifyAuth, createContextClient, createAdminClient } = require('@supabase/server/core')

const configured = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY)

// The parent's verified login, or null. `req` is Node's request; verifyAuth wants a Web Request.
async function login(req) {
  const request = new Request('http://localhost' + req.url, { headers: req.headers })
  const { data, error } = await verifyAuth(request, { auth: 'user' })
  return error ? null : data
}

// A Supabase client that reads as this parent
const asParent = (auth) => createContextClient({ auth: { token: auth.token, keyName: auth.keyName } })

// A Supabase client that passes Row Level Security, or null without the service role key. Never use it for a parent's request.
function asAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  return process.env.SUPABASE_URL && key ? createAdminClient({ env: { secretKeys: { default: key } } }) : null
}

// The parent's AI agent has no login, only the secret of an upload link (supabase/schema.sql), in the X-Agent-Link header.
// -> { id } to count its requests by, or null when there is no such link now. The secret is never logged or kept.
async function agentLink(req) {
  const token = req.headers['x-agent-link']
  if (!/^[A-Za-z0-9_-]{43}$/.test(token ?? '')) return null
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.rpc('agent_link_child', { token })
  return error || !data ? null : { id: `link:${createHash('sha256').update(token).digest('hex')}` }
}

// The children of the logged-in parent, each with their latest weekly and monthly report:
// [{ id, child, platform, fromFile, prefs, history, reports: { week, month } }] (the app's own shape)
async function listKids(db) {
  const [kids, reports] = await Promise.all([
    db.from('kids').select('id, child, platform, from_file, prefs, history, updated_at').order('updated_at'),
    // newest first, so the first report found for a child and period is the latest one
    db.from('reports').select('kid_id, period, report').order('range_to', { ascending: false }).order('created_at', { ascending: false }),
  ])
  if (kids.error) throw kids.error
  if (reports.error) throw reports.error
  const latest = {}
  for (const r of reports.data) {
    latest[r.kid_id] ??= {}
    latest[r.kid_id][r.period] ??= r.report
  }
  return kids.data.map((k) => ({
    id: k.id, child: k.child, platform: k.platform, fromFile: k.from_file,
    prefs: k.prefs ?? undefined, history: k.history ?? [], reports: latest[k.id] ?? {}, updatedAt: k.updated_at,
  }))
}

// One child's analyzed reports, newest first. period: 'week' | 'month'. limit: how many (default 12, at most 52).
async function listReports(db, { kid, period = 'week', limit = 12 }) {
  const { data, error } = await db.from('reports')
    .select('kid_id, period, range_from, range_to, report, created_at')
    .eq('kid_id', kid).eq('period', period)
    .order('range_to', { ascending: false })
    .limit(Math.min(Number(limit) || 12, 52))
  if (error) throw error
  return data
}

module.exports = { login, agentLink, asParent, asAdmin, listKids, listReports, configured }
