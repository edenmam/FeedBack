import { useState } from 'react'
import { AGENT, agentPrompt, whatsappLink } from '../lib/agentPrompt'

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

// The other way to do step 1: an AI agent helps to get the files, and the parent uploads them. The main button opens the WhatsApp chat with the agent,
// with the Hebrew message already written. Without WhatsApp, the parent copies the message and pastes it in the agent's own app.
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
      <h3 id="agent-title" className="text-[17px] font-extrabold">🤖 רוצים שסוכן ה-AI <bdi>Instinct</bdi> יעזור לכם להשיג את הקבצים?</h3>
      <p className="mt-1 text-[15px] text-slate-600">הוא מדבר איתכם בעברית, מבקש את הקבצים מטיקטוק, מאינסטגרם ומיוטיוב, ואומר לכם כשהם מוכנים. אתם מאשרים את הכניסה ומעלים את הקבצים לכאן.</p>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="כל כמה זמן">
        {TIMES.map(([value, label]) => (
          <button key={label} type="button" aria-pressed={weekly === value} onClick={() => { setWeekly(value); setCopied(null) }}
            className={`min-h-[44px] cursor-pointer rounded-full border-2 px-4 text-[15px] font-bold ${weekly === value ? 'border-ind bg-[#eef2ff] text-ind' : 'border-line bg-white'}`}>
            {label}
          </button>
        ))}
      </div>

      <a href={whatsappLink(text)} target="_blank" rel="noopener noreferrer"
        className="mt-3 flex min-h-[56px] items-center justify-between gap-3 rounded-[14px] border-2 border-ind bg-ind px-4 py-2.5 font-extrabold text-white hover:bg-ind-dark sm:max-w-[420px]">
        <span>פותחים את <bdi>{AGENT.name}</bdi> בוואטסאפ</span>
        <span aria-hidden="true">↗</span>
      </a>
      <p className="mt-3 text-[15px] text-slate-600">ההודעה כבר כתובה, רק לוחצים על שליחה.</p>

      <p className="mt-1 text-[14px] text-slate-600">
        בלי וואטסאפ? <button type="button" onClick={copy} className="cursor-pointer py-1 font-bold text-ind underline">מעתיקים את ההודעה</button> ומדביקים אותה <a href={AGENT.url} target="_blank" rel="noopener noreferrer" className="font-bold text-ind underline">באפליקציה של <bdi>{AGENT.name}</bdi></a>.
      </p>
      <p role="status" className={`text-[14px] font-bold ${copied === 'ok' ? 'text-[#047857]' : 'text-[#b91c1c]'}`}>
        {copied === 'ok' ? '✓ ההודעה הועתקה.' : copied ? 'ההעתקה לא הצליחה. מסמנים את ההודעה כאן למטה ומעתיקים ידנית.' : ''}
      </p>
      <p className="mt-1 text-[14px] text-slate-600">עוד אין לכם Instinct? כרגע מצטרפים בהזמנה ממי שכבר משתמש, או דרך רשימת ההמתנה באתר. מגיל 18.</p>
      {weekly && <p className="mt-1 text-[14px] text-slate-600">בכל שבוע תקבלו הודעה כשהקבצים מוכנים, ותעלו אותם לכאן יחד.</p>}

      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-2">
        <summary className="cursor-pointer py-1.5 text-[14px] font-bold text-ind">מה כתוב בהודעה?</summary>
        <div tabIndex={0} role="region" aria-label="ההודעה לסוכן" className="mt-1.5 max-h-[260px] overflow-y-auto rounded-xl border border-line bg-white p-3.5 text-[14px] leading-relaxed whitespace-pre-wrap">{text}</div>
      </details>

      <p className="mt-2 border-t border-[#e6e2fa] pt-3 text-[13px] text-slate-600">
        🔒 הסוכן הוא שירות חיצוני ולא חלק מ-FeedBack. תהיה לו גישה לחשבון של הילד/ה ולקבצים, והוא שומר את פרטי הכניסה אצלו. ממלאים סיסמה רק בקישור המאובטח שלו, לא בצ׳אט.
      </p>
    </section>
  )
}
