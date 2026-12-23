import { useEffect, useState } from 'react'
import { analyzeExport } from '../api/reportApi'
import { agentLinkChild, saveAgentReport } from '../api/agentLinks'
import { childAge } from '../lib/age'
import { weekSummary } from '../lib/parsers'
import { detectExport, readExport } from '../lib/readExport'
import { APPS } from '../lib/report'

const MAX_FILES = 3 // one per app
const BAD_LINK = { he: 'הקישור לא תקין, פג תוקפו או בוטל. בקשו מההורה קישור חדש.', en: 'This link is wrong, expired or cancelled. Ask the parent for a new link.' }
const TRY_AGAIN = { he: 'משהו השתבש, והדוח לא נשמר. נסו שוב בעוד דקה.', en: 'Something went wrong and the report was not saved. Try again in a minute.' }
const SAVE_ERRORS = {
  invalid_link: BAD_LINK,
  daily_limit: { he: 'הקישור הגיע למספר ההעלאות המרבי להיום. נסו שוב מחר.', en: 'This link reached its upload limit for today. Try again tomorrow.' },
  bad_report: { he: 'לא הצלחנו להכין דוח מהקבצים האלה. הדוח לא נשמר.', en: 'We could not make a report from these files. The report was not saved.' },
}

// Hebrew, with the same in English under it: the reader is an AI agent
const Both = ({ he, en }) => <>{he}<span lang="en" dir="ltr" className="block text-start text-[14px] font-normal text-slate-600">{en}</span></>

// Reads every file before anything is sent or saved -> [{ name, app } or { name, he, en }]
async function checkFiles(files, child) {
  const seen = new Set()
  const out = []
  for (const file of files) {
    try {
      const app = await detectExport(file)
      await readExport(file, child)
      if (seen.has(app)) out.push({ name: file.name, he: `כבר בחרתם קובץ מ${APPS[app]}. מעלים קובץ אחד מכל אפליקציה.`, en: 'There is already a file from this app. Upload one file per app.' })
      else out.push({ name: file.name, app })
      seen.add(app)
    } catch (e) {
      out.push({ name: file.name, he: e.message, en: 'This file cannot be used: it is empty, broken, not JSON, or has no recent activity.' })
    }
  }
  return out
}

