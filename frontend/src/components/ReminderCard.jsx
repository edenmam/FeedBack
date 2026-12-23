import { useContext, useEffect, useState } from 'react'
import { AccountContext } from '../lib/account'
import { supabase } from '../lib/supabase'
import { Button, CardTitle } from './ui'

const ERRORS = {
  401: 'צריך להתחבר מחדש כדי לנהל את התזכורת.',
  404: 'לא נמצאה כתובת אימייל בחשבון.',
}

async function call(path, options = {}) {
  const { data } = await supabase.auth.getSession()
  const res = await fetch(path, {
    ...options,
    headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}`, 'Content-Type': 'application/json' },
  })
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status })
  return res.json()
}

const day = (iso) => new Date(iso).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })

function Row({ label, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line py-3.5">
      <span className="font-bold">{label}</span>
      {children}
    </div>
  )
}

export default function ReminderCard() {
  const email = useContext(AccountContext)?.email
  const [settings, setSettings] = useState(null)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState(null)
  const [preview, setPreview] = useState(null)

  const run = async (kind, request, failed) => {
    setBusy(kind)
    setNote(null)
    setPreview(null)
    try {
      const result = await request()
      setSettings(result)
      return result
    } catch (e) {
      setNote({ bad: true, text: ERRORS[e.status] ?? failed })
      return null
    } finally {
      setBusy('')
    }
  }

  const load = () => run('load', () => call('/api/reminders'), 'לא הצלחנו לטעון את התזכורת.')

  useEffect(() => {
    if (email) load()
  }, [email])

  const toggle = () =>
    run('toggle', () => call('/api/reminders', { method: 'PUT', body: JSON.stringify({ enabled: !settings.enabled }) }), 'השינוי לא נשמר. נסו שוב.')

  const send = async () => {
    const result = await run('send', () => call('/api/reminders/send', { method: 'POST' }), 'המייל לא נשלח. נסו שוב בעוד כמה דקות.')
    if (!result) return
    setPreview(result.preview ?? null)
    setNote({ text: result.sent ? 'התזכורת נשלחה. כדאי לבדוק את תיבת הדואר.' : 'מצב הדגמה: המייל לא נשלח. כך הוא ייראה:' })
  }

  return (
    <section className="card mt-8" dir="rtl" aria-busy={!!busy}>
      <CardTitle title="תזכורת שבועית במייל" sub="תזכורת להוריד קובץ חדש מהאפליקציה ולהעלות אותו, כדי שהדוח יישאר מעודכן." />

      {!email && <p className="mt-3 text-[15px] text-sub">התזכורת זמינה אחרי כניסה לחשבון.</p>}

      {email && settings && (
        <div className="mt-4">
          <Row label="נשלחת אל"><bdi dir="ltr" className="break-all text-sub">{settings.email}</bdi></Row>
          <Row label="תזכורת פעילה">
            <button type="button" role="switch" aria-checked={settings.enabled} aria-label="תזכורת שבועית במייל" disabled={!!busy} onClick={toggle}
              className="grid min-h-11 cursor-pointer place-items-center rounded-full disabled:opacity-60">
              <span className={`flex h-7 w-12 items-center rounded-full p-1 transition ${settings.enabled ? 'justify-end bg-ind' : 'justify-start bg-slate-400'}`}>
                <span className="size-5 rounded-full bg-white shadow" />
              </span>
            </button>
          </Row>
          <Row label="התזכורת הבאה"><span className="text-sub">{settings.nextReminderAt ? day(settings.nextReminderAt) : 'התזכורת כבויה'}</span></Row>
          {settings.lastSentAt && <Row label="נשלחה לאחרונה"><span className="text-sub">{day(settings.lastSentAt)}</span></Row>}
          <Button variant="ghost" onClick={send} disabled={!!busy} className="mt-3 w-full sm:w-auto">{busy === 'send' ? 'שולחים…' : 'שליחת תזכורת עכשיו'}</Button>
        </div>
      )}

      {email && !settings && busy === 'load' && <p className="mt-3 text-[15px] text-sub">טוענים…</p>}
      {note && <p role={note.bad ? 'alert' : 'status'} className={`mt-4 text-[15px] font-bold ${note.bad ? 'text-[#b91c1c]' : 'text-ind'}`}>{note.text}</p>}
      {email && !settings && !busy && <Button variant="ghost" onClick={load} className="mt-3 w-full sm:w-auto">לנסות שוב</Button>}

      {preview && (
        <div className="mt-3 overflow-hidden rounded-xl border border-line">
          <p className="border-b border-line px-3.5 py-2.5 text-[14px]"><b>נושא:</b> {preview.subject}</p>
          <iframe title="תצוגה מקדימה של המייל" sandbox="" srcDoc={preview.html} className="block h-[430px] w-full" />
        </div>
      )}
    </section>
  )
}
