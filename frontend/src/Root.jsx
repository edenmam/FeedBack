import { useEffect, useRef, useState } from 'react'
import App from './App'
import { AccountContext } from './lib/account'
import { Button, Header, Page } from './components/ui'
import { cloudKidsChanged, loadCloudKids, newReportFor, syncCloudKids } from './lib/cloudKids'
import { agentLinkFrom } from './lib/agentLink'
import { supabase } from './lib/supabase'
import AgentUpload from './screens/AgentUpload'
import Login from './screens/Login'

// Without Supabase keys: the app as before (no login, kept in this browser).
// With them: the parent logs in first, and their children and reports load from and save to Supabase.
// The secret link of the parent's AI agent (#agent=...) opens its own page, before any login.
export default function Root() {
  const [agent, setAgent] = useState(() => agentLinkFrom(location.hash))
  useEffect(() => {
    const read = () => setAgent(agentLinkFrom(location.hash)) // a link opened in a tab that already has the app
    addEventListener('hashchange', read)
    return () => removeEventListener('hashchange', read)
  }, [])
  if (agent) return <AgentUpload key={agent.token} token={supabase && agent.token} />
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
  const [arrived, setArrived] = useState(null) // { kids, newFor }: the children again, after the AI agent added a report
  const last = useRef([]) // the children as last saved, to save only what changed
  const saving = useRef(0) // saves on their way
  const userId = session?.user?.id

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  // load this parent's children when they log in (by user id, so a token refresh does not reload)
  const load = () => loadCloudKids().then((d) => { last.current = d.kids; setError(null); setData({ ...d, userId }) }).catch(setError)
  useEffect(() => { if (userId) load() }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps -- load once per parent

  // The AI agent adds reports from its own browser: look for them whenever the parent comes back to this page
  const loaded = !!userId && data?.userId === userId
  useEffect(() => {
    if (!loaded) return
    let busy = false
    const look = async () => {
      if (document.hidden || busy || saving.current) return
      busy = true
      const before = last.current
      try {
        if (!await cloudKidsChanged(before)) return
        const { kids } = await loadCloudKids()
        if (last.current !== before || saving.current) return // the parent changed something meanwhile: next time
        last.current = kids // these are already saved
        setArrived({ kids, newFor: newReportFor(before, kids) })
      } catch (e) {
        console.warn('Could not look for new reports:', e.message)
      } finally {
        busy = false
      }
    }
    const timer = setInterval(look, 60000) // the page may also just stay open
    document.addEventListener('visibilitychange', look)
    addEventListener('focus', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); removeEventListener('focus', look) }
  }, [loaded, userId])

  if (session === undefined) return null
  if (!session) return <Login />
  if (error) return <Message onRetry={load}>לא הצלחנו לטעון את הדוחות מהחשבון. האם השרת רץ? (node server.js)</Message>
  if (data?.userId !== userId) return <Message>טוענים את הדוחות…</Message>

  const persist = (kids, activeId) => {
    const before = last.current
    last.current = kids
    saving.current++
    syncCloudKids(before, kids, activeId).then(() => setSaveError(false)).catch((e) => { console.error(e); setSaveError(true) })
      .finally(() => { saving.current-- })
  }
  // the name from Google (SSO) when there is one, otherwise the email
  const meta = session.user.user_metadata || {}
  const account = { id: userId, name: meta.full_name || meta.name || session.user.email, email: session.user.email, onSignOut: () => supabase.auth.signOut() }

  return (
    <AccountContext.Provider value={account}>
      {saveError && <p role="alert" dir="rtl" className="bg-[#fef2f2] px-4 py-2 text-center text-[14px] text-risk">לא הצלחנו לשמור את השינוי האחרון בחשבון. בדקו את החיבור לאינטרנט.</p>}
      <App key={userId} initial={{ kids: data.kids, activeId: data.activeId }} persist={persist} arrived={arrived} />
    </AccountContext.Provider>
  )
}
