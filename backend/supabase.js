// The backend's read access to Supabase: the stored children and analyzed reports of the logged-in parent.
// The browser sends the parent's Supabase login token (Authorization: Bearer ...). We pass that token on to
// Supabase, so Row Level Security (supabase/schema.sql) lets the backend read only that parent's rows.
// No secret key is needed. Settings: SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the root .env (see .env.example).

const URL_ = () => process.env.SUPABASE_URL
const KEY = () => process.env.SUPABASE_PUBLISHABLE_KEY
const configured = () => !!(URL_() && KEY())

// GET a table from Supabase's REST API as the logged-in parent
async function rest(token, table, query) {
  const res = await fetch(`${URL_()}/rest/v1/${table}?${new URLSearchParams(query)}`, {
    headers: { apikey: KEY(), Authorization: `Bearer ${token}` },
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw Object.assign(new Error(body?.message || `Supabase ${res.status}`), { status: res.status })
  return body
}

// The children of the logged-in parent
function listKids(token) {
  return rest(token, 'kids', { select: 'id,child,platform,from_file,prefs,history,updated_at', order: 'updated_at' })
}

// One child's analyzed reports, newest first. period: 'week' | 'month'. limit: how many (default 12).
function listReports(token, { kid, period = 'week', limit = 12 }) {
  return rest(token, 'reports', {
    select: 'kid_id,period,range_from,range_to,report,created_at',
    kid_id: `eq.${kid}`, period: `eq.${period}`, order: 'range_to.desc', limit: String(Math.min(Number(limit) || 12, 52)),
  })
}

const send = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

// Handles GET /api/kids and GET /api/reports?kid=...&period=week&limit=12. Returns false for any other path.
async function handle(req, res, url) {
  if (req.method !== 'GET' || !['/api/kids', '/api/reports'].includes(url.pathname)) return false
  if (!configured()) { send(res, 503, { error: 'Supabase is not set up on the server (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)' }); return true }
  const token = (req.headers.authorization || '').match(/^Bearer (.+)$/)?.[1]
  if (!token) { send(res, 401, { error: 'login required' }); return true }
  try {
    if (url.pathname === '/api/kids') send(res, 200, await listKids(token))
    else {
      const kid = url.searchParams.get('kid')
      if (!kid) send(res, 400, { error: 'kid is required' })
      else send(res, 200, await listReports(token, { kid, period: url.searchParams.get('period') || 'week', limit: url.searchParams.get('limit') }))
    }
  } catch (e) {
    send(res, e.status === 401 ? 401 : 502, { error: e.status === 401 ? 'login expired' : 'could not read from Supabase' })
  }
  return true
}

module.exports = { handle, listKids, listReports, configured }
