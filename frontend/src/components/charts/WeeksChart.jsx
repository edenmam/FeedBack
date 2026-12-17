import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { RightAxisTick } from './axis'

// Hours of watching in each saved week (#21), oldest on the right; the last week is the darker bar.
export default function WeeksChart({ history = [] }) {
  const data = history.map((h, i) => ({
    week: `${+h.to.slice(8, 10)}.${+h.to.slice(5, 7)}`,
    hours: Math.round((h.minutes / 60) * 10) / 10,
    last: i === history.length - 1,
  }))
  const top = ({ x, y, width, value }) => (
    <text x={x + width / 2} y={y - 8} textAnchor="middle" fontSize={13} fontWeight={800} fill="#111827">{value}</text>
  )
  return (
    <div className="h-[220px]" role="img" aria-label={`שעות צפייה ב-${data.length} השבועות האחרונים`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 24, right: 0, bottom: 0, left: 0 }} barCategoryGap="28%">
          <CartesianGrid vertical={false} stroke="#eeedf5" />
          <XAxis dataKey="week" reversed axisLine={false} tickLine={false} tick={{ fontSize: 13, fill: '#64748b' }} />
          <YAxis orientation="right" width={36} axisLine={false} tickLine={false} tick={RightAxisTick} />
          <Bar dataKey="hours" radius={[6, 6, 0, 0]} shape={(p) => <rect x={p.x} y={p.y} width={p.width} height={p.height} rx={6} fill={p.payload.last ? '#4f46e5' : '#c4c5fa'} />}>
            <LabelList dataKey="hours" content={top} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
