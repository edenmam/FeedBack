import { useRef, useState } from 'react'
import { detectExport } from '../lib/readExport'
import { APPS } from '../lib/report'
import { addFiles, fileProblems, MAX_FILES } from '../lib/uploadFiles'
import { ageOptions } from '../lib/age'
import AppIcon from '../components/AppIcon'
import { Button, Header, Kicker, Lead, Page, StepCard, Stepper, SubStep, Title } from '../components/ui'

const field = 'min-h-[50px] w-full rounded-xl border-2 border-line bg-white px-3.5 text-base focus:border-ind focus:outline-none'
const Field = ({ id, label, children }) => (
  <div>
    <label className="mb-1.5 block text-[15px] font-semibold" htmlFor={id}>{label}</label>
    {children}
  </div>
)

// Step 2 in order: A who the report is about, B the file, then one main button to analyse
export default function Upload({ form, onForm, onFiles, onSample, onBack, onReport, needsFile }) {
  const [over, setOver] = useState(false)
  // up to 3 files, one per app; which app each is from is found by reading it (lib/uploadFiles.js)
  const [files, setFiles] = useState([])
  const [left, setLeft] = useState(0) // files that had no place
  const [asked, setAsked] = useState(false) // pressed the main button with no file, when one is needed
  const nextId = useRef(0)
  const set = (k) => (e) => onForm({ ...form, [k]: e.target.value })
  const remove = (id) => { setFiles((l) => l.filter((f) => f.id !== id)); setLeft(0) }
  const pick = (chosen) => {
    if (!chosen.length) return
    const next = addFiles(files, chosen.map((file) => ({ id: nextId.current++, file, state: 'checking' })))
    setFiles(next.list)
    setLeft(next.left)
    next.list.filter((f) => f.state === 'checking').forEach(check)
  }
  const check = async ({ id, file }) => {
    let found
    try {
      const app = await detectExport(file)
      found = app ? { state: 'ok', app }
        : { state: 'error', message: 'לא זיהינו מאיזו אפליקציה הקובץ. בטיקטוק בוחרים JSON, וביוטיוב מורידים את היסטוריית הצפייה.' }
    } catch (e) {
      found = { state: 'error', message: e.message }
    }
    setFiles((l) => l.map((f) => (f.id === id ? { ...f, ...found } : f)))
  }
  const problems = fileProblems(files)
  const bad = problems.some(Boolean)
  const ready = !bad && files.every((f) => f.state === 'ok')
  const analyse = () => (files.length ? ready && onFiles(files.map((f) => f.file)) : needsFile ? setAsked(true) : onSample())
  return (
    <>
      <Header />
      <Page>
        <main className="py-8 pb-14">
          <Kicker>דוח להורים</Kicker>
          <Title>עוד רגע הדוח מוכן</Title>
          <Lead className="text-[17px]">ממלאים כמה פרטים, מעלים את הקובץ ומקבלים את הדוח.</Lead>

          <Stepper current={2} />

          <StepCard n={2} title="מעלים את הקובץ">
            <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><SubStep>א</SubStep>על מי הדוח?</h3>
            <div className="mb-7 grid gap-4 sm:grid-cols-3">
              <Field id="kid" label="שם הילד או הילדה">
                <input id="kid" className={field} value={form.name} onChange={set('name')} autoComplete="off" />
              </Field>
              <Field id="gender" label="בן או בת">
                <select id="gender" className={field} value={form.gender} onChange={set('gender')}>
                  <option value="m">בן</option><option value="f">בת</option>
                </select>
              </Field>
              <Field id="age" label="גיל">
                <select id="age" className={field} value={form.age} onChange={set('age')}>
                  {ageOptions(form.age).map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </Field>
            </div>

            <h3 className="flex items-center gap-2 text-[17px] font-bold"><SubStep>ב</SubStep>בוחרים את הקובץ שהורדתם</h3>
            <p className="mt-1 mb-3 text-[15px] text-sub">אפשר להעלות עד 3 קבצים יחד, אחד מכל אפליקציה.</p>

            {files.length > 0 && (
              <ul className="mb-3 grid gap-2.5">
                {files.map((f, i) => (
                  <li key={f.id} className={`flex items-center gap-3 rounded-[14px] border-2 p-3 ${problems[i] ? 'border-[#fecaca] bg-[#fef2f2]' : f.state === 'ok' ? 'border-[#a7f3d0] bg-[#f3fdf8]' : 'border-line bg-soft'}`}>
                    {f.state === 'ok' ? <AppIcon app={f.app} size={40} />
                      : <span aria-hidden="true" className={`grid size-10 shrink-0 place-items-center rounded-full text-lg font-black text-white ${problems[i] ? 'bg-risk' : 'bg-ok'}`}>{problems[i] ? '!' : '…'}</span>}
                    <div className="min-w-0 flex-1">
                      <b className="block text-[16px] break-words"><bdi>{f.file.name}</bdi></b>
                      <span role="status" className={`block text-sm ${problems[i] ? 'font-medium text-[#b91c1c]' : 'text-sub'}`}>
                        {problems[i] || (f.state === 'checking' ? 'בודקים מאיזו אפליקציה הקובץ…' : <b className="text-[#047857]">✓ זיהינו קובץ מ{APPS[f.app]}</b>)}
                      </span>
                    </div>
                    <button type="button" onClick={() => remove(f.id)} aria-label={`הסרת הקובץ ${f.file.name}`}
                      className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[15px] font-semibold text-sub transition hover:text-risk">
                      <span aria-hidden="true">✕</span>הסרה
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {(files.length < MAX_FILES || bad) && (
              <label
                onDragOver={(e) => { e.preventDefault(); setOver(true) }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); pick([...e.dataTransfer.files]) }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[18px] border-2 text-center transition focus-within:outline-2 focus-within:outline-ind ${files.length ? 'min-h-[72px] p-3' : 'min-h-[170px] p-6'} ${
                  over ? 'border-solid border-ind bg-ind-soft' : 'border-dashed border-[#d6d1f5] bg-soft'}`}>
                {/* emptied after each choice, so the same file can be chosen again */}
                <input type="file" multiple accept=".zip,.json" className="sr-only" onChange={(e) => { pick([...e.target.files]); e.target.value = '' }} />
                {files.length ? (
                  <b className="text-[16px] text-ind">{bad ? 'לוחצים כדי לבחור קובץ אחר' : '+ הוספת קובץ מאפליקציה אחרת'}</b>
                ) : (
                  <>
                    <span className="grid size-12 place-items-center rounded-full bg-white text-2xl text-ind ring-1 ring-[#dcd7fb]">⇪</span>
                    <b className="text-[17px]">גוררים לכאן את הקובץ</b>
                    <span className="text-sm text-sub">או לוחצים כדי לבחור · ZIP או JSON · נזהה לבד מאיזו אפליקציה</span>
                  </>
                )}
              </label>
            )}
            {left > 0 && <p role="alert" className="mt-2.5 text-[15px] font-medium text-[#b91c1c]">אפשר להעלות עד 3 קבצים. {left === 1 ? 'קובץ אחד לא נוסף.' : `${left} קבצים לא נוספו.`}</p>}
          </StepCard>

          {/* issue #11: privacy note, right before the main button */}
          <p className="mt-5 flex items-start gap-2.5 rounded-[14px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-3 text-[15px] text-[#14532d]">
            <span aria-hidden="true">🔒</span>הקובץ משמש להכנת הדו״ח בלבד, והוא לא נשמר במערכת. ההודעות שבו נשלחות לבדיקת AI (OpenAI), בלי שמות השולחים.
          </p>

          {/* the one main action on the screen */}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button onClick={analyse} className="w-full sm:w-auto">לניתוח הנתונים לחצו כאן ←</Button>
            <Button variant="ghost" onClick={onBack} className="w-full sm:w-auto">חזרה למדריך →</Button>
            {onReport && <Button variant="ghost" onClick={onReport} className="w-full sm:w-auto">חזרה לדוח →</Button>}
          </div>
          {asked && !files.length && <p role="alert" className="mt-2.5 text-[15px] font-medium text-[#b91c1c]">קודם בוחרים את הקובץ שהורדתם, ואז אפשר להכין את הדוח.</p>}
          <p className="mt-2.5 text-sm text-sub">{!files.length ? needsFile ? 'עוד אין קובץ? במדריך מוסבר איך מורידים אותו.' : 'עוד אין קובץ? ננתח קובץ לדוגמה.' : bad ? 'צריך לבחור קובץ אחר או להסיר אותו כדי להמשיך.' : files.length > 1 ? 'מנתחים את הקבצים ומכינים דוח אחד לכולם.' : 'מנתחים את הקובץ ומכינים את הדוח.'}</p>
        </main>
      </Page>
    </>
  )
}
