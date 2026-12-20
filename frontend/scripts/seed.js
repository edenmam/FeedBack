// Fills Supabase with a demo parent, a few children and their analyzed reports, to play with the app.
// Run again any time: it logs in as the demo parent, deletes their children and reports, and creates them fresh.
//
//   cd frontend && npm run seed
//
// The demo login comes from frontend/.env.local: SEED_EMAIL and SEED_PASSWORD (see .env.example).
// The reports are built from the fake exports in sample-data/ with the app's own code (read + analysis),
// loaded through Vite, and saved with the app's own save code (src/lib/cloudKids.js).
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { zipSync } from 'fflate'
import { createServer, loadEnv } from 'vite'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const samples = path.resolve(root, '../sample-data')
const env = loadEnv('development', root, '')
const email = env.SEED_EMAIL, password = env.SEED_PASSWORD
if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY || !email || !password) {
  console.error('Missing settings in frontend/.env.local: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SEED_EMAIL, SEED_PASSWORD')
  process.exit(1)
}

// A sample export as the browser would get it: a zip file, or a folder zipped in memory
const fileOf = (rel) => {
  const full = path.join(samples, rel)
  if (rel.endsWith('.zip')) return new File([readFileSync(full)], path.basename(rel))
  const files = Object.fromEntries(readdirSync(full).map((f) => [f, new Uint8Array(readFileSync(path.join(full, f)))]))
  return new File([zipSync(files)], `${path.basename(rel)}.zip`)
}

// The demo children. `history: 'sample'` gives three made-up earlier weeks, so trends and the weeks chart show.
const KIDS = [
  { id: 'demo-noa', child: { name: 'נועה', gender: 'f', age: 9, birthday: '2017-03-14' }, file: 'TikTok_Data_age9.zip', history: 'sample' },
  { id: 'demo-itay', child: { name: 'איתי', gender: 'm', age: 5, birthday: '2021-06-02' }, file: 'TikTok_Data_age5.zip' },
  { id: 'demo-maya', child: { name: 'מאיה', gender: 'f', age: 9, birthday: '2017-09-21' }, file: 'age9/youtube', history: 'sample' },
  { id: 'demo-yoav', child: { name: 'יואב', gender: 'm', age: 12, birthday: '2014-01-08' }, file: 'age9/instagram' },
]

const vite = await createServer({ root, configFile: path.join(root, 'vite.config.js'), server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' })
try {
  const load = (p) => vite.ssrLoadModule(p)
  const { supabase } = await load('/src/lib/supabase.js')
  const { syncCloudKids } = await load('/src/lib/cloudKids.js')
  const { analyzeExport } = await load('/src/api/reportApi.js')
  const { addWeek, sampleHistory } = await load('/src/lib/savedKids.js')

  // log in as the demo parent, or open the account the first time
  let { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    const up = await supabase.auth.signUp({ email, password })
    if (up.error) throw up.error
    if (!up.data.session) throw new Error('The account needs email confirmation: turn off "Confirm email" in Supabase')
    console.log(`Opened the demo account ${email}`)
  }

  // start clean: delete this parent's children (their reports go with them)
  const { data: old, error: listError } = await supabase.from('kids').select('id')
  if (listError) throw listError
  await syncCloudKids(old.map((k) => ({ id: k.id })), [], null)

  const kids = []
  for (const k of KIDS) {
    const file = fileOf(k.file)
    const [week, month] = await Promise.all([
      analyzeExport({ file, child: k.child, period: 'week', fast: true }),
      analyzeExport({ file, child: k.child, period: 'month', fast: true }),
    ])
    const history = k.history === 'sample' ? sampleHistory(week) : addWeek([], week)
    kids.push({ id: k.id, child: k.child, platform: week.platform, fromFile: true, reports: { week, month }, history })
    console.log(`  ${k.child.name}: ${week.platform}, ${week.range.from} – ${week.range.to}, score ${week.safetyScore}`)
  }
  await syncCloudKids([], kids, kids[0].id)
  console.log(`Saved ${kids.length} children for ${email}`)
  await supabase.auth.signOut()
} finally {
  await vite.close()
}
