import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { Button, Header, Kicker, Lead, Page, Title } from '../components/ui'

const field = 'min-h-[50px] w-full rounded-xl border-2 border-line bg-white px-3.5 text-base focus:border-ind focus:outline-none'

// Supabase's English errors, in the app's words
function say(error) {
  const m = error?.message || ''
  if (/invalid login credentials/i.test(m)) return 'האימייל או הסיסמה לא נכונים.'
  if (/already registered/i.test(m)) return 'כבר יש חשבון עם האימייל הזה. אפשר להתחבר.'
  if (/password should be at least/i.test(m)) return 'הסיסמה צריכה להיות באורך 6 תווים לפחות.'
  if (/email not confirmed/i.test(m)) return 'צריך לאשר את האימייל: שלחנו קישור לתיבת הדואר.'
  if (/rate limit/i.test(m)) return 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.'
  return 'משהו השתבש. נסו שוב.'
}

// Log in or open an account with email and password (Supabase Auth). SSO and two-step login come later.
export default function Login() {
  const [mode, setMode] = useState('in') // 'in' = log in, 'up' = new account
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null) // { bad: boolean, text }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setNote(null)
    const creds = { email: email.trim(), password }
    const { data, error } = mode === 'in'
      ? await supabase.auth.signInWithPassword(creds)
      : await supabase.auth.signUp(creds)
    setBusy(false)
    if (error) return setNote({ bad: true, text: say(error) })
    // with email confirmation on, a new account has no session yet: the parent confirms by email first
    if (mode === 'up' && !data.session) setNote({ bad: false, text: 'שלחנו לכם אימייל עם קישור לאישור החשבון. אחרי האישור מתחברים כאן.' })
    // on success the session changes and the app opens by itself
  }

  return (
    <>
      <Header />
      <Page>
        <main className="mx-auto max-w-[440px] py-10 pb-16" dir="rtl">
          <Kicker>דוח להורים</Kicker>
          <Title>{mode === 'in' ? 'כניסה' : 'פתיחת חשבון'}</Title>
          <Lead>הדוחות של הילדים נשמרים בחשבון שלכם, כך שאפשר לראות אותם מכל מכשיר.</Lead>

          <form onSubmit={submit} className="flex flex-col gap-4 rounded-[22px] border border-line bg-white p-5 shadow-[0_10px_30px_rgba(17,24,39,.05)] sm:p-7">
            <div>
              <label className="mb-1.5 block text-[15px] font-semibold" htmlFor="email">אימייל</label>
              <input id="email" type="email" dir="ltr" required autoComplete="email" className={field}
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="mb-1.5 block text-[15px] font-semibold" htmlFor="password">סיסמה</label>
              <input id="password" type="password" dir="ltr" required minLength={6} className={field}
                autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
                value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            {note && <p role={note.bad ? 'alert' : 'status'} className={`text-[15px] ${note.bad ? 'text-risk' : 'text-ok'}`}>{note.text}</p>}
            <Button type="submit" disabled={busy}>{busy ? 'רגע…' : mode === 'in' ? 'כניסה' : 'פתיחת חשבון'}</Button>
          </form>

          <p className="mt-5 text-center text-[15px] text-sub">
            {mode === 'in' ? 'אין לכם חשבון עדיין?' : 'כבר יש לכם חשבון?'}{' '}
            <button type="button" className="font-bold text-ind underline" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setNote(null) }}>
              {mode === 'in' ? 'פתיחת חשבון' : 'כניסה'}
            </button>
          </p>
        </main>
      </Page>
    </>
  )
}
