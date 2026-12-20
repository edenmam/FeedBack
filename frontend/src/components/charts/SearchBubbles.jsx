import { useEffect, useMemo, useRef, useState } from 'react'
import { Scatter, ScatterChart, XAxis, YAxis } from 'recharts'
import { level } from '../../lib/report'

const VW = 400, VH = 330 // layout units; the chart scales them to its real width

// Place bubbles on a spiral so they do not overlap (bigger = searched more often)
function pack(searches) {
  const items = [...searches].sort((a, b) => b.count - a.count)
  const total = items.reduce((a, s) => a + s.count, 0) || 1
  const k = Math.sqrt((VW * VH * 0.4) / Math.PI / total)
  const placed = []
  items.forEach((s) => {
    const r = Math.max(30, Math.min(70, k * Math.sqrt(s.count)))
    let best = null
    for (let i = 0; i < 2000; i++) {
      const ang = i * 0.35, d = i * 0.3
      const x = VW / 2 + d * Math.cos(ang) * 1.15, y = VH / 2 + d * Math.sin(ang)
      if (x - r < 2 || x + r > VW - 2 || y - r < 2 || y + r > VH - 2) continue
      const ov = Math.max(0, ...placed.map((p) => p.r + r + 3 - Math.hypot(p.x - x, p.y - y)))
      if (!best || ov < best.ov) best = { x, y, ov }
      if (ov === 0) break
    }
    if (best && best.ov < r * 0.6) placed.push({ ...s, x: best.x, y: best.y, r })
  })
  return placed
}

// Calm purple tones for ordinary searches; amber and red by risk level
const fill = (s) => (!s.level || s.level === 'green' ? '#6366f1' : level(s.level).color) // no level yet = calm indigo

// Fit a search into its bubble: wrap words into up to 3 lines and shrink the font,
// and when even the smallest font is too big, cut the last line with "…". Never hide the name.
const MAX_FS = 15, MIN_FS = 8, CHAR_W = 0.6 // rough width of one bold character, as a share of the font size
function wrap(words, max) {
  const lines = []
  let cur = ''
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w
    if (next.length <= max || !cur) cur = next
    else { lines.push(cur); cur = w }
  }
  if (cur) lines.push(cur)
  return lines
}
function fit(text, r) {
  const words = text.trim().split(/\s+/)
  for (const most of [2, 3]) { // two lines read best; a third line only when two would need a tiny font
    for (let fs = MAX_FS; fs >= MIN_FS; fs -= 0.5) {
      const max = Math.floor((r * 1.6) / (fs * CHAR_W))
      const maxLines = Math.min(most, Math.floor((r * 1.4) / (fs * 1.1)))
      const lines = wrap(words, max)
      if (lines.length <= maxLines && lines.every((l) => l.length <= max)) return { lines, fs }
    }
  }
  const fs = MIN_FS
  const max = Math.max(3, Math.floor((r * 1.6) / (fs * CHAR_W)))
  const maxLines = Math.max(1, Math.min(3, Math.floor((r * 1.4) / (fs * 1.1))))
  const all = wrap(words, max)
  const cut = (l) => l.slice(0, max - 1).trimEnd() + '…'
  const lines = all.slice(0, maxLines).map((l) => (l.length > max ? cut(l) : l))
  if (all.length > maxLines && !lines[maxLines - 1].endsWith('…')) lines[maxLines - 1] = cut(lines[maxLines - 1] + ' ')
  return { lines, fs }
}

// The hovered bubble, drawn again on top of the others: a bit bigger, with the full search
// in a coloured box that may stick out of the circle, and how often it was searched
function Hovered({ p, cx, cy, r }) {
  const R = r * 1.18
  return (
    <div className="pointer-events-none absolute z-10" style={{ left: cx - R, top: cy - R, width: R * 2, height: R * 2 }}>
      <div className="absolute inset-0 rounded-full shadow-lg ring-4 ring-white" style={{ background: fill(p) }} />
      <div className="absolute left-1/2 top-1/2 flex w-max max-w-[260px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-xl px-3 py-1.5 text-center text-white shadow-md ring-2 ring-white/70"
        style={{ background: `color-mix(in srgb, ${fill(p)} 80%, black)`, minWidth: Math.min(R * 1.6, 160) }}>
        <span dir="auto" className="text-[15px] font-extrabold leading-snug" style={{ unicodeBidi: 'plaintext' }}>{p.text}</span>
        <span className="text-xs font-semibold opacity-90">{p.count} חיפושים</span>
      </div>
    </div>
  )
}

export default function SearchBubbles({ searches = [] }) {
  const ref = useRef(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  const data = useMemo(() => pack(searches), [searches])
  const s = w / VW
  const [hover, setHover] = useState(null) // { p, cx, cy, r } of the bubble under the mouse (or tapped)
  const shape = ({ cx, cy, payload: p }) => {
    const r = p.r * s
    const { lines, fs } = fit(p.text, r)
    const on = () => setHover({ p, cx, cy, r })
    return (
      <g onMouseEnter={on} onMouseLeave={() => setHover(null)} onClick={on} style={{ cursor: 'default' }}>
        <circle cx={cx} cy={cy} r={r} fill={fill(p)} opacity={p.level === 'red' ? 0.95 : 0.85} />
        {/* one <text> per line, not <tspan>s: Safari on iPhone flips Hebrew inside positioned tspans.
            plaintext = each line takes its own direction, so Hebrew reads right-to-left and English left-to-right */}
        {lines.map((l, i) => (
          <text key={i} x={cx} y={cy + (i - (lines.length - 1) / 2) * fs * 1.1} dominantBaseline="middle" textAnchor="middle"
            direction="rtl" unicodeBidi="plaintext" fill="#fff" fontSize={fs} fontWeight={800} pointerEvents="none">{l}</text>
        ))}
      </g>
    )
  }
  return (
    <div ref={ref} className="relative w-full" role="img" aria-label="בועות של החיפושים">
      {w > 0 && (
        <ScatterChart width={w} height={VH * s} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          <XAxis type="number" dataKey="x" domain={[0, VW]} hide />
          <YAxis type="number" dataKey="y" domain={[0, VH]} hide reversed />
          <Scatter data={data} shape={shape} isAnimationActive={false} />
        </ScatterChart>
      )}
      {hover && <Hovered {...hover} />}
    </div>
  )
}
