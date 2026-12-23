import { useContext } from 'react'
import { HomeContext } from '../lib/home'
import { AccountBadge } from './Account'

// Small building blocks shared by all screens

export function Page({ children, wide = false }) {
  return <div className={`mx-auto w-full ${wide ? 'max-w-[1180px]' : 'max-w-[1080px]'} px-4 sm:px-[4vw] xl:px-8`}>{children}</div>
}

// The logo, as a link to the report (or the start screen) wherever the app says where it leads
function Logo() {
  const home = useContext(HomeContext)
  const img = <img src="/logo.png" alt="FeedBack" className="h-9 w-auto sm:h-11" />
  if (!home) return img
  const open = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return // a new tab or window, like any link
    e.preventDefault()
    home.go()
  }
  return <a href={home.href} aria-label={home.label} onClick={open} className="rounded-md">{img}</a>
}

export function Header({ children }) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
      <Page wide>
        <div className="flex min-h-[64px] items-center gap-4">
          <Logo />
          <div className="ms-auto text-start text-sm text-sub sm:text-end" dir="rtl">{children}</div>
          <AccountBadge />
        </div>
      </Page>
    </header>
  )
}

export function Kicker({ children }) {
  return <div className="text-grad text-[13px] font-extrabold">{children}</div>
}

export function Title({ as: Tag = 'h1', children, className = '' }) {
  const size = Tag === 'h1' ? 'text-[clamp(28px,4.2vw,44px)] font-black leading-[1.1]' : 'text-[clamp(22px,2.6vw,28px)] font-extrabold'
  return <Tag className={`mt-1.5 mb-1 text-balance ${size} ${className}`}>{children}</Tag>
}

export function Lead({ children, className = '' }) {
  return <p className={`mb-5 max-w-[62ch] text-sub ${className}`}>{children}</p>
}

export function Button({ variant = 'main', className = '', ...props }) {
  const base = 'inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-6 text-[17px] font-extrabold cursor-pointer transition disabled:opacity-60'
  const look = {
    main: 'bg-ind text-white shadow-[0_6px_18px_rgba(91,75,224,.22)] hover:bg-ind-dark',
    ghost: 'border-2 border-[#dcd7fb] bg-white text-ind hover:bg-[#faf8ff]',
    urgent: 'bg-risk text-white shadow-[0_6px_18px_rgba(239,68,68,.28)] hover:bg-[#dc2626]',
  }[variant]
  return <button type="button" className={`${base} ${look} ${className}`} {...props} />
}

export function CardTitle({ title, sub }) {
  return (
    <div className="mb-2">
      <h3 className="text-[17px] font-extrabold">{title}</h3>
      {sub && <div className="text-[13px] text-sub">{sub}</div>}
    </div>
  )
}

export function LevelTag({ level: l }) {
  return (
    <span className="whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-extrabold"
      style={{ background: l.color, color: l.label === 'לשים לב' ? '#3b2500' : '#fff' }}>
      {l.label}
    </span>
  )
}

// Progress line for the 3 steps: done ✓, current (solid), later (grey)
const STEPS = ['מורידים את הקובץ מהאפליקציה', 'מעלים אותו לכאן', 'מקבלים דוח ומה עושים']
export function Stepper({ current = 1 }) {
  return (
    <ol className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-0" aria-label="שלבים">
      {STEPS.map((t, i) => {
        const n = i + 1, done = n < current, now = n === current
        return (
          <li key={t} className="flex items-center gap-2.5 sm:flex-1" aria-current={now ? 'step' : undefined}>
            <b className={`grid size-8 flex-none place-items-center rounded-full text-[15px] font-extrabold ${now ? 'bg-ind text-white' : done ? 'bg-[#efeafd] text-ind' : 'border-2 border-line text-sub'}`}>{done ? '✓' : n}</b>
            <span className={now ? 'font-bold text-ink' : done ? 'text-ind' : 'text-sub'}>{t}</span>
            {i < STEPS.length - 1 && <span aria-hidden="true" className={`mx-3 hidden h-px flex-1 sm:block ${done ? 'bg-[#c9c1f7]' : 'bg-line'}`} />}
          </li>
        )
      })}
    </ol>
  )
}

// Letter badge for the parts of a step (א, ב)
export function SubStep({ children }) {
  return <span aria-hidden="true" className="grid size-6 flex-none place-items-center rounded-md bg-[#efeafd] text-[13px] font-extrabold text-ind">{children}</span>
}

// The card that holds one step
export function StepCard({ n, title, children }) {
  return (
    <section className="rounded-[22px] border border-line bg-white p-5 shadow-[0_10px_30px_rgba(17,24,39,.05)] sm:p-7">
      <p className="text-[13px] font-extrabold text-ind">שלב {n} מתוך 3</p>
      <h2 className="mb-5 text-[clamp(22px,2.6vw,28px)] font-extrabold">{title}</h2>
      {children}
    </section>
  )
}
