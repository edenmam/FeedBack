import { useEffect, useState } from 'react'
import { analyzeExport, sampleReport } from './api/reportApi'
import { ExportError } from './lib/readExport'
import { addWeek, loadKids, sampleHistory, saveKids } from './lib/savedKids'
import { addPast, pastReports } from './lib/pastReports'
import { HomeContext } from './lib/home'
import Guide from './screens/Guide'
import Upload from './screens/Upload'
import Loading from './screens/Loading'
import Report from './screens/Report'
import Help from './screens/Help'
import Settings from './screens/Settings'
import { ageFrom } from './lib/age'
import { formOf, needsFile, SAMPLE_FORM } from './lib/uploadForm'

const toChild = (form) => ({ name: form.name.trim(), gender: form.gender, age: Number(form.age) })
const newId = () => Math.random().toString(36).slice(2, 10)

// Both reports at once: weekly, and monthly. For the sample, the monthly one is the fixture in mocks/report-month.json.
// `kid` is the same child from before, if any: the new reports are compared with their saved ones.
async function buildReports({ file, child, platform, kid, cloud }) {
  const build = async (period, fast) =>
    analyzeExport({ file, child, platform, period, fast, saved: file ? await pastReports(kid, period, { cloud }) : [] })
  const [week, month] = await Promise.all([build('week', false), build('month', true)])
  return { week, month }
}

