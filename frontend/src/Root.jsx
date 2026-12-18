import { useEffect, useRef, useState } from 'react'
import App from './App'
import { AccountContext } from './lib/account'
import { Button, Header, Page } from './components/ui'
import { loadCloudKids, syncCloudKids } from './lib/cloudKids'
import { supabase } from './lib/supabase'
import Login from './screens/Login'

// Without Supabase keys: the app as before (no login, kept in this browser).
// With them: the parent logs in first, and their children and reports load from and save to Supabase.
export default function Root() {
  return supabase ? <WithLogin /> : <App />
}

function Message({ children, onRetry }) {
  return (
    <>
      <Header />
      <Page><main className="py-16 text-center text-sub" dir="rtl"><p className="mb-4">{children}</p>{onRetry && <Button onClick={onRetry}>לנסות שוב</Button>}</main></Page>
    </>
  )
}

function WithLogin() {
  const [session, setSession] = useState(undefined) // undefined = still checking
  const [data, setData] = useState(null) // { kids, activeId } once loaded
  const [error, setError] = useState(null)
  const [saveError, setSaveError] = useState(false)
  const last = useRef([]) // the children as last saved, to save only what changed
  const userId = session?.user?.id

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  // load this parent's children when they log in (by user id, so a token refresh does not reload)
  const load = () => loadCloudKids().then((d) => { last.current = d.kids; setError(null); setData({ ...d, userId }) }).catch(setError)
  useEffect(() => { if (userId) load() }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps -- load once per parent

  if (session === undefined) return null
  if (!session) return <Login />
  if (error) return <Message onRetry={load}>לא הצלחנו לטעון את הדוחות מהחשבון. האם השרת רץ? (node server.js)</Message>
  if (data?.userId !== userId) return <Message>טוענים את הדוחות…</Message>

  const persist = (kids, activeId) => {
    const before = last.current
    last.current = kids
    syncCloudKids(before, kids, activeId).then(() => setSaveError(false)).catch((e) => { console.error(e); setSaveError(true) })
  }
  // the name from Google (SSO) when there is one, otherwise the email
  const meta = session.user.user_metadata || {}
  const account = { name: meta.full_name || meta.name || session.user.email, email: session.user.email, onSignOut: () => supabase.auth.signOut() }

  return (
    <AccountContext.Provider value={account}>
      {saveError && <p role="alert" dir="rtl" className="bg-[#fef2f2] px-4 py-2 text-center text-[14px] text-risk">לא הצלחנו לשמור את השינוי האחרון בחשבון. בדקו את החיבור לאינטרנט.</p>}
      <App key={userId} initial={{ kids: data.kids, activeId: data.activeId }} persist={persist} />
    </AccountContext.Provider>
  )
}
