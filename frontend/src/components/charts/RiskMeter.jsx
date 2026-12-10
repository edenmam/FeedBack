import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from 'recharts'

const AREAS = [['messages', 'הודעות'], ['content', 'תוכן'], ['screenTime', 'זמן מסך'], ['sleep', 'שעות שינה']]
const LABEL_W = 104 // room for the longest area name plus a gap
const word = (v) => (v > 70 ? ['גבוה', '#ef4444'] : v > 40 ? ['בינוני', '#d97706'] : ['נמוך', '#10b981'])

// Note: the page is right-to-left, so in SVG text 'start' is the right edge and 'end' the left edge.
// One red → green track per area, with a knob at the risk level (100 = most risky, so the knob sits on the red side)
export default function RiskMeter({ areas = {} }) {
  const data = AREAS.filter(([k]) => areas[k] != null).map(([k, name]) => ({ name, risk: areas[k], full: 100 }))
  const shape = ({ x, y, width, height, payload }) => {
    const cy = y + height / 2
    const kx = x + width * (1 - payload.risk / 100)
    const [w, c] = word(payload.risk)
    return (
      <g>
        <rect x={x} y={cy - 6} width={width} height={12} rx={6} fill="url(#meterGrad)" />
        <circle cx={kx} cy={cy} r={9} fill="#fff" stroke="#111827" strokeWidth={4} />
        <text x={x - 10} y={cy} textAnchor="start" dominantBaseline="middle" fontSize={14} fontWeight={800} fill={c}>{w}</text>
      </g>
    )
  }
  return (
    <div style={{ height: data.length * 46 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 60 }}>
          <defs>
            <linearGradient id="meterGrad" x1="0" x2="1">
              <stop offset="0" stopColor="#ef4444" />
              <stop offset=".5" stopColor="#f59e0b" />
              <stop offset="1" stopColor="#10b981" />
            </linearGradient>
          </defs>
          <XAxis type="number" domain={[0, 100]} hide />
          {/* label sits flush with the card's right edge, with a clear gap before the track */}
          <YAxis type="category" dataKey="name" orientation="right" width={LABEL_W} axisLine={false} tickLine={false}
            tick={({ x, y, payload }) => (
              <text x={x + LABEL_W - 14} y={y} textAnchor="start" dominantBaseline="middle" fontSize={15} fill="#111827">{payload.value}</text>
            )} />
          <Bar dataKey="full" shape={shape} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