// Four screens, switched with simple state: guide → upload → loading → report.
// The parent can have several children: each upload adds a child (or updates the child with the same name),
// and the report has a menu to switch between them. Children and their reports are kept in this browser,
// or, for a logged-in parent, in Supabase: then Root passes them in as `initial` and saves them with `persist`.
// `arrived`: the children again, when a report was added from outside this page (the parent's AI agent).
export default function App({ initial, persist = saveKids, arrived = null }) {
  const cloud = !!initial // a logged-in parent: earlier reports are in the database too
  const [saved] = useState(() => {
    const s = initial ?? loadKids()
    // #report with nothing saved yet: show the sample child, so the link always works in a demo
    if (!s.kids.length && location.hash === '#report') {
      const child = toChild(SAMPLE_FORM)
      const reports = { week: sampleReport({ child, platform: 'tiktok' }), month: sampleReport({ child, platform: 'tiktok', period: 'month' }) }
      return { kids: [{ id: 'sample', child, platform: 'tiktok', fromFile: false, reports, history: sampleHistory(reports.week) }], activeId: 'sample' }
    }
    return s
  })
  const [kids, setKids] = useState(saved.kids)
  const [activeId, setActiveId] = useState(saved.activeId)
  // a #guide / #upload / #report link opens that screen directly; with saved children, the app opens on the report
  const [screen, setScreen] = useState(() => {
    const hash = location.hash.slice(1)
    if (['guide', 'upload', 'report', 'help', 'settings'].includes(hash)) return hash
    return saved.kids.length ? 'report' : 'guide'
  })
  const [form, setForm] = useState(() => formOf(saved.kids.find((k) => k.id === saved.activeId) ?? saved.kids[0]))
  const [period, setPeriod] = useState('week')
  const [error, setError] = useState(null)

  // a report that the AI agent added: take the new list, and offer to open the report
  const [news, setNews] = useState(null) // the child's id
  const [taken, setTaken] = useState(null)
  if (arrived && arrived !== taken) {
    setTaken(arrived)
    setKids(arrived.kids)
    if (arrived.newFor) setNews(arrived.newFor)
  }

  useEffect(() => persist(kids, activeId), [kids, activeId]) // eslint-disable-line react-hooks/exhaustive-deps -- persist is fixed

  const go = (s) => { setScreen(s); history.replaceState(null, '', s === 'loading' ? '#upload' : `#${s}`); window.scrollTo(0, 0) }

  const start = async (file, platform) => {
    const same = kids.find((k) => k.child.name === form.name.trim()) // the same name updates that child
    // a birthday from the settings stays with the child, and the age follows it
    const birthday = same?.child.birthday
    const child = birthday ? { ...toChild(form), birthday, age: ageFrom(birthday) ?? Number(form.age) } : toChild(form)
    setError(null)
    go('loading')
    try {
      const reports = await buildReports({ file, child, platform: platform || form.app, kid: same, cloud })
      // keep the child's settings and weekly history when the same child gets a new report
      const history = file ? addWeek(same?.history, reports.week) : sampleHistory(reports.week)
      // the report being replaced goes into `past` too: it may be from before `past` existed
      const past = addPast(addPast(same?.past, same?.reports ?? {}), reports)
      const kid = { ...same, id: same?.id ?? newId(), child, platform: reports.week.platform, fromFile: !!file, reports, history, past }
      setKids((ks) => (same ? ks.map((k) => (k.id === same.id ? kid : k)) : [...ks, kid]))
      setActiveId(kid.id)
      setPeriod('week')
      go('report')
    } catch (e) {
      setError(e)
    }
  }

  const active = kids.find((k) => k.id === activeId) ?? kids[0]
  // "new report" for the same child: the form keeps their details; "add a child": an empty form
  const uploadFor = (kid) => {
    setForm(kid ? formOf(kid) : { ...SAMPLE_FORM, app: form.app, name: '' }) // not the details of a brother or sister
    go('upload')
  }
  const remove = (id) => {
    const left = kids.filter((k) => k.id !== id)
    setKids(left)
    if (id === active?.id) setActiveId(left[0]?.id ?? null)
    if (!left.length) { setForm(SAMPLE_FORM); go('guide') }
  }

  // editing a child from the menu opens that child's settings (name, age, gender and prefs)
  const edit = (id) => { setActiveId(id); go('settings') }

  // settings change the child (also inside the saved reports, which show the age) and the child's prefs
  const saveSettings = ({ child, prefs }) => {
    const withChild = (rep) => rep && { ...rep, child: { ...rep.child, ...child } }
    setKids((ks) => ks.map((k) => (k.id === active.id
      ? { ...k, child, prefs, reports: { week: withChild(k.reports?.week), month: withChild(k.reports?.month) } }
      : k)))
    go('report')
  }

  // the logo leads to the guide, and leaves a screen like its own back button does; analysing a file has no way back, so there it is not a link
  const toGuide = () => {
    if (!['guide', 'upload', 'loading'].includes(screen)) setForm(formOf(active)) // there the parent may be in the middle of the form
    go('guide')
  }
  const home = screen === 'loading' && !error ? null : { href: '#guide', label: 'FeedBack, למדריך', go: toGuide }

  const view = () => {
    if (screen === 'help') return <Help onBack={() => go(active ? 'report' : 'guide')} />
    if (screen === 'settings' && active)
      return <Settings key={active.id} kid={active} otherNames={kids.filter((k) => k.id !== active.id).map((k) => k.child.name)} onSave={saveSettings} onBack={() => go('report')} />
    if (screen === 'upload')
      return <Upload form={form} onForm={setForm} onFile={start} onSample={() => start(null)} onBack={() => go('guide')} onReport={kids.length ? () => go('report') : null} needsFile={needsFile(kids)} />
    if (screen === 'loading')
      return <Loading error={!!error} message={error instanceof ExportError ? error.message : ''} onRetry={() => go('upload')} />
    if (screen === 'report' && active)
      return (
        <Report kid={active} kids={kids} period={period} onPeriod={setPeriod} onEdit={edit} onRemove={remove}
          onPick={(id) => { setActiveId(id); window.scrollTo(0, 0) }} onAddKid={() => uploadFor(null)} onNew={() => uploadFor(active)} onHelp={() => go('help')} />
      )
    return <Guide app={form.app} onApp={(app) => setForm({ ...form, app })} onNext={() => go('upload')} kids={kids} />
  }
  const newsKid = kids.find((k) => k.id === news)
  return (
    <HomeContext.Provider value={home}>
      {newsKid && screen !== 'loading' && (
        <p role="status" dir="rtl" className="no-print bg-[#ecfdf5] px-4 py-2 text-center text-[15px] text-[#065f46]">
          ✓ הדוח החדש של <bdi className="font-bold">{newsKid.child.name}</bdi> מוכן.{' '}
          <button type="button" className="cursor-pointer font-bold underline" onClick={() => { setNews(null); setActiveId(newsKid.id); setPeriod('week'); go('report') }}>לצפייה בדוח</button>
        </p>
      )}
      {view()}
    </HomeContext.Provider>
  )
}
