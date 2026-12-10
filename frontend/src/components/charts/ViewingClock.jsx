import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { isNight } from '../../lib/report'

// Display only, not clickable. 24-hour viewing clock: one ring per day (Sunday inside), one cell per hour, darker = more videos, red = night
export default function ViewingClock({ hours = [] }) {
  const max = Math.max(1, ...hours.flat())
  const r0 = 24, step = 9 // ring sizes in % of the radius
  return (
    <div className="pointer-events-none relative mx-auto aspect-square w-full max-w-[320px] select-none" role="img" aria-label="שעון צפייה לפי יום ושעה">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart accessibilityLayer={false} tabIndex={-1}>
          {hours.map((row, d) => (
            <Pie key={d} data={row.map((v, h) => ({ h, v: 1, count: v }))} dataKey="v" startAngle={90} endAngle={-270}
              innerRadius={`${r0 + d * step}%`} outerRadius={`${r0 + d * step + step - 1.5}%`}
              stroke="#fff" strokeWidth={1} isAnimationActive={false}>
              {row.map((v, h) => (
                <Cell key={h} fill={v ? (isNight(h) ? '#ef4444' : '#8b5cf6') : '#eeedf5'}
                  fillOpacity={v ? 0.2 + (0.8 * v) / max : 1} />
              ))}
            </Pie>
          ))}
        </PieChart>
      </ResponsiveContainer>
      {[['00:00', 'top-0 left-1/2 -translate-x-1/2 -translate-y-1'], ['06:00', 'right-0 top-1/2 -translate-y-1/2 translate-x-2'],
        ['12:00', 'bottom-0 left-1/2 -translate-x-1/2 translate-y-1'], ['18:00', 'left-0 top-1/2 -translate-y-1/2 -translate-x-2']].map(([t, pos]) => (
        <span key={t} className={`absolute text-xs text-sub ${pos}`}>{t}</span>
      ))}
    </div>
  )
}
