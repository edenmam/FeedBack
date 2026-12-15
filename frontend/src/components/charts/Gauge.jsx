import { Pie, PieChart } from 'recharts'

// Semicircle safety gauge, 0-100 (100 = safest), red → amber → green
export default function Gauge({ value = 0 }) {
  const W = 240, H = 140, cx = 120, cy = 124, R = 104
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className="relative mx-auto" style={{ width: W, height: H }} role="img" aria-label={`ציון בטיחות ${v} מתוך 100`}>
      <PieChart width={W} height={H} margin={{ top: 0, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
        <defs>
          <linearGradient id="gaugeGrad" gradientUnits="userSpaceOnUse" x1={cx - R} x2={cx + R} y1="0" y2="0">
            <stop offset="0" stopColor="#ef4444" />
            <stop offset=".5" stopColor="#f59e0b" />
            <stop offset="1" stopColor="#10b981" />
          </linearGradient>
        </defs>
        <Pie data={[{ v: 1 }]} dataKey="v" cx={cx} cy={cy} startAngle={180} endAngle={0}
          innerRadius={R - 20} outerRadius={R} fill="#eeedf5" stroke="none" cornerRadius={10} isAnimationActive={false} />
        <Pie data={[{ v: 1 }]} dataKey="v" cx={cx} cy={cy} startAngle={180} endAngle={180 - (180 * v) / 100}
          innerRadius={R - 20} outerRadius={R} fill="url(#gaugeGrad)" stroke="none" cornerRadius={10} />
      </PieChart>
      <div className="absolute inset-x-0 bottom-1 text-center">
        <div className="text-5xl font-black leading-none">{v}</div>
        <div className="text-[13px] text-sub">מתוך 100</div>
      </div>
    </div>
  )
}
