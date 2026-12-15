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
  const shape = ({ cx, cy, payload: p }) => {
    const r = p.r * s
    // split long searches into two lines and fit the font to the bubble
    const ws = p.text.split(' ')
    let lines = [p.text]
    if (p.text.length > 9 && ws.length > 1) {
      let best = 1
      for (let i = 1; i < ws.length; i++) {
        const a = ws.slice(0, i).join(' ').length, b = ws.slice(i).join(' ').length
        if (Math.max(a, b) < Math.max(ws.slice(0, best).join(' ').length, ws.slice(best).join(' ').length)) best = i
      }
      lines = [ws.slice(0, best).join(' '), ws.slice(best).join(' ')]
    }
    const longest = Math.max(...lines.map((l) => l.length))
    const fs = Math.min(15, ((r * 1.8) / longest) * 1.75, (r * 1.4) / lines.length)
    return (
      <g>
        <title>{`${p.text}: ${p.count} חיפושים`}</title>
        <circle cx={cx} cy={cy} r={r} fill={fill(p)} opacity={p.level === 'red' ? 0.95 : 0.85} />
        {/* one <text> per line, not <tspan>s: Safari on iPhone flips Hebrew inside positioned tspans.
            plaintext = each line takes its own direction, so Hebrew reads right-to-left and English left-to-right */}
        {fs >= 6.5 && lines.map((l, i) => (
          <text key={i} x={cx} y={cy + (i - (lines.length - 1) / 2) * fs * 1.1} dominantBaseline="middle" textAnchor="middle"
            direction="rtl" unicodeBidi="plaintext" fill="#fff" fontSize={fs} fontWeight={800}>{l}</text>
        ))}
      </g>
    )
  }
  return (
    <div ref={ref} className="w-full" role="img" aria-label="בועות של החיפושים">
      {w > 0 && (
        <ScatterChart width={w} height={VH * s} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          <XAxis type="number" dataKey="x" domain={[0, VW]} hide />
          <YAxis type="number" dataKey="y" domain={[0, VH]} hide reversed />
          <Scatter data={data} shape={shape} isAnimationActive={false} />
        </ScatterChart>
      )}
    </div>
  )
}
