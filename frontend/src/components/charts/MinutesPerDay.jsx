import { Bar, BarChart, CartesianGrid, LabelList, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { RightAxisTick } from './axis'
import { DAYS } from '../../lib/report'

// From a real file: one bar per date (a week: day names; a month: dates). The sample only has 7 weekday totals.
const toDays = (daily, minutesPerDay) => daily?.length
  ? daily.map(({ date, minutes }) => ({
    day: daily.length > 7 ? `${+date.slice(8, 10)}.${+date.slice(5, 7)}` : DAYS[new Date(date + 'T12:00:00Z').getUTCDay()],
    m: minutes,
  }))
  : minutesPerDay.map((m, i) => ({ day: DAYS[i], m }))

// Minutes per day (oldest on the right). With a daily limit, the part above it is red and the limit is a dashed line.
export default function MinutesPerDay({ minutesPerDay = [], daily, limit }) {
  const many = (daily?.length || 0) > 7 // a month: thinner bars, fewer labels, no number on every bar
  const data = toDays(daily, minutesPerDay).map(({ day, m }) => ({
    day,
    within: limit ? Math.min(m, limit) : m,
    over: limit ? Math.max(0, m - limit) : 0,
    total: m,
  }))
  const top = ({ x, y, width, value }) => (
    <text x={x + width / 2} y={y - 8} textAnchor="middle" fontSize={13} fontWeight={800}
      fill={limit && value > limit ? '#ef4444' : '#111827'}>{value}</text>
  )
  const tick = ({ x, y, payload, index }) => {
    const over = limit && data[index]?.total > limit
    return <text x={x} y={y + 14} textAnchor="middle" fontSize={many ? 11 : 13} fontWeight={over ? 800 : 400} fill={over ? '#ef4444' : '#64748b'}>{payload.value}</text>
  }
  return (
    <div className="h-[260px]" role="img" aria-label="דקות צפייה לפי יום">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 24, right: 0, bottom: 0, left: 0 }} barCategoryGap={many ? '14%' : '22%'}>
          <CartesianGrid vertical={false} stroke="#eeedf5" />
          <XAxis dataKey="day" reversed axisLine={false} tickLine={false} tick={tick} interval={many ? 2 : 0} />
          <YAxis orientation="right" width={36} axisLine={false} tickLine={false} tick={RightAxisTick} />
          <Bar dataKey="within" stackId="m" fill="#6366f1" radius={many ? [3, 3, 0, 0] : [6, 6, 0, 0]} />
          <Bar dataKey="over" stackId="m" fill="#ef4444" radius={many ? [3, 3, 0, 0] : [6, 6, 0, 0]}>
            {!many && <LabelList dataKey="total" content={top} />}
          </Bar>
          {limit && (
            <ReferenceLine y={limit} stroke="#111827" strokeWidth={2} strokeDasharray="6 5"
              label={({ viewBox }) => (
                // right-to-left page: 'end' puts the label's left edge at x, so it sits inside the chart on the left
                <text x={viewBox.x + 2} y={viewBox.y - 8} textAnchor="end" fontSize={12} fontWeight={800} fill="#111827">{`הגבלה: ${limit} דק׳`}</text>
              )} />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
