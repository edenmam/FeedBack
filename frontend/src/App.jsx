import { useState } from 'react'
import { useAnalyze } from './api/useReport'
import Guide from './screens/Guide'
import Upload from './screens/Upload'
import Loading from './screens/Loading'
import Report from './screens/Report'

// Four screens, switched with simple state: guide → upload → loading → report
export default function App() {
  // a #guide / #upload / #report link opens that screen directly (handy for demos)
  const [screen, setScreen] = useState(() => ['upload', 'report'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'guide')
  const [form, setForm] = useState({ name: 'שירה', gender: 'f', age: '9', app: 'tiktok' })
  const [isSample, setIsSample] = useState(true)
  const analyze = useAnalyze()

  const go = (s) => { setScreen(s); history.replaceState(null, '', s === 'loading' ? '#upload' : `#${s}`); window.scrollTo(0, 0) }
  const start = (file) => {
    setIsSample(!file)
    go('loading')
    analyze.mutate(
      { file, platform: form.app, child: { name: form.name.trim() || 'הילד', gender: form.gender, age: Number(form.age) } },
      { onSuccess: () => go('report') },
    )
  }

  if (screen === 'upload')
    return <Upload form={form} onForm={setForm} onFile={start} onSample={() => start(null)} onBack={() => go('guide')} />
  if (screen === 'loading')
    return <Loading error={analyze.isError} onRetry={() => go('upload')} />
  if (screen === 'report')
    return <Report isSample={isSample} onNew={() => go('upload')} />
  return <Guide app={form.app} onApp={(app) => setForm({ ...form, app })} onNext={() => go('upload')} />
}
