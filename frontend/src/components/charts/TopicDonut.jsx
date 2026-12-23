import { memo } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts'
import { level } from '../../lib/report'

// note: `percent` in the label props clashes with our data field, so read the value from the payload
const label = ({ cx, cy, midAngle, innerRadius, outerRadius, payload }) => {
    if (payload.percent < 8) return null
    const r = (innerRadius + outerRadius) / 2
    const a = (-midAngle * Math.PI) / 180
    return (
      <text x={cx + r * Math.cos(a)} y={cy + r * Math.sin(a)} fill={payload.darkText ? '#3b2500' : '#fff'} fontSize={15} fontWeight={800}
        textAnchor="middle" dominantBaseline="middle" pointerEvents="none">
        {payload.percent}%
      </text>
    )
}

// Donut: topics on the inner ring, the traffic-light level of each topic on the outer ring.
// Memoised and not animated after load, so clicking a slice never redraws or flickers the chart.
// total, unit: what the shares are of, in the middle
function TopicDonut({ topics, total, unit, onPick }) {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart accessibilityLayer={false}>
          <Pie data={topics} dataKey="percent" nameKey="name" startAngle={90} endAngle={-270}
            innerRadius="50%" outerRadius="78%" stroke="#fff" strokeWidth={2} labelLine={false} label={label}
            isAnimationActive={false} rootTabIndex={-1} className="cursor-pointer">
            {topics.map((t, i) => <Cell key={t.name} fill={t.color} onClick={() => onPick?.(i)} />)}
          </Pie>
          <Pie data={topics} dataKey="percent" nameKey="name" startAngle={90} endAngle={-270}
            innerRadius="84%" outerRadius="94%" stroke="#fff" strokeWidth={2} isAnimationActive={false}>
            {topics.map((t) => <Cell key={t.name} fill={level(t.level).color} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="text-[34px] font-black leading-none">{total?.toLocaleString('en-US')}</div>
          <div className="text-sm text-sub">{unit}</div>
        </div>
      </div>
    </div>
  )
}

export default memo(TopicDonut)
