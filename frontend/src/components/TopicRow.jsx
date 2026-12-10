import { LevelTag } from './ui'
import { level } from '../lib/report'

// One topic: name, thin bar, %, traffic-light tag. Opens to show why, what to do and examples.
export default function TopicRow({ topic, max, open, onToggle }) {
  const l = level(topic.level)
  const risky = topic.level === 'red'
  return (
    <details open={open} onToggle={(e) => onToggle?.(e.currentTarget.open)} id={`topic-${topic.name}`}
      className="scroll-mt-24 rounded-[14px] border bg-white"
      style={risky ? { borderColor: '#f8b4b4', background: '#fffafa' } : { borderColor: '#e8eaf2' }}>
      <summary className="grid min-h-[56px] cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-3.5 py-3 [&::-webkit-details-marker]:hidden">
        <i className="size-3.5 rounded" style={{ background: topic.color }} />
        <span>
          <b className="block">{topic.name}</b>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded bg-track">
            <i className="block h-full rounded" style={{ width: `${(topic.percent / max) * 100}%`, background: topic.color }} />
          </span>
        </span>
        <span className="font-extrabold tabular-nums">{topic.percent}%</span>
        <LevelTag level={l} />
      </summary>
      <div className="px-3.5 pb-3.5 text-[15px] text-slate-700">
        <p className="my-1.5">{topic.why}</p>
        {topic.todo && <p className="my-1.5"><b>מה עושים:</b> {topic.todo}</p>}
        {topic.examples?.length > 0 && (
          <div className="rounded-[10px] bg-soft px-3 py-2 text-sm">דוגמאות: {topic.examples.join(' · ')}</div>
        )}
      </div>
    </details>
  )
}
