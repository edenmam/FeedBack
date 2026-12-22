// A calm "nothing here" for a report card or section, in place of an empty chart.
// The picture is a faint, dashed version of the chart that would be there, so the parent sees what is missing.
const SHAPES = {
  donut: (
    <>
      <circle cx="40" cy="40" r="26" fill="none" stroke="#e4e1fb" strokeWidth="12" />
      <circle cx="40" cy="40" r="35" fill="none" stroke="#c9c3f5" strokeWidth="2" strokeDasharray="4 5" />
    </>
  ),
  bubbles: (
    <>
      <circle cx="30" cy="44" r="18" fill="#eeecfd" stroke="#c9c3f5" strokeWidth="2" strokeDasharray="4 4" />
      <circle cx="56" cy="30" r="12" fill="#f4f2fe" stroke="#c9c3f5" strokeWidth="2" strokeDasharray="4 4" />
      <circle cx="58" cy="57" r="8" fill="#f4f2fe" stroke="#c9c3f5" strokeWidth="2" strokeDasharray="3 3" />
    </>
  ),
  bars: (
    <>
      {[[14, 30], [28, 18], [42, 40], [56, 24], [70, 34]].map(([x, h]) => (
        <rect key={x} x={x - 5} y={64 - h} width="10" height={h} rx="3" fill="#eeecfd" stroke="#c9c3f5" strokeWidth="1.5" strokeDasharray="3 3" />
      ))}
      <line x1="4" y1="66" x2="76" y2="66" stroke="#c9c3f5" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
}

export default function EmptyState({ shape = 'donut', title, children, action, onAction, size = 'md' }) {
  const big = size === 'lg'
  return (
    <div role="status" className={`flex flex-col items-center justify-center text-center ${big ? 'gap-3 py-10' : 'gap-2 py-8'}`}>
      <svg aria-hidden="true" viewBox="0 0 80 80" className={big ? 'size-24' : 'size-16'}>{SHAPES[shape]}</svg>
      <b className={big ? 'text-[20px] font-extrabold' : 'text-[16px] font-extrabold'}>{title}</b>
      {children && <p className="max-w-[46ch] text-[15px] leading-relaxed text-sub">{children}</p>}
      {action && (
        <button type="button" onClick={onAction} className="mt-1 cursor-pointer rounded-full border-2 border-[#dcd7fb] bg-white px-5 py-2 text-[15px] font-extrabold text-ind transition hover:bg-[#faf8ff]">
          {action}
        </button>
      )}
    </div>
  )
}
