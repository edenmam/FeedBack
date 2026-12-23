import { useRef, useState } from 'react'
import { detectExport } from '../lib/readExport'
import { APPS } from '../lib/report'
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
export default function Upload({ form, onForm, onFile, onSample, onBack, onReport, needsFile }) {
  const [over, setOver] = useState(false)
  const [file, setFile] = useState(null)
  // which app the file is from, found by reading it: { state: 'checking' | 'ok' | 'error', app, message }
  const [found, setFound] = useState(null)
  const [asked, setAsked] = useState(false) // pressed the main button with no file, when one is needed
  const input = useRef(null)
  // take the chosen file away and go back to the empty drop zone
  const clear = () => { setFile(null); setFound(null); if (input.current) input.current.value = '' }
  const set = (k) => (e) => onForm({ ...form, [k]: e.target.value })
  const pick = async (f) => {
    if (!f) return
    setFile(f)
    setFound({ state: 'checking' })
    try {
      const app = await detectExport(f)
      setFound(app ? { state: 'ok', app, message: '' }
        : { state: 'error', message: 'לא זיהינו מאיזו אפליקציה הקובץ. בטיקטוק בוחרים JSON, וביוטיוב מורידים את היסטוריית הצפייה.' })
    } catch (e) {
      setFound({ state: 'error', message: e.message })
    }
  }
  const bad = found?.state === 'error'
  const analyse = () => (file ? !bad && found?.state === 'ok' && onFile(file, found.app) : needsFile ? setAsked(true) : onSample())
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

            <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><SubStep>ב</SubStep>בוחרים את הקובץ שהורדתם</h3>
            <label
              onDragOver={(e) => { e.preventDefault(); setOver(true) }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}
              className={`flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[18px] border-2 p-6 text-center transition focus-within:outline-2 focus-within:outline-ind ${
                over ? 'border-solid border-ind bg-ind-soft' : bad ? 'border-solid border-[#fecaca] bg-[#fef2f2]' : file ? 'border-solid border-[#a7f3d0] bg-[#f3fdf8]' : 'border-dashed border-[#d6d1f5] bg-soft'}`}>
              <input ref={input} type="file" accept=".zip,.json" className="sr-only" onChange={(e) => pick(e.target.files[0])} />
              {file ? (
                <>
                  {found?.state === 'ok' ? <AppIcon app={found.app} size={48} />
                    : <span className={`grid size-12 place-items-center rounded-full text-xl font-black text-white ${bad ? 'bg-risk' : 'bg-ok'}`}>{bad ? '!' : '…'}</span>}
                  <b className="text-[17px]"><bdi>{file.name}</bdi></b>
                  <span role="status" className={`text-sm ${bad ? 'font-medium text-[#b91c1c]' : 'text-sub'}`}>
                    {found?.state === 'checking' ? 'בודקים מאיזו אפליקציה הקובץ…'
                      : found?.state === 'ok' ? <><b className="text-[#047857]">✓ זיהינו קובץ מ{APPS[found.app]}</b> · לוחצים כדי להחליף, או מסירים למטה</>
                      : `${found?.message || ''} לוחצים כדי לבחור קובץ אחר.`}
                  </span>
                </>
              ) : (
                <>
                  <span className="grid size-12 place-items-center rounded-full bg-white text-2xl text-ind ring-1 ring-[#dcd7fb]">⇪</span>
                  <b className="text-[17px]">גוררים לכאן את הקובץ</b>
                  <span className="text-sm text-sub">או לוחצים כדי לבחור · ZIP או JSON · נזהה לבד מאיזו אפליקציה</span>
                </>
              )}
            </label>
            {file && (
              <button type="button" onClick={clear}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[15px] font-semibold text-sub transition hover:bg-soft hover:text-risk">
                <span aria-hidden="true">✕</span>הסרת הקובץ
              </button>
            )}
          </StepCard>

          {/* issue #11: privacy note, right before the main button */}
          <p className="mt-5 flex items-start gap-2.5 rounded-[14px] border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-3 text-[15px] text-[#14532d]">
            <span aria-hidden="true">🔒</span>הקובץ משמש להכנת הדו״ח בלבד, והוא לא נשמר במערכת. התוכן שבו (הודעות, חיפושים, תגובות וצפיות) נשלח לבדיקת AI (OpenAI), בלי שמות השולחים.
          </p>

          {/* the one main action on the screen */}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button onClick={analyse} className="w-full sm:w-auto">לניתוח הנתונים לחצו כאן ←</Button>
            <Button variant="ghost" onClick={onBack} className="w-full sm:w-auto">חזרה למדריך →</Button>
            {onReport && <Button variant="ghost" onClick={onReport} className="w-full sm:w-auto">חזרה לדוח →</Button>}
          </div>
          {asked && !file && <p role="alert" className="mt-2.5 text-[15px] font-medium text-[#b91c1c]">קודם בוחרים את הקובץ שהורדתם, ואז אפשר להכין את הדוח.</p>}
          <p className="mt-2.5 text-sm text-sub">{!file ? needsFile ? 'עוד אין קובץ? במדריך מוסבר איך מורידים אותו.' : 'עוד אין קובץ? ננתח קובץ לדוגמה.' : bad ? 'צריך לבחור קובץ אחר כדי להמשיך.' : 'מנתחים את הקובץ ומכינים את הדוח.'}</p>
        </main>
      </Page>
    </>
  )
}
