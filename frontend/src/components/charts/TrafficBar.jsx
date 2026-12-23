import { memo } from 'react'
import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { LEVELS } from '../../lib/report'

// One stacked bar: % risky | % attention | % good (green ends up on the right, as in the design).
// The box around the bar rounds both ends, so they are round whichever colours are there.
// Not animated, like the donut, so it is never blank after loading or in the PDF.
function TrafficBar({ split }) {
  const data = [{ name: 'all', red: split.red, yellow: split.yellow, green: split.green }]
  const lbl = (dark) => ({ x, y, width, height, value }) =>
    value >= 6 ? (
      <text x={x + width / 2} y={y + height / 2} textAnchor="middle" dominantBaseline="middle"
        fill={dark ? '#3b2500' : '#fff'} fontSize={15} fontWeight={800}>{value}%</text>
    ) : null
  return (
    <div>
      <div className="h-[46px] overflow-hidden rounded-xl" role="img" aria-label={`${split.green}% טוב, ${split.yellow}% לשים לב, ${split.red}% מסוכן`}>
        {/* a little larger than the box, so the bars' white outline is cut off and the round corners are full colour */}
        <div className="-m-[2px] h-[50px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }} barCategoryGap={0}>
              <XAxis type="number" hide domain={[0, split.red + split.yellow + split.green || 100]} />
              <YAxis type="category" dataKey="name" hide />
              <Bar dataKey="red" stackId="a" isAnimationActive={false} fill={LEVELS.red.color} stroke="#fff" strokeWidth={3}>
                <LabelList dataKey="red" content={lbl(false)} />
              </Bar>
              <Bar dataKey="yellow" stackId="a" isAnimationActive={false} fill={LEVELS.yellow.color} stroke="#fff" strokeWidth={3}>
                <LabelList dataKey="yellow" content={lbl(true)} />
              </Bar>
              <Bar dataKey="green" stackId="a" isAnimationActive={false} fill={LEVELS.green.color} stroke="#fff" strokeWidth={3}>
                <LabelList dataKey="green" content={lbl(false)} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="mt-1.5 flex justify-between text-[13px] text-sub">
        <span>🟢 טוב</span><span>🟡 לשים לב</span><span>🔴 מסוכן</span>
      </div>
    </div>
  )
}

// memoised: clicking topics above never redraws the bar
export default memo(TrafficBar)
