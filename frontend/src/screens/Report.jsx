import { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Button, CardTitle, Header, Kicker, Lead, Page, Title } from '../components/ui'
import Gauge from '../components/charts/Gauge'
import Ring from '../components/charts/Ring'
import TopicDonut from '../components/charts/TopicDonut'
import TrafficBar from '../components/charts/TrafficBar'
import SearchBubbles from '../components/charts/SearchBubbles'
import RiskMeter from '../components/charts/RiskMeter'
import MinutesPerDay from '../components/charts/MinutesPerDay'
import HoursBar from '../components/charts/HoursBar'
import WeeksChart from '../components/charts/WeeksChart'
import CompareCard from '../components/CompareCard'
import EmptyState from '../components/EmptyState'
import TopicRow from '../components/TopicRow'
import { childAge } from '../lib/age'
import RiskCard from '../components/RiskCard'
import KidMenu from '../components/KidMenu'
import ReminderDialog from '../components/ReminderDialog'
import { AccountContext } from '../lib/account'
import { APPS, LEVEL_ORDER, PERIODS, colorTopics, fmtDate, level, levelSplit, words } from '../lib/report'
import { trendsOf } from '../lib/parsers'
import { weeklyTip } from '../lib/weeklyTip'

// the buttons at the top of the report: about as tall as the weekly / monthly switch next to them
const SMALL = '!min-h-10 !gap-1 !border !px-2.5 !text-[14px] sm:!px-4'

const scoreWord = (s) => (s >= 70 ? ['טוב', '#10b981'] : s >= 45 ? ['בינוני', '#d97706'] : ['נמוך', '#ef4444'])

function Section({ kicker, title, lead, children, as = 'h2' }) {
  return (
    <section className="pt-8">
      <Page wide>
        {(kicker || title || lead) && (
          // kept on the same PDF page as the content under it
          <div className="keep-with-next">
            {kicker && <Kicker>{kicker}</Kicker>}
            {title && <Title as={as}>{title}</Title>}
            {lead && <Lead>{lead}</Lead>}
          </div>
        )}
        {children}
      </Page>
    </section>
  )
}

// true on screens wide enough for two topic columns
function useWide(query = '(min-width: 768px)') {
  const [wide, setWide] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const m = matchMedia(query)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [query])
  return wide
}

// Weekly / monthly switch. The sample report only has one week.
function PeriodSwitch({ period, onPeriod, canMonth }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <div role="radiogroup" aria-label="תקופת הדוח" className="inline-flex rounded-full border border-line bg-soft p-1">
        {Object.entries(PERIODS).map(([key, p]) => {
          const off = key === 'month' && !canMonth
          return (
            <button key={key} type="button" role="radio" aria-checked={period === key} disabled={off} onClick={() => onPeriod(key)}
              className={`rounded-full px-4 py-1.5 text-[15px] font-bold transition ${period === key ? 'bg-ind text-white shadow-sm' : off ? 'cursor-not-allowed text-[#b6b9c6]' : 'text-sub hover:text-ink'}`}>
              דוח {p.label}
            </button>
          )
        })}
      </div>
      {!canMonth && <span className="text-sm text-sub">לדוח חודשי מעלים קובץ אמיתי מהאפליקציה.</span>}
    </div>
  )
}

