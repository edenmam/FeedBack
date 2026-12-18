// The backend's read access to Supabase: the stored children and analyzed reports of the logged-in parent.
// Uses @supabase/server: verifyAuth checks the parent's login token (Authorization: Bearer ...) against the
// project's signing keys, and createContextClient reads as that parent, so Row Level Security
// (supabase/schema.sql) lets the backend see only their rows. No secret key is needed.
// Settings: SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the root .env (see .env.example).
// Install once: cd backend && npm install
const { verifyAuth, createContextClient } = require('@supabase/server/core')

const configured = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY)

// The parent's verified login, or null. `req` is Node's request; verifyAuth wants a Web Request.
async function login(req) {
  const request = new Request('http://localhost' + req.url, { headers: req.headers })
  const { data, error } = await verifyAuth(request, { auth: 'user' })
  return error ? null : data
}

// A Supabase client that reads as this parent
const asParent = (auth) => createContextClient({ auth: { token: auth.token, keyName: auth.keyName } })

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

const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

// Handles GET /api/kids and GET /api/reports?kid=...&period=week&limit=12. Returns false for any other path.
async function handle(req, res, url) {
  if (req.method !== 'GET' || !['/api/kids', '/api/reports'].includes(url.pathname)) return false
  if (!configured()) { send(res, 503, { error: 'Supabase is not set up on the server (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)' }); return true }
  const auth = await login(req)
  if (!auth) { send(res, 401, { error: 'login required' }); return true }
  const db = asParent(auth)
  try {
    if (url.pathname === '/api/kids') return send(res, 200, await listKids(db)), true
    const kid = url.searchParams.get('kid')
    if (!kid) return send(res, 400, { error: 'kid is required' }), true
    send(res, 200, await listReports(db, { kid, period: url.searchParams.get('period') || 'week', limit: url.searchParams.get('limit') }))
  } catch (e) {
    console.error('Supabase read failed:', e.message)
    send(res, 502, { error: 'could not read from Supabase' })
  }
  return true
}

module.exports = { handle, login, asParent, listKids, listReports, configured }
