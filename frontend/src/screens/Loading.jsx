import { useEffect, useState } from 'react'
import { Button, Header, Page } from '../components/ui'

const STEPS = ['קוראים את הצפיות', 'ממיינים נושאים לפי רמזור', 'בודקים הודעות', 'מכינים את הדוח']

// Shown while the analyze request is pending; steps tick off one by one
export default function Loading({ error, message, onRetry }) {
  const [done, setDone] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setDone((d) => Math.min(STEPS.length, d + 1)), 850)
    return () => clearInterval(t)
  }, [])
  return (
    <>
      <Header />
      <Page>
        <main className="py-16 text-center">
          {error ? (
            <>
              <h1 className="mb-2 text-[28px] font-black">לא הצלחנו לקרוא את הקובץ</h1>
              <p role="alert" className="mx-auto mb-6 max-w-[520px] text-[17px] text-sub">{message || 'ודאו שזה הקובץ שהתקבל מהאפליקציה בפורמט JSON או ZIP.'}</p>
              <Button onClick={onRetry}>חזרה להעלאה ←</Button>
            </>
          ) : (
            <>
              <div aria-hidden="true" className="mx-auto mb-6 size-[110px] animate-spin rounded-full [animation-duration:1.1s]"
                style={{ background: 'conic-gradient(#e0e7ff,#6366f1)', mask: 'radial-gradient(circle,transparent 42px,#000 43px)', WebkitMask: 'radial-gradient(circle,transparent 42px,#000 43px)' }} />
              <h1 className="text-[30px] font-black">מנתחים את הנתונים…</h1>
              <ul className="mx-auto mt-4 grid max-w-[320px] gap-2 text-start" role="status">
                {STEPS.map((s, i) => (
                  <li key={s} className={i < done ? 'font-medium text-ink' : 'text-sub'}>
                    {i < done && <span className="font-extrabold text-ok">✓ </span>}{s}
                  </li>
                ))}
              </ul>
            </>
          )}
        </main>
      </Page>
    </>
  )
}
