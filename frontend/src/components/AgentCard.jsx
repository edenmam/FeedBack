import { useState } from 'react'
import { AGENTS, agentPrompt } from '../lib/agentPrompt'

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

// The other way to do step 1: an AI agent gets the files. A click copies the Hebrew instructions and opens the agent;
// the agents have no link that fills in a message this long, so the parent pastes it once.
export default function AgentCard() {
  const [weekly, setWeekly] = useState(false)
  const [copied, setCopied] = useState(null) // null | 'ok' | 'error'
  const [open, setOpen] = useState(false)
  const text = agentPrompt({ weekly })

  const copy = async () => {
    const ok = await copyText(text)
    setCopied(ok ? 'ok' : 'error')
    if (!ok) setOpen(true) // show the text, so it can be copied by hand
  }

  return (
    <section aria-labelledby="agent-title" className="mb-7 rounded-[18px] border-2 border-[#dcd7fb] bg-[#faf9ff] p-4 sm:p-5">
      <h3 id="agent-title" className="text-[17px] font-extrabold">🤖 רוצים שסוכן AI יוריד את הקבצים בשבילכם?</h3>
      <p className="mt-1 text-[15px] text-slate-600">הוא מדבר איתכם בעברית ומבקש את הקבצים מטיקטוק, מאינסטגרם ומיוטיוב. אתם רק נכנסים לחשבונות.</p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="כל כמה זמן">
        {TIMES.map(([value, label]) => (
          <button key={label} type="button" aria-pressed={weekly === value} onClick={() => { setWeekly(value); setCopied(null) }}
            className={`min-h-[44px] cursor-pointer rounded-full border-2 px-4 text-[15px] font-bold ${weekly === value ? 'border-ind bg-[#eef2ff] text-ind' : 'border-line bg-white'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {AGENTS.map((a, i) => (
          <a key={a.key} href={a.url} target="_blank" rel="noopener noreferrer" onClick={copy}
            className={`flex min-h-[56px] items-center justify-between gap-3 rounded-[14px] border-2 px-4 py-2.5 ${i === 0 ? 'border-ind bg-ind text-white hover:bg-ind-dark' : 'border-[#dcd7fb] bg-white text-ind hover:bg-[#faf8ff]'}`}>
            <span>
              <b className="block font-extrabold">מעתיקים ופותחים את <bdi>{a.name}</bdi></b>
              <span className={`block text-[13px] ${i === 0 ? 'text-white' : 'text-slate-600'}`}>{a.note}</span>
            </span>
            <span aria-hidden="true">↗</span>
          </a>
        ))}
      </div>

      <p role="status" className={`mt-3 text-[15px] ${copied === 'ok' ? 'font-bold text-[#047857]' : copied ? 'font-bold text-[#b91c1c]' : 'text-slate-600'}`}>
        {copied === 'ok' ? '✓ ההוראות הועתקו. מדביקים אותן בצ׳אט של הסוכן ושולחים.'
          : copied ? 'ההעתקה לא הצליחה. מסמנים את ההוראות כאן למטה ומעתיקים ידנית.'
            : 'הלחיצה מעתיקה את ההוראות. בסוכן מדביקים אותן בצ׳אט ושולחים.'}
      </p>
      {weekly && <p className="mt-1 text-[14px] text-slate-600">הסוכן יבקש מכם להיכנס שוב לחשבון אם צריך, ואת הקובץ מעלים לכאן בעצמכם.</p>}

      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-2">
        <summary className="cursor-pointer py-1.5 text-[14px] font-bold text-ind">מה כתוב בהוראות?</summary>
        <div tabIndex={0} role="region" aria-label="ההוראות לסוכן" className="mt-1.5 max-h-[260px] overflow-y-auto rounded-xl border border-line bg-white p-3.5 text-[14px] leading-relaxed whitespace-pre-wrap">{text}</div>
      </details>

      <p className="mt-2 border-t border-[#e6e2fa] pt-3 text-[13px] text-slate-600">
        🔒 הסוכן הוא שירות חיצוני ולא חלק מ-FeedBack. תהיה לו גישה לחשבון שתיכנסו אליו ולקבצים. מקלידים סיסמה רק בדפדפן שלו, לא בצ׳אט.
      </p>
    </section>
  )
}
