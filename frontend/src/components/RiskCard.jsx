import { level } from '../lib/report'

const TYPE = { message: 'הודעה', search: 'חיפוש', night: 'לילה', limit: 'זמן מסך' }

// Mark the highlight words inside the quote
function Highlighted({ text, words = [] }) {
  const ws = words.filter(Boolean)
  if (!ws.length) return text
  const re = new RegExp(`(${ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g')
  return text.split(re).map((part, i) =>
    ws.includes(part) ? <mark key={i} className="rounded-[3px] bg-[#fdd5d5] px-0.5 text-inherit">{part}</mark> : part)
}

// One "what to check this week" card; the top border shows urgency
export default function RiskCard({ alert }) {
  const l = level(alert.level)
  const urgent = alert.level === 'red'
  return (
    <article className="card flex flex-col" style={{ borderTop: `5px solid ${l.color}` }}>
      <div className="text-xs font-extrabold" style={{ color: urgent ? l.color : '#b45309' }}>
        ● {urgent ? 'דחוף' : 'לשים לב'}{TYPE[alert.type] ? ` · ${TYPE[alert.type]}` : ''}
      </div>
      <h3 className="mt-1.5 mb-1 text-[17px] font-extrabold leading-snug">{alert.title}</h3>
      <p className="text-[15px] text-slate-700">{alert.detail}</p>
      {alert.quote && (
        <>
          {alert.from && <div className="mt-2.5 text-xs text-sub">מאת <bdi>{alert.from}</bdi></div>}
          <q className="mt-1 block rounded-[10px] bg-soft px-3 py-2 text-sm font-medium">
            <Highlighted text={alert.quote} words={alert.highlight} />
          </q>
        </>
      )}
      {alert.suggestion && (
        <div className="mt-auto pt-3">
          <div className="rounded-[10px] bg-[#f3f1f8] px-3 py-2 text-sm">
            <b className="block text-xs text-mag">איך לפתוח שיחה</b>
            {alert.suggestion}
          </div>
        </div>
      )}
    </article>
  )
}
