import { fmtDate } from '../lib/report'

const AREAS = [['messages', 'הודעות'], ['content', 'תוכן'], ['screenTime', 'זמן מסך'], ['sleep', 'שעות שינה']]

// This week/month next to the one before (report.compare, made by parsers/compare.js). The one before is a report saved
// earlier (source 'saved') or comes from the same file:
// safety first (score, content, alerts, risk areas), then viewing. The period before goes through the same analysis.
// compare null = no saved report from then, and the file does not go back far enough: say what to do.
export default function CompareCard({ report, P }) {
  const cmp = report.compare
  if (!cmp) {
    // a report with less than half the period is too short to compare the next one with
    const usableNext = report.fromFile && (report.stats?.daily?.length ?? 0) >= P.days / 2
    return (
      <div className="card">
        <h3 className="text-lg font-extrabold">לעומת {P.prev}</h3>
        <p className="mt-1 text-[15px] text-sub">עוד אין לנו מספיק נתונים מ{P.prev}. {usableNext ? `מעלים קובץ חדש ${P.next}, ונשווה אותו לדוח הזה. כדי להשוות כבר עכשיו, מורידים` : 'כדי להשוות, מורידים'} מהאפליקציה קובץ שמכסה לפחות {P.days * 2} ימים.</p>
      </div>
    )
  }
  const { cur, prev } = cmp
  const s = cmp.safety
  const safety = s && [
    { k: 'ציון בטיחות', a: s.prev.safetyScore, b: s.cur.safetyScore, fmt: String, points: true, goodIsUp: true },
    { k: 'תוכן לא מסוכן', a: s.prev.okPercent, b: s.cur.okPercent, fmt: (v) => `${v}%`, points: true, goodIsUp: true },
    { k: 'התראות דחופות', a: s.prev.urgent, b: s.cur.urgent, fmt: String, count: true, goodIsUp: false },
    { k: 'הודעות חשודות', a: s.prev.suspicious, b: s.cur.suspicious, fmt: String, count: true, goodIsUp: false },
  ].filter((r) => r.a != null && r.b != null)

  return (
    <div className="card">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-lg font-extrabold">לעומת {P.prev}</h3>
        <span className="text-sm text-sub">{fmtDate(prev.from)} – {fmtDate(prev.to)} מול {fmtDate(cur.from)} – {fmtDate(cur.to)}</span>
      </div>

      {cmp.source === 'saved' && <p className="mt-1 text-sm text-sub">ההשוואה היא לדוח קודם ששמור אצלכם.</p>}

      {safety?.length > 0 && (
        <>
          <h4 className="mt-4 font-bold">בטיחות</h4>
          <ul className="mt-2.5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {safety.map((r) => <Row key={r.k} {...r} />)}
          </ul>
          <p className="mt-4 mb-2 text-[15px] font-semibold">מד סיכון לפי תחום</p>
          <ul className="grid gap-x-4 gap-y-2 text-[15px] sm:grid-cols-2 lg:grid-cols-4">
            {AREAS.filter(([key]) => s.cur.areas?.[key] != null && s.prev.areas?.[key] != null).map(([key, name]) => {
              const d = s.cur.areas[key] - s.prev.areas[key]
              return (
                <li key={key} className="flex items-center justify-between gap-2 rounded-lg bg-soft px-3 py-2">
                  <span>{name}</span>
                  <Change same={Math.abs(d) < 3} worse={d > 0} label={d > 0 ? '▲ יותר סיכון' : '▼ פחות סיכון'} />
                </li>
              )
            })}
          </ul>
        </>
      )}

      <h4 className="mt-5 font-bold">צפייה</h4>
      <Viewing cur={cur} prev={prev} saved={cmp.source === 'saved'} P={P} />
    </div>
  )
}

// When the two periods do not have the same number of days, compare per-day averages
function Viewing({ cur, prev, saved, P }) {
  const partial = prev.days !== cur.days
  const per = (n, period) => (partial ? n / period.days : n)
  const rows = [
    partial
      ? { k: 'דקות צפייה ביום', a: per(prev.minutes, prev), b: per(cur.minutes, cur), fmt: (v) => v.toFixed(0), goodIsUp: false }
      : { k: 'שעות צפייה', a: prev.minutes / 60, b: cur.minutes / 60, fmt: (v) => v.toFixed(1), goodIsUp: false },
    { k: 'צפייה בלילה', a: prev.nightPercent, b: cur.nightPercent, fmt: (v) => `${v}%`, points: true, goodIsUp: false },
    { k: partial ? 'חיפושים ביום' : 'חיפושים', a: prev.searches == null ? null : per(prev.searches, prev), b: per(cur.searches, cur), fmt: (v) => (partial ? v.toFixed(1) : String(v)), neutral: true },
    { k: partial ? 'הודעות ביום' : 'הודעות', a: per(prev.messages ?? 0, prev), b: per(cur.messages ?? 0, cur), fmt: (v) => (partial ? v.toFixed(1) : String(v)), neutral: true },
  ].filter((r) => r.a != null && r.b != null)
  return (
    <>
      {partial && <p className="mt-1 text-sm text-sub">{saved ? `בדוח השמור יש ${prev.days} ימים ובדוח הזה ${cur.days}` : `${P.inPrev} יש בקובץ רק ${prev.days} ימים`}, לכן משווים ממוצע ליום.</p>}
      <ul className="mt-2.5 grid grid-cols-2 gap-3 lg:grid-cols-4">{rows.map((r) => <Row key={r.k} {...r} small />)}</ul>
    </>
  )
}

function Change({ same, worse, neutral, label }) {
  const tone = same ? 'text-slate-600 bg-white' : neutral ? 'text-slate-700 bg-soft' : worse ? 'text-[#b91c1c] bg-[#fef2f2]' : 'text-[#047857] bg-[#ecfdf5]'
  return <span className={`inline-block rounded-md px-2 py-0.5 text-[13px] font-bold ${tone}`}>{same ? 'כמו קודם' : label}</span>
}

// points: the change in points (scores, %); count: the change as a number; else in %.
// neutral: more or less is neither good nor bad (searches, messages), so no red or green.
function Row({ k, a, b, fmt, points, count, goodIsUp, neutral, small }) {
  const d = b - a
  const diff = points || count ? d : a ? (d / a) * 100 : 0
  const same = points || count ? Math.abs(d) < (count ? 0.5 : 1) : !a ? !b : Math.abs(diff) < 1
  const up = d > 0
  const label = !points && !count && !a ? 'חדש' : `${up ? '▲' : '▼'} ${Math.round(Math.abs(diff))}${points ? ' נק׳' : count ? '' : '%'}`
  return (
    <li className="rounded-[14px] border border-line p-3.5">
      <div className="text-[15px] font-medium">{k}</div>
      <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <b className={`${small ? 'text-[20px]' : 'text-[24px]'} font-black tabular-nums`}>{fmt(b)}</b>
        <span className="text-sm text-sub tabular-nums">לעומת {fmt(a)}</span>
      </div>
      <div className="mt-1.5"><Change same={same} worse={up !== goodIsUp} neutral={neutral} label={label} /></div>
    </li>
  )
}
