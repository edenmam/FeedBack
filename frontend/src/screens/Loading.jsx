import { useEffect, useState } from 'react'
import { Header, Page } from '../components/ui'

const STEPS = ['קוראים את הצפיות', 'ממיינים נושאים לפי רמזור', 'בודקים הודעות', 'מכינים את הדוח']

// Shown while the analyze request is pending; steps tick off one by one
export default function Loading({ error, onRetry }) {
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
              <p className="mb-6 text-sub">ודאו שזה הקובץ שהתקבל מהאפליקציה בפורמט JSON או ZIP.</p>
              <button type="button" onClick={onRetry} className="font-bold text-ind underline">חזרה להעלאה</button>
            </>
          ) : (
            <>
              <div aria-hidden="true" className="mx-auto mb-6 size-[110px] animate-spin rounded-full [animation-duration:1.1s]"
                style={{ background: 'conic-gradient(#f25c6e,#c64bf0,#5b4be0,#f25c6e)', mask: 'radial-gradient(circle,transparent 42px,#000 43px)', WebkitMask: 'radial-gradient(circle,transparent 42px,#000 43px)' }} />
              <h1 className="text-[30px] font-black">מנתחים את השבוע…</h1>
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