// The page behind the secret link (#agent=TOKEN), for the parent's AI agent. No login, and it only adds a report: it never
// shows one. The files are read here in the browser, and only the finished report is saved to the parent's account.
export default function AgentUpload({ token }) {
  const [child, setChild] = useState(undefined) // undefined = checking the link, null = a bad link
  const [failed, setFailed] = useState(false) // could not check the link at all
  const [files, setFiles] = useState([])
  const [results, setResults] = useState([])
  const [state, setState] = useState('ready') // 'ready' | 'reading' | 'saved'
  const [error, setError] = useState(null) // { he, en }

  useEffect(() => {
    if (!token) return
    agentLinkChild(token).then(setChild).catch(() => setFailed(true)) // the error is not logged: nothing about the link goes to the console
  }, [token])

  const choose = (e) => { setFiles([...e.target.files]); setResults([]); setError(null) }

  const upload = async (e) => {
    e.preventDefault()
    if (state === 'reading') return
    setError(null)
    setResults([])
    if (!files.length) return setError({ he: 'קודם בוחרים קבצים.', en: 'Choose the files first.' })
    if (files.length > MAX_FILES) return setError({ he: 'אפשר להעלות עד 3 קבצים, אחד מכל אפליקציה.', en: 'Upload up to 3 files, one per app.' })
    setState('reading')
    try {
      const checked = await checkFiles(files, child)
      setResults(checked)
      if (checked.some((r) => !r.app)) {
        setState('ready')
        return setError({ he: 'הדוח לא נשמר. מחליפים או מסירים את הקובץ שלא התאים, ומעלים שוב את כולם יחד.', en: 'The report was not saved. Replace or remove the file that did not work, then upload all the files together again.' })
      }
      const about = { ...child, age: childAge(child) }
      const [week, month] = await Promise.all([
        analyzeExport({ files, child: about, period: 'week', agentToken: token }),
        analyzeExport({ files, child: about, period: 'month', fast: true, agentToken: token }),
      ])
      await saveAgentReport(token, { week, month, summary: weekSummary(week) })
      setState('saved')
    } catch (e) {
      setState('ready')
      setError(SAVE_ERRORS[e.message] ?? TRY_AGAIN)
    }
  }

  const page = () => {
    if (!token || child === null) return <p role="alert"><Both {...BAD_LINK} /></p>
    if (failed) return <p role="alert"><Both he="לא הצלחנו לבדוק את הקישור. טענו את העמוד מחדש בעוד דקה." en="We could not check the link. Reload this page in a minute." /></p>
    if (child === undefined) return <p role="status"><Both he="בודקים את הקישור…" en="Checking the link…" /></p>
    if (state === 'saved') return (
      <div role="status" className="text-lg font-bold text-[#047857]">
        <p>הדוח נשמר ב-FeedBack</p>
        <p lang="en" dir="ltr" className="text-start">Report saved</p>
      </div>
    )
    return (
      <form onSubmit={upload} className="grid gap-5">
        <p><Both he={<>הדוח יתווסף עבור: <b><bdi>{child.name}</bdi></b></>} en={<>The report will be added for: <b><bdi>{child.name}</bdi></b></>} /></p>
        <div>
          <label htmlFor="agent-files" className="mb-2 block font-bold">
            <Both he="1. בוחרים את כל הקבצים יחד (ZIP או JSON), קובץ אחד מכל אפליקציה. לא פותחים את ה-ZIP." en="1. Choose all the files together (ZIP or JSON), one file per app. Do not unzip them." />
          </label>
          <input id="agent-files" type="file" multiple accept=".zip,.json" onChange={choose} disabled={state === 'reading'}
            className="block w-full rounded-xl border-2 border-line bg-white p-3 text-[15px]" />
        </div>
        <div>
          <p className="mb-2 font-bold"><Both he="2. לוחצים על הכפתור ומחכים עד שכתוב שהדוח נשמר." en="2. Press the button and wait until it says the report was saved." /></p>
          <button type="submit" disabled={state === 'reading'} className="min-h-[52px] cursor-pointer rounded-full bg-ind px-6 text-[17px] font-extrabold text-white hover:bg-ind-dark disabled:opacity-60">
            העלאת הקבצים · Upload files
          </button>
        </div>
        {results.length > 0 && (
          <ul className="grid gap-2 text-[15px]">
            {results.map((r, i) => (
              <li key={i} className={r.app ? 'text-[#047857]' : 'text-[#b91c1c]'}>
                {r.app ? <>✓ <bdi>{r.name}</bdi>: {APPS[r.app]}</> : <Both he={<>✕ <bdi>{r.name}</bdi>: {r.he}</>} en={r.en} />}
              </li>
            ))}
          </ul>
        )}
        <div role="status" className="font-bold">
          {state === 'reading' && <Both he="קוראים את הקבצים ומכינים את הדוח. לא סוגרים את העמוד." en="Reading the files and making the report. Keep this page open." />}
        </div>
        {error && <div role="alert" className="font-bold text-[#b91c1c]"><Both {...error} /></div>}
      </form>
    )
  }

  return (
    <main dir="rtl" className="mx-auto max-w-[640px] px-4 py-8">
      <meta name="referrer" content="no-referrer" />
      <meta name="robots" content="noindex" />
      <h1 className="mb-5 text-2xl font-black"><Both he="FeedBack: העלאת קבצים לדוח" en="FeedBack: upload files for the report" /></h1>
      {page()}
    </main>
  )
}