export default function Report({ kid, kids, period, onPeriod, onPick, onAddKid, onEdit, onRemove, onNew, onHelp }) {
  const isSample = !kid.fromFile
  const r = kid.reports?.[period] || kid.reports?.week
  const P = PERIODS[r?.period || period]
  const [opened, setOpened] = useState(null) // names of open topics; null = the default (first risky topic open)
  const wide = useWide()
  const [copied, setCopied] = useState(false)
  const loggedIn = !!useContext(AccountContext) // the email reminder needs an account
  const [reminder, setReminder] = useState(false) // the reminder window is open
  const topics = useMemo(() => colorTopics(r?.topics, !!r?.contentBreakdown), [r])
  const sorted = useMemo(() => [...topics].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.percent - a.percent), [topics])
  const firstRisky = sorted.find((t) => t.level === 'red')?.name
  const split = useMemo(() => r?.contentBreakdown ?? levelSplit(topics), [r, topics]) // the server's exact shares; older reports have none
  // Clicking a slice or a legend line opens that topic and closes every other one.
  // Stable function, so the donut card never re-renders when it is clicked.
  const pickTopic = useCallback((i) => {
    const name = topics[i]?.name
    if (!name) return
    setOpened(new Set([name]))
    document.getElementById(`topic-${name}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [topics])

  const menu = <KidMenu kid={kid} kids={kids} onPick={onPick} onAdd={onAddKid} onEdit={onEdit} onRemove={onRemove} />
  if (!r) return (
    <><Header>{menu}</Header><div className="py-16 text-center"><p className="mb-3">לא מצאנו את הדוח הזה.</p>
      <button type="button" className="font-bold text-ind underline" onClick={onNew}>להעלות קובץ חדש</button></div></>
  )

  const w = words(r.child)
  const tip = weeklyTip(childAge(kid.child) || 9)
  const trends = trendsOf(kid.history || []) // a few weeks only, cheap enough to count on every render
  const pat = r?.patterns // only reports built from a file have patterns
  const st = r.stats || {}
  // the parent's own limit and words to follow (settings screen) win over the export's
  const limit = kid.prefs?.limitMin ?? r.settings?.screenTimeLimitMin ?? null
  const follow = (kid.prefs?.words || []).map((x) => x.toLowerCase())
  const searches = (r.searches || []).map((s) =>
    (!s.level || s.level === 'green') && follow.some((x) => s.text.toLowerCase().includes(x)) ? { ...s, level: 'yellow' } : s)
  const hours = (st.minutes || 0) / 60
  const noVideos = !st.videos // e.g. a file with only messages, or one downloaded without the viewing history
  const days = st.daily?.length || 7
  const goal = limit ? (limit * days) / 60 : null
  const suspicious = (r.alerts || []).filter((a) => a.type === 'message' && a.level === 'red').length
  const [sw, sc] = scoreWord(r.safetyScore ?? 0)
  const readable = topics.length > 0 && r.basis?.readableOnly // the videos have no titles in this export, so no topic holds them
  // why there are no topics, when there are none
  const noTopics = r.ai === 'read' && r.basis?.items ? 'ה-AI קרא את התוכן, אבל לא החזיר חלוקה לנושאים הפעם. אפשר להעלות את הקובץ שוב.'
    : r.ai === 'read' ? 'בקובץ לא נמצא מספיק תוכן קריא לחלוקה לנושאים.'
    : r.ai === 'sent' ? 'בדיקת ה-AI לא הייתה זמינה הפעם, ולכן אין חלוקה לנושאים.'
      : r.fromFile && r.ai === null ? 'בקובץ הזה אין כותרות או טקסט שאפשר לחלק לנושאים.'
        : 'הסרטונים לא מחולקים כרגע לנושאים.'
  const maxPct = Math.max(1, ...topics.map((t) => t.percent))
  const risks = [...(r.alerts || [])].filter((a) => a.level !== 'green')
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])// the analysis sends up to 4, or more when they are red

  const stats = [
    { v: hours.toFixed(1), k: 'שעות צפייה', sub: goal ? `${hours > goal ? 'מעל היעד' : 'מתחת ליעד'} של ${goal.toFixed(1)} שעות` : P.inThe, share: goal ? hours / goal : hours / (2 * days), color: goal && hours > goal ? '#ef4444' : '#6366f1' },
    topics.length
      ? { v: `${split.green}%`, k: 'תוכן תקין', sub: `מסומן ירוק${readable ? ', מהתכנים הקריאים' : ''}`, share: split.green / 100, color: '#10b981' }
      : { v: '–', k: 'תוכן תקין', sub: 'אין כרגע חלוקה לנושאים', share: 0, color: '#10b981' },
    { v: `${st.nightPercent ?? 0}%`, k: 'צפייה בלילה', sub: 'מכל הצפייה', share: (st.nightPercent ?? 0) / 100, color: (st.nightPercent ?? 0) >= 10 ? '#ef4444' : '#6366f1' },
    { v: suspicious, k: suspicious === 1 ? 'הודעה חשודה' : 'הודעות חשודות', sub: st.messages ? `מתוך ${st.messages} הודעות` : '', share: st.messages ? suspicious / st.messages : suspicious ? 0.1 : 0, color: suspicious ? '#ef4444' : '#10b981' },
  ]

  // Share with the other parent (#40): a short text summary only, never the export file
  const share = async () => {
    const text = [
      `הדוח ה${P.label} של ${w.name}${r.range ? ` (${fmtDate(r.range.from)} – ${fmtDate(r.range.to)})` : ''}`,
      `• ${hours.toFixed(1)} שעות צפייה${goal ? `, ${hours > goal ? 'מעל ה' : 'מתחת ל'}יעד של ${goal.toFixed(1)}` : ''}`,
      `• ציון בטיחות: ${r.safetyScore ?? '-'} מתוך 100`,
      ...(risks.length ? ['מה כדאי לבדוק:', ...risks.map((a) => `• ${a.title}`)] : ['לא נמצא משהו מדאיג.']),
      'נשלח מ-FeedBack',
    ].join('\n')
    if (navigator.share) return navigator.share({ title: 'FeedBack', text }).catch(() => {})
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
    }
  }

  const openSet = opened ?? new Set(firstRisky ? [firstRisky] : [])
  const setOpen = (name, on) => {
    const next = new Set(openSet)
    if (on) next.add(name)
    else next.delete(name)
    setOpened(next)
  }
  // Two independent columns on wide screens, so opening a topic never moves the other column
  const row = (t) => (
    <TopicRow key={t.name} topic={t} max={maxPct} open={openSet.has(t.name)} onToggle={(o) => o !== openSet.has(t.name) && setOpen(t.name, o)} />
  )
  const columns = wide ? [sorted.filter((_, i) => i % 2 === 0), sorted.filter((_, i) => i % 2 === 1)] : [sorted]

  return (
    <>
      <Header>
        <div className="flex items-center gap-4">
          <span className="hidden text-end md:block print:block">
            <b className="block text-ink">דוח {P.label}{r.child?.age ? ` · ${w.kid} ${r.child.age}` : ''}</b>
            {r.range ? `${fmtDate(r.range.from)} – ${fmtDate(r.range.to)}` : ''} · {APPS[r.platform] || 'טיקטוק'}{isSample ? ' · נתונים לדוגמה' : ''}
          </span>
          <div className="no-print">{menu}</div>
        </div>
      </Header>

      <main>
        <Page wide>
          <div className="no-print mt-6 flex flex-wrap items-center justify-between gap-3">
            <PeriodSwitch period={period} onPeriod={onPeriod} canMonth={!!kid.reports?.month} />
            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              <Button variant="ghost" className={SMALL} onClick={share}>📤 שיתוף</Button>
              <Button variant="ghost" className={SMALL} onClick={() => window.print()}>📄 שמירה כ-PDF</Button>
              {loggedIn && <Button variant="ghost" className={SMALL} aria-label="הזכירו לי: תזכורת שבועית במייל" aria-haspopup="dialog" onClick={() => setReminder(true)}>🔔 הזכירו לי</Button>}
            </div>
          </div>
          {loggedIn && <ReminderDialog open={reminder} onClose={() => setReminder(false)} />}
          {copied && <p role="status" className="no-print mt-2 text-sm font-bold text-ind">הסיכום הועתק. אפשר להדביק בהודעה להורה השני.</p>}
          {period === 'month' && days < 28 && (
            <p className="mt-2 text-sm text-sub">בקובץ הזה יש רק {days} ימים של צפייה. לדוח חודשי מלא מורידים מהאפליקציה לפחות חודש של נתונים.</p>
          )}
        </Page>
        {/* the content was sent to the AI check: say how it went. Nothing sent = no note. */}
        {r.fromFile && r.ai && (
          <Page wide>
            <div role="note" className="mt-6 flex items-start gap-2.5 rounded-[14px] border border-[#fde3b0] bg-[#fff8eb] px-4 py-3 text-[15px] text-[#7c4a03]">
              <span aria-hidden="true">ℹ️</span>
              <span>{r.ai === 'read' ? 'הדוח נבנה מהקובץ שהעליתם, והתוכן שלו נבדק גם בעזרת AI, בלי שמות השולחים.'
                : r.ai === 'part' ? 'הדוח נבנה מהקובץ שהעליתם. רק חלק מההודעות נבדקו גם בעזרת AI, בלי שמות השולחים.'
                  : 'הדוח נבנה מהקובץ שהעליתם. בדיקת התוכן בעזרת AI לא הייתה זמינה הפעם.'}</span>
            </div>
          </Page>
        )}
        {/* 1. the week at a glance */}
        <Section>
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="card flex flex-col items-center bg-gradient-to-b from-[#f5f7ff] to-white to-60% text-center lg:col-span-4">
              <CardTitle title={`ציון בטיחות ${P.this}`} />
              <Gauge value={r.safetyScore ?? 0} />
              <div className="mt-1 text-xl font-black" style={{ color: sc }}>{sw}</div>
              <p className="mt-1 text-[15px] text-slate-600">{r.summary}</p>
            </div>
            <div className="card lg:col-span-8">
              <CardTitle title={`${P.this} במספרים`} sub="כל עיגול מראה כמה מתוך היעד או מתוך כל הצפייה" />
              <div className="grid grid-cols-2 gap-x-4 gap-y-5 pt-2">
                {stats.map((s) => (
                  <div key={s.k} className="flex flex-col items-start gap-1.5 sm:flex-row sm:items-center sm:gap-3.5">
                    <Ring share={s.share} color={s.color} size={80} />
                    <div>
                      <b className="block text-[26px] font-black leading-tight tabular-nums">{s.v}</b>
                      <div className="font-medium">{s.k}</div>
                      <div className="text-[13px] text-sub">{s.sub}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {/* the AI's own words, apart from the summary and the numbers above, which are counted from the file */}
            {r.aiSummary && (
              <div className="card border-s-[6px] border-s-ind bg-ind-soft !p-5 sm:!p-7 lg:col-span-12">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-ind text-[22px] shadow-sm">✨</span>
                  <h3 className="text-[22px] font-black leading-tight sm:text-[24px]">סיכום ה-AI</h3>
                </div>
                <p className="mt-3.5 text-[19px] font-medium leading-relaxed text-ink sm:text-[21px]">{r.aiSummary}</p>
                <p className="mt-3 text-[13px] text-slate-600">נכתב על ידי AI ועלול לטעות. {topics.length ? 'גם החלוקה לנושאים היא הערכה של ה-AI. ' : ''}זמני הצפייה נספרו מהקובץ עצמו, בלי AI.</p>
              </div>
            )}
            {/* this period vs. the one before; reports saved before this feature have no `compare` at all: show nothing */}
            {r.compare !== undefined && <div className="lg:col-span-12"><CompareCard report={r} P={P} /></div>}
          </div>
        </Section>

        {/* 2. content: the main part */}
        <Section kicker={`התוכן שנצפה ${P.this}`} title={`במה ${w.name} ${w.watched} ${P.this}`} as="h1"
          lead={noVideos && !topics.length ? 'בקובץ הזה אין צפיות בסרטונים, ולכן אין כאן נושאים לפי רמזור.'
            : readable || (noVideos && topics.length) ? 'התכנים הקריאים בקובץ, לפי נושא ולפי רמזור. לוחצים על נושא כדי לקרוא למה הוא מסומן כך.'
              : `${st.videos.toLocaleString('en-US')} סרטונים${topics.length ? ', לפי נושא ולפי רמזור. לוחצים על נושא כדי לקרוא למה הוא מסומן כך' : ` ${P.this}`}.`}>
          {noVideos && !topics.length ? (
            <div className="card">
              <EmptyState size="lg" title={`לא מצאנו צפיות ${P.this}`} action="להעלות קובץ חדש" onAction={onNew}>
                אולי הקובץ ירד בלי היסטוריית הצפייה, או שבימים האלה לא היו צפיות.
                {(st.messages || searches.length) ? ` מה שכן מצאנו${st.messages ? `: ${st.messages} הודעות` : ''}${searches.length ? `${st.messages ? ' ו-' : ': '}${searches.length} חיפושים` : ''}, והם נבדקו בהמשך הדוח.` : ''}
              </EmptyState>
            </div>
          ) : (
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="card lg:col-span-7">
              <CardTitle title="חלוקה לפי נושאים" sub={topics.length ? `טבעת פנימית: נושא · טבעת חיצונית: רמזור${readable ? ' · מבוסס על התכנים הקריאים שנותחו, בלי סרטונים שאין להם כותרת בקובץ' : ''}` : ''} />
              {!topics.length ? (
                <EmptyState title="אין כרגע חלוקה לנושאים">
                  {noTopics}{searches.length ? ' את החיפושים עצמם אפשר לראות בכרטיס החיפושים.' : ''}
                </EmptyState>
              ) : (<>
              <div className="grid items-center gap-5 sm:grid-cols-2">
                <TopicDonut topics={topics} onPick={pickTopic}
                  {...(readable || noVideos ? { total: r.basis?.items, unit: 'תכנים קריאים' } : { total: st.videos, unit: 'סרטונים' })} />
                <ul className="grid gap-2.5 text-[15px]">
                  {topics.map((t, i) => (
                    <li key={t.name}>
                      <button type="button" onClick={() => pickTopic(i)} className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 text-start">
                        <i className="size-3 rounded" style={{ background: t.color }} />
                        <span>{t.name}{t.level === 'red' && <span className="ms-1 text-xs font-extrabold text-risk">● מסוכן</span>}</span>
                        <span className="font-extrabold tabular-nums">{t.percent}%</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-5"><TrafficBar split={split} /></div>
              </>)}
            </div>
            <div className="card lg:col-span-5">
              <CardTitle title={w.searched} sub={`בועה גדולה = חיפוש שחזר יותר פעמים · אדום = מסוכן${follow.length ? ' · כתום = מילה למעקב' : ''}`} />
              {searches.length ? <SearchBubbles searches={searches} />
                : <EmptyState shape="bubbles" title={`לא היו חיפושים ${P.this}`}>כשיהיו חיפושים בקובץ, נראה כאן מה חיפשו ואם משהו מדאיג.</EmptyState>}
            </div>
            <div className="grid items-start gap-2.5 md:grid-cols-2 lg:col-span-12">
              {columns.map((col, i) => <div key={i} className="flex flex-col gap-2.5">{col.map(row)}</div>)}
            </div>
          </div>
          )}
        </Section>

        {/* 3. risk */}
        <Section kicker="מסוכנות" title={`מה כדאי לבדוק ${P.this}`} lead="הדברים שמצאנו, מהדחוף ביותר.">
          {risks.length ? (
            <div className="grid gap-3.5 lg:grid-cols-2">{risks.map((a) => <RiskCard key={`${a.title}|${a.quote}`} alert={a} />)}</div>
          ) : <p className="text-sub">לא נמצא משהו מדאיג {P.this}.</p>}
          <div className="card mt-4">
            <CardTitle title="מד סיכון לפי תחום" sub="מירוק (בטוח) לאדום (כדאי לדבר)" />
            <RiskMeter areas={r.areas} />
          </div>
          {/* the section's call to action: one clear way to get help */}
          <div className="mt-6 flex justify-center">
            <Button variant="urgent" onClick={onHelp} className="w-full flex-col !gap-0 py-2.5 leading-tight sm:w-auto">
              <span className="text-[14px] font-bold opacity-90">משהו מדאיג?</span>
              <span>🆘 עזרה ומוקד 105</span>
            </Button>
          </div>
        </Section>

        {/* 4. when */}
        <Section kicker={`מתי ${w.watched}`} title="שעות וימים">
          <div className="mt-3 grid gap-4 lg:grid-cols-12">
            <div className="card lg:col-span-5">
              <CardTitle title={`באילו שעות ${w.name} ${w.watched}`} sub={`כמה סרטונים בכל שעה ביום, כל ${P.this} ביחד`} />
              {noVideos ? <EmptyState shape="bars" title="אין צפייה להציג" /> : <HoursBar hours={st.hours} />}
            </div>
            <div className="card lg:col-span-7">
              <CardTitle title="דקות צפייה לפי יום"
                sub={limit ? `סגול: בתוך ההגבלה · אדום: מעל ההגבלה · קו מקווקו: ההגבלה` : `דקות צפייה בכל יום ${P.inThe}`} />
              {noVideos ? <EmptyState shape="bars" title="אין דקות צפייה להציג" /> : <MinutesPerDay minutesPerDay={st.minutesPerDay} daily={st.daily} limit={limit} />}
            </div>
            {(kid.history?.length || 0) > 1 && (
              <div className="card lg:col-span-12">
                <CardTitle title="שעות צפייה לאורך השבועות" sub="כל עמודה היא שבוע שהעליתם · נשמר רק במכשיר הזה" />
                <WeeksChart history={kid.history} />
              </div>
            )}
          </div>
        </Section>

        {/* 5. patterns in the raw data and trends across saved weeks: counted on the device, no AI */}
        {(trends.length > 0 || pat) && (
          <Section kicker="דפוסים ומגמות" title="מה בולט לאורך זמן" lead="נספר מהקובץ ומהשבועות הקודמים ששמרתם, כאן במכשיר.">
            <div className="mt-3 grid gap-4 lg:grid-cols-12">
              {trends.length > 0 && (
                <div className="card lg:col-span-12">
                  <CardTitle title="מה השתנה לאורך השבועות" sub={`לפי ${kid.history.length} השבועות שהעליתם`} />
                  <ul className="mt-2 grid gap-2">
                    {trends.map((t) => (
                      <li key={t.text} className="flex items-start gap-2.5 text-[16px] leading-relaxed">
                        <span aria-hidden="true" className="mt-2 size-2.5 shrink-0 rounded-full" style={{ background: level(t.level).color }} />
                        <span><span className="sr-only">{level(t.level).label}: </span>{t.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {pat?.authors?.length > 0 && (
                <div className="card lg:col-span-4">
                  <CardTitle title={r.platform === 'instagram' ? 'החשבונות הכי נצפים' : 'הערוצים הכי נצפים'} sub="כמה סרטונים מכל אחד" />
                  <ol className="mt-2 grid gap-1.5">
                    {pat.authors.map((a) => (
                      <li key={a.name} className="flex justify-between gap-3 text-[15px]">
                        <bdi className={a.level === 'green' ? '' : 'font-bold text-[#b45309]'}>{a.name}{a.level === 'green' ? '' : ' · לשים לב'}</bdi>
                        <span className="text-sub">{a.count} ({a.percent}%)</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              {pat?.contacts?.length > 0 && (
                <div className="card lg:col-span-4">
                  <CardTitle title={`מי כתב ל${w.name} הכי הרבה`} sub="מספר ההודעות מכל אחד" />
                  <ol className="mt-2 grid gap-1.5">
                    {pat.contacts.map((c) => (
                      <li key={c.name} className="flex justify-between gap-3 text-[15px]"><bdi>{c.name}</bdi><span className="text-sub">{c.messages}</span></li>
                    ))}
                  </ol>
                </div>
              )}
              {pat?.longestSession && (
                <div className="card lg:col-span-4">
                  <CardTitle title="הרגלי צפייה" sub={`מתוך כל ${P.this}`} />
                  <ul className="mt-2 grid gap-2 text-[15px] leading-relaxed">
                    <li>הרצף הכי ארוך: <b>{pat.longestSession.minutes} דקות</b> ({pat.longestSession.videos} סרטונים בלי הפסקה), ב{fmtDate(pat.longestSession.start.slice(0, 10))}.</li>
                    {pat.busiestHour !== null && <li>השעה הכי עמוסה: <b>{pat.busiestHour}:00</b>.</li>}
                    <li>לילות עם צפייה אחרי 23:00: <b>{pat.lateNights}</b>.</li>
                    {pat.likes?.count > 0 && <li>לייקים: <b>{pat.likes.count}</b>{pat.likes.night ? ` (${pat.likes.night} מהם בלילה)` : ''}.</li>}
                    {pat.comments > 0 && <li>תגובות ש{w.name} {r.child?.gender === 'f' ? 'כתבה' : 'כתב'}: <b>{pat.comments}</b>.</li>}
                  </ul>
                </div>
              )}
            </div>
          </Section>
        )}

        {/* 6. weekly tip: changes every Sunday, even without a new report */}
        <Section kicker="טיפ השבוע" title={`רעיון לשבוע הזה${childAge(kid.child) ? `, לגיל ${childAge(kid.child)}` : ''}`}>
          <div className="card mt-3 grid gap-4 md:grid-cols-2">
            <p className="text-[17px] leading-relaxed"><span aria-hidden="true">💡 </span>{tip.tip}</p>
            <p className="rounded-[14px] bg-[#efeafd] p-4 text-[17px] leading-relaxed">
              <b className="mb-1 block text-ind">שאלה לפתוח שיחה</b>"{tip.ask}"
            </p>
          </div>
        </Section>
      </main>

      <footer className="mt-12 border-t border-line">
        <Page wide>
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <h2 className="text-[clamp(20px,2.4vw,26px)] font-extrabold">רוצים לבדוק תקופה נוספת?</h2>
            <p className="text-sub">מעלים קובץ חדש ומקבלים דוח מעודכן.</p>
            <Button onClick={onNew} className="w-full sm:w-auto">דוח חדש ←</Button>
            <img src="/logo.png" alt="FeedBack" className="mt-6 h-7 w-auto" />
          </div>
        </Page>
      </footer>
    </>
  )
}

