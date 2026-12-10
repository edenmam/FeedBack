import { Pie, PieChart } from 'recharts'

// Small progress ring: share is 0-1 (values above 1 show as a full ring)
export default function Ring({ share = 0, color, size = 84 }) {
  const p = Math.max(0.03, Math.min(1, share))
  const c = size / 2
  return (
    <div className="flex-none" style={{ width: size, height: size }} aria-hidden="true">
    <PieChart width={size} height={size} margin={{ top: 0, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
      <Pie data={[{ v: 1 }]} dataKey="v" cx={c} cy={c} innerRadius={c - 12} outerRadius={c - 2}
        fill="#eeedf5" stroke="none" isAnimationActive={false} />
      <Pie data={[{ v: 1 }]} dataKey="v" cx={c} cy={c} startAngle={90} endAngle={90 - 360 * p}
        innerRadius={c - 12} outerRadius={c - 2} fill={color} stroke="none" cornerRadius={6} />
    </PieChart>
    </div>
  )
}
