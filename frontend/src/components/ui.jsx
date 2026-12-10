// Small building blocks shared by all screens

export function Page({ children, wide = false }) {
  return <div className={`mx-auto w-full ${wide ? 'max-w-[1180px]' : 'max-w-[1080px]'} px-4 sm:px-[4vw] xl:px-8`}>{children}</div>
}

export function Header({ children }) {
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-white/90 backdrop-blur">
      <Page wide>
        <div className="flex min-h-[64px] items-center gap-4">
          <img src="/logo.png" alt="FeedBack" className="h-9 w-auto sm:h-11" />
          <div className="ms-auto text-start text-sm text-sub sm:text-end" dir="rtl">{children}</div>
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
  const look = variant === 'main'
    ? 'bg-grad text-white shadow-[0_8px_24px_rgba(198,75,240,.25)] hover:brightness-105'
    : 'border-2 border-[#dcd7fb] bg-white text-ind hover:bg-[#faf8ff]'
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
