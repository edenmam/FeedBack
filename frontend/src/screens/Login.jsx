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

// Log in or open an account with Google (SSO) or with email and password (Supabase Auth). Two-step login comes later.
// The two are separate screens: sign-up has its own title, text and a confirm-password field.
export default function Login() {
  const [mode, setMode] = useState('in') // 'in' = log in, 'up' = new account
  return mode === 'in'
    ? <SignIn onSwitch={() => setMode('up')} />
    : <SignUp onSwitch={() => setMode('in')} />
}

// SSO: log in or sign up with a Google account (Supabase → Authentication → Providers → Google must be on)
async function google(setNote) {
  setNote(null)
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin } })
  if (error) setNote({ bad: true, text: /not enabled|unsupported provider/i.test(error.message) ? 'הכניסה עם Google עוד לא הופעלה.' : say(error) })
}

function SignIn({ onSwitch }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null) // { bad: boolean, text }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setNote(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setNote({ bad: true, text: say(error) })
    // on success the session changes and the app opens by itself
  }

  return (
    <Shell kicker="דוח להורים" title="כניסה" lead="הדוחות של הילדים נשמרים בחשבון שלכם, כך שאפשר לראות אותם מכל מכשיר.">
      <GoogleButton label="כניסה עם Google" onClick={() => google(setNote)} />
      <Divider text="או עם אימייל" />
      <form onSubmit={submit} className={card}>
        <Field id="email" label="אימייל" type="email" autoComplete="email" value={email} onChange={setEmail} />
        <Field id="password" label="סיסמה" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
        <Note note={note} />
        <Button type="submit" disabled={busy}>{busy ? 'רגע…' : 'כניסה'}</Button>
      </form>
      <Switch text="אין לכם חשבון עדיין?" action="פתיחת חשבון חדש" onClick={onSwitch} />
    </Shell>
  )
}

function SignUp({ onSwitch }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  const mismatch = confirm.length > 0 && confirm !== password

  const submit = async (e) => {
    e.preventDefault()
    setNote(null)
    if (password !== confirm) return setNote({ bad: true, text: 'הסיסמאות לא זהות. הקלידו את אותה סיסמה פעמיים.' })
    setBusy(true)
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password })
    setBusy(false)
    if (error) return setNote({ bad: true, text: say(error) })
    // with email confirmation on, a new account has no session yet: the parent confirms by email first
    if (!data.session) setNote({ bad: false, text: 'שלחנו לכם אימייל עם קישור לאישור החשבון. אחרי האישור מתחברים כאן.' })
    // otherwise the session changes and the app opens by itself
  }

  return (
    <Shell kicker="חשבון חדש" title="פתיחת חשבון" lead="פותחים חשבון פעם אחת, ואז הדוחות של כל הילדים נשמרים בו ונגישים מכל מכשיר.">
      <GoogleButton label="הרשמה עם Google" onClick={() => google(setNote)} />
      <Divider text="או הרשמה עם אימייל" />
      <form onSubmit={submit} className={card}>
        <Field id="email" label="אימייל" type="email" autoComplete="email" value={email} onChange={setEmail} />
        <Field id="password" label="סיסמה" hint="לפחות 6 תווים" type="password" autoComplete="new-password" minLength={6} value={password} onChange={setPassword} />
        <Field id="confirm" label="אימות סיסמה" hint="הקלידו שוב את אותה סיסמה" type="password" autoComplete="new-password" minLength={6}
          value={confirm} onChange={setConfirm} invalid={mismatch} />
        {mismatch && !note && <p className="text-[14px] text-risk">הסיסמאות לא זהות.</p>}
        <Note note={note} />
        <Button type="submit" disabled={busy}>{busy ? 'רגע…' : 'יצירת החשבון'}</Button>
      </form>
      <Switch text="כבר יש לכם חשבון?" action="כניסה" onClick={onSwitch} />
    </Shell>
  )
}

const card = 'flex flex-col gap-4 rounded-[22px] border border-line bg-white p-5 shadow-[0_10px_30px_rgba(17,24,39,.05)] sm:p-7'

function Shell({ kicker, title, lead, children }) {
  return (
    <>
      <Header />
      <Page>
        <main className="mx-auto max-w-[440px] py-10 pb-16" dir="rtl">
          <Kicker>{kicker}</Kicker>
          <Title>{title}</Title>
          <Lead>{lead}</Lead>
          {children}
        </main>
      </Page>
    </>
  )
}

function Field({ id, label, hint, onChange, invalid, ...input }) {
  return (
    <div>
      <label className="mb-1.5 block text-[15px] font-semibold" htmlFor={id}>{label}</label>
      {hint && <p className="-mt-1 mb-1.5 text-[13px] text-sub">{hint}</p>}
      <input id={id} dir="ltr" required aria-invalid={invalid || undefined}
        className={`${field} ${invalid ? 'border-risk focus:border-risk' : ''}`}
        onChange={(e) => onChange(e.target.value)} {...input} />
    </div>
  )
}

function Note({ note }) {
  if (!note) return null
  return <p role={note.bad ? 'alert' : 'status'} className={`text-[15px] ${note.bad ? 'text-risk' : 'text-ok'}`}>{note.text}</p>
}

function Divider({ text }) {
  return <div className="mb-4 flex items-center gap-3 text-[13px] text-sub"><span className="h-px flex-1 bg-line" />{text}<span className="h-px flex-1 bg-line" /></div>
}

function Switch({ text, action, onClick }) {
  return (
    <p className="mt-5 text-center text-[15px] text-sub">
      {text}{' '}
      <button type="button" className="font-bold text-ind underline" onClick={onClick}>{action}</button>
    </p>
  )
}

function GoogleButton({ label, onClick }) {
  return (
    <button type="button" onClick={onClick}
      className="mb-4 flex min-h-[52px] w-full items-center justify-center gap-3 rounded-full border-2 border-line bg-white text-[17px] font-bold text-ink transition hover:border-ind">
      <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      {label}
    </button>
  )
}
