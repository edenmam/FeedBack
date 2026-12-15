import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { RightAxisTick } from './axis'
import { isNight } from '../../lib/report'

const hh = (h) => `${String(h).padStart(2, '0')}:00`

// Videos per hour of the day, all 7 days added up. Night hours are red. Display only (not clickable).
export default function HoursBar({ hours = [] }) {
  const data = Array.from({ length: 24 }, (_, h) => ({ h, v: hours.reduce((s, day) => s + (day?.[h] || 0), 0) }))
  const total = data.reduce((s, d) => s + d.v, 0)
  const night = data.filter((d) => isNight(d.h)).reduce((s, d) => s + d.v, 0)
  const peak = data.reduce((a, b) => (b.v > a.v ? b : a), data[0])
  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2 text-[13px]">
        <span className="rounded-full bg-[#f1effd] px-3 py-1 font-semibold text-ind">הכי הרבה צפייה: {hh(peak.h)}</span>
        {night > 0 && <span className="rounded-full bg-[#fef2f2] px-3 py-1 font-semibold text-risk">{night} סרטונים בלילה ({total ? Math.round((night / total) * 100) : 0}%)</span>}
      </div>
      <div className="pointer-events-none h-[220px] select-none" role="img" aria-label={`סרטונים לפי שעה ביום. הכי הרבה ב-${hh(peak.h)}, ${night} בלילה`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap="18%" accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="#eeedf5" />
            <XAxis dataKey="h" reversed axisLine={false} tickLine={false} interval={0}
              tick={({ x, y, payload }) => payload.value % 3 ? null : (
                <text x={x} y={y + 14} textAnchor="middle" fontSize={11} fill={isNight(payload.value) ? '#ef4444' : '#64748b'}>{hh(payload.value)}</text>
              )} />
            <YAxis orientation="right" width={36} axisLine={false} tickLine={false} allowDecimals={false} tick={RightAxisTick} />
            <Bar dataKey="v" radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.h} fill={isNight(d.h) ? '#ef4444' : '#6366f1'} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex gap-4 text-[13px] text-sub">
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-[#6366f1]" />יום</span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm bg-risk" />לילה (23:00–06:00)</span>
      </div>
    </div>
  )
}
