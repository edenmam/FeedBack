import { useContext, useEffect, useState } from 'react'
import { cancelAgentLink, keepToken, loadAgentLinks, saveAgentLink, savedTokens } from '../api/agentLinks'
import { AccountContext } from '../lib/account'
import { ageOptions, childAge } from '../lib/age'
import { agentUploadLink, hashToken, newAgentToken } from '../lib/agentLink'
import { AGENT, agentPrompt, whatsappLink } from '../lib/agentPrompt'
import { words } from '../lib/report'

// Copies text. The older way is the fallback for browsers (and http addresses) without navigator.clipboard.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const area = Object.assign(document.createElement('textarea'), { value: text })
    area.style.cssText = 'position:fixed;top:0;opacity:0'
    document.body.append(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

const TIMES = [[false, 'פעם אחת'], [true, 'כל שבוע, אוטומטית']]

// The other way to do step 1: an AI agent gets the files. The main button opens the WhatsApp chat with the agent,
// with the Hebrew message already written. Without WhatsApp, the parent copies the message and pastes it in the agent's own app.
// For a logged-in parent the message also has a secret link, so the agent adds the report to the account by itself.
export default function AgentCard({ kids = [] }) {
  const account = useContext(AccountContext)
  return account ? <WithLink userId={account.id} kids={kids} /> : <Card />
}

const NEW = 'new'
const field = 'min-h-[46px] w-full rounded-xl border-2 border-line bg-white px-3 text-base focus:border-ind focus:outline-none'
const newKid = () => ({ id: newAgentToken().slice(0, 12), name: '', gender: 'f', age: '9' })
const dateOf = (iso) => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' })

// A logged-in parent: who the report is for, the links that work now, and a message with that child's link
function WithLink({ userId, kids }) {
  const [loadedLinks, setLinks] = useState(null) // the parent's working links, from the database; null = not loaded yet
  const [tokens, setTokens] = useState(() => savedTokens(userId)) // this browser's own, by child
  const [hashes, setHashes] = useState({}) // token -> its hash, to know which links this browser made
  const [picked, setPicked] = useState(null) // a child's id, or NEW; null = nothing chosen yet
  const [fresh, setFresh] = useState(newKid) // the form for a new child
  const [spare, setSpare] = useState(newAgentToken) // the next new token, ready before the click
  const [error, setError] = useState(null)
  const links = loadedLinks ?? []

  const refresh = () => loadAgentLinks().then(setLinks).catch((e) => console.warn('Agent links not available:', e.message))
  useEffect(() => {
    refresh()
    const back = () => { if (!document.hidden) refresh() } // e.g. cancelled on another device
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])
  useEffect(() => {
    Promise.all(Object.values(tokens).map(async (t) => [t, await hashToken(t)])).then((all) => setHashes(Object.fromEntries(all)))
  }, [tokens])

  // the parent's children, and children who have a link but no report yet
  const people = [
    ...kids.map((k) => ({ id: k.id, child: k.child })),
    ...links.filter((l) => !kids.some((k) => k.id === l.kidId)).map((l) => ({ id: l.kidId, child: l.child })),
  ]
  const choice = picked === NEW ? NEW : people.find((p) => p.id === picked)?.id ?? people[0]?.id ?? NEW
  // a "new" child with a name that is already here is that child, like in the upload form
  const known = choice === NEW ? people.find((p) => p.child.name === fresh.name.trim()) : people.find((p) => p.id === choice)
  const kidId = known?.id ?? fresh.id
  const child = known ? { name: known.child.name, gender: known.child.gender, age: childAge(known.child), ...(known.child.birthday && { birthday: known.child.birthday }) }
    : { name: fresh.name.trim(), gender: fresh.gender, age: Number(fresh.age) }

  const link = links.find((l) => l.kidId === kidId)
  const mine = tokens[kidId]
  // this browser's token, while its link works (or until we know); otherwise a new one, which replaces the child's old link
  const works = !loadedLinks || !hashes[mine] || link?.tokenHash === hashes[mine]
  const token = mine && works ? mine : spare

  // Runs in the click that opens WhatsApp (or copies the message), and does not hold it back
  const save = (e) => {
    if (!child.name) {
      e.preventDefault()
      setError('קודם כותבים את שם הילד/ה.')
      return false
    }
    setError(null)
    saveAgentLink({ kidId, child, token }).then(async () => {
      keepToken(userId, kidId, token)
      const [hash, list] = await Promise.all([hashToken(token), loadAgentLinks().catch(() => null)])
      // all together, so another click in between still sends this same link
      setHashes((h) => ({ ...h, [token]: hash }))
      setTokens((t) => ({ ...t, [kidId]: token }))
      if (list) setLinks(list)
      if (token === spare) setSpare(newAgentToken())
      setPicked(kidId)
      if (kidId === fresh.id) setFresh(newKid())
    }).catch(() => setError('הקישור לא נשמר. נסו שוב לפני ששולחים את ההודעה.'))
    return true
  }

  const cancel = (id) => {
    setError(null)
    cancelAgentLink(id).then(() => {
      keepToken(userId, id, null)
      setTokens(savedTokens(userId))
      return refresh()
    }).catch(() => setError('הגישה לא בוטלה. נסו שוב.'))
  }

  const set = (k) => (e) => { setFresh({ ...fresh, [k]: e.target.value }); setError(null) }
  return (
    <Card uploadLink={agentUploadLink(location.origin, token)} onSend={save} error={error}
      active={links.map((l) => ({ id: l.kidId, name: words(people.find((p) => p.id === l.kidId)?.child ?? l.child).name, until: dateOf(l.expiresAt) }))}
      onCancel={cancel} replaces={!!link && token === spare}>
      <div className="mt-4 grid gap-3 sm:max-w-[420px]">
        <div>
          <label htmlFor="agent-kid" className="mb-1.5 block text-[15px] font-semibold">על מי הדוח?</label>
          <select id="agent-kid" className={field} value={choice} onChange={(e) => { setPicked(e.target.value); setError(null) }}>
            {people.map((p) => <option key={p.id} value={p.id}>{words(p.child).name}</option>)}
            <option value={NEW}>ילד/ה חדש/ה</option>
          </select>
        </div>
        {choice === NEW && (
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="agent-name" className="mb-1.5 block text-[15px] font-semibold">שם הילד או הילדה</label>
              <input id="agent-name" className={field} value={fresh.name} onChange={set('name')} autoComplete="off" maxLength={60} />
            </div>
            <div>
              <label htmlFor="agent-gender" className="mb-1.5 block text-[15px] font-semibold">בן או בת</label>
              <select id="agent-gender" className={field} value={fresh.gender} onChange={set('gender')}><option value="m">בן</option><option value="f">בת</option></select>
            </div>
            <div>
              <label htmlFor="agent-age" className="mb-1.5 block text-[15px] font-semibold">גיל</label>
              <select id="agent-age" className={field} value={fresh.age} onChange={set('age')}>{ageOptions(fresh.age).map((a) => <option key={a} value={a}>{a}</option>)}</select>
            </div>
          </div>
        )}
      </div>
    </Card>
  )
}

// The card itself. Without `uploadLink` (no login) the agent sends the files to the parent, who uploads them.
function Card({ uploadLink = null, onSend = () => true, error, active = [], onCancel, replaces, children }) {
  const [weekly, setWeekly] = useState(false)
  const [copied, setCopied] = useState(null) // null | 'ok' | 'error'
  const [open, setOpen] = useState(false)
  const text = agentPrompt({ weekly, uploadLink })

  const copy = async (e) => {
    if (!onSend(e)) return
    const ok = await copyText(text)
    setCopied(ok ? 'ok' : 'error')
    if (!ok) setOpen(true) // show the text, so it can be copied by hand
  }

  return (
    <section aria-labelledby="agent-title" className="mb-7 rounded-[18px] border-2 border-[#dcd7fb] bg-[#faf9ff] p-4 sm:p-5">
      <h3 id="agent-title" className="text-[17px] font-extrabold">🤖 רוצים שסוכן ה-AI <bdi>Instinct</bdi> יוריד את הקבצים בשבילכם?</h3>
      <p className="mt-1 text-[15px] text-slate-600">הוא מדבר איתכם בעברית ומבקש את הקבצים מטיקטוק, מאינסטגרם ומיוטיוב. אתם מאשרים את הכניסה לחשבונות.</p>

      {children}

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="כל כמה זמן">
        {TIMES.map(([value, label]) => (
          <button key={label} type="button" aria-pressed={weekly === value} onClick={() => { setWeekly(value); setCopied(null) }}
            className={`min-h-[44px] cursor-pointer rounded-full border-2 px-4 text-[15px] font-bold ${weekly === value ? 'border-ind bg-[#eef2ff] text-ind' : 'border-line bg-white'}`}>
            {label}
          </button>
        ))}
      </div>

      <a href={whatsappLink(text)} target="_blank" rel="noopener noreferrer" onClick={onSend} onAuxClick={onSend}
        className="mt-3 flex min-h-[56px] items-center justify-between gap-3 rounded-[14px] border-2 border-ind bg-ind px-4 py-2.5 font-extrabold text-white hover:bg-ind-dark sm:max-w-[420px]">
        <span>פותחים את <bdi>{AGENT.name}</bdi> בוואטסאפ</span>
        <span aria-hidden="true">↗</span>
      </a>
      {error && <p role="alert" className="mt-3 text-[15px] font-bold text-[#b91c1c]">{error}</p>}
      <p className="mt-3 text-[15px] text-slate-600">{uploadLink
        ? 'ההודעה כבר כתובה, רק לוחצים על שליחה. אחרי שתאשרו את הכניסה לחשבונות, הדוח יופיע כאן לבד.'
        : 'ההודעה כבר כתובה, רק לוחצים על שליחה.'}</p>
      {replaces && <p className="mt-1 text-[14px] text-slate-600">הקישור הקודם נוצר במכשיר אחר. שליחה מכאן תיצור קישור חדש, והקודם יפסיק לעבוד.</p>}

      <p className="mt-1 text-[14px] text-slate-600">
        בלי וואטסאפ? <button type="button" onClick={copy} className="cursor-pointer py-1 font-bold text-ind underline">מעתיקים את ההודעה</button> ומדביקים אותה <a href={AGENT.url} target="_blank" rel="noopener noreferrer" className="font-bold text-ind underline">באפליקציה של <bdi>{AGENT.name}</bdi></a>.
      </p>
      <p role="status" className={`text-[14px] font-bold ${copied === 'ok' ? 'text-[#047857]' : 'text-[#b91c1c]'}`}>
        {copied === 'ok' ? '✓ ההודעה הועתקה.' : copied ? 'ההעתקה לא הצליחה. מסמנים את ההודעה כאן למטה ומעתיקים ידנית.' : ''}
      </p>
      <p className="mt-1 text-[14px] text-slate-600">עוד אין לכם Instinct? כרגע מצטרפים בהזמנה ממי שכבר משתמש, או דרך רשימת ההמתנה באתר. מגיל 18.</p>
      {weekly && <p className="mt-1 text-[14px] text-slate-600">{uploadLink
        ? 'הסוכן יבקש מכם להיכנס שוב לחשבון אם צריך.'
        : 'הסוכן יבקש מכם להיכנס שוב לחשבון אם צריך, ואת הקובץ מעלים לכאן בעצמכם.'}</p>}

      {active.length > 0 && (
        <ul className="mt-3 grid gap-2">
          {active.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-[#dcd7fb] bg-white px-3.5 py-2 text-[15px]">
              <span><bdi>{AGENT.name}</bdi> יכול להעלות דוחות עבור <bdi className="font-bold">{a.name}</bdi> עד {a.until}</span>
              <button type="button" onClick={() => onCancel(a.id)} aria-label={`ביטול הגישה עבור ${a.name}`} className="min-h-[40px] cursor-pointer font-bold text-[#b91c1c] underline">ביטול הגישה</button>
            </li>
          ))}
        </ul>
      )}

      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-2">
        <summary className="cursor-pointer py-1.5 text-[14px] font-bold text-ind">מה כתוב בהודעה?</summary>
        <div tabIndex={0} role="region" aria-label="ההודעה לסוכן" className="mt-1.5 max-h-[260px] overflow-y-auto rounded-xl border border-line bg-white p-3.5 text-[14px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{text}</div>
      </details>

      <p className="mt-2 border-t border-[#e6e2fa] pt-3 text-[13px] text-slate-600">
        🔒 הסוכן הוא שירות חיצוני ולא חלק מ-FeedBack. תהיה לו גישה לחשבון של הילד/ה ולקבצים, והוא שומר את פרטי הכניסה אצלו. ממלאים סיסמה רק בקישור המאובטח שלו, לא בצ׳אט.
        {uploadLink && <> הוא מקבל קישור סודי שמאפשר רק להוסיף דוח לילד/ה, בלי לראות דוחות ובלי הסיסמה שלכם ל-FeedBack. ההודעות שבקבצים נשלחות לבדיקת AI (OpenAI), בלי שמות השולחים.</>}
      </p>
    </section>
  )
}
