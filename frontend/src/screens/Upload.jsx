import { useState } from 'react'
import { Button, Header, Kicker, Lead, Page, StepCard, Stepper, SubStep, Title } from '../components/ui'

const field = 'min-h-[50px] w-full rounded-xl border-2 border-line bg-white px-3.5 text-base focus:border-ind focus:outline-none'
const Field = ({ id, label, children }) => (
  <div>
    <label className="mb-1.5 block text-[15px] font-semibold" htmlFor={id}>{label}</label>
    {children}
  </div>
)

// Step 2 in order: A who the report is about, B the file, then one main button to analyse
export default function Upload({ form, onForm, onFile, onSample, onBack }) {
  const [over, setOver] = useState(false)
  const [file, setFile] = useState(null)
  const set = (k) => (e) => onForm({ ...form, [k]: e.target.value })
  const pick = (f) => f && setFile(f)
  const [agreed, setAgreed] = useState(false)
  const [needAgree, setNeedAgree] = useState(false)
  const f = form.gender === 'f'
  const kidName = form.name?.trim() || (f ? 'הילדה' : 'הילד')
  const analyse = () => {
    if (!agreed) return setNeedAgree(true)
    return file ? onFile(file) : onSample()
  }
  return (
    <>
      <Header />
      <Page>
        <main className="py-8 pb-14">
          <Kicker>דוח שבועי להורים</Kicker>
          <Title>עוד רגע הדוח מוכן</Title>
          <Lead className="text-[17px]">ממלאים כמה פרטים, מעלים את הקובץ ומקבלים את הדוח.</Lead>

          <Stepper current={2} />

          <StepCard n={2} title="מעלים את הקובץ">
            <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><SubStep>א</SubStep>על מי הדוח?</h3>
            <div className="mb-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                  {[5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </Field>
              <Field id="app" label="אפליקציה">
                <select id="app" className={field} value={form.app} onChange={set('app')}>
                  <option value="tiktok">טיקטוק</option><option value="youtube">יוטיוב</option><option value="instagram">אינסטגרם</option>
                </select>
              </Field>
            </div>

            <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><SubStep>ב</SubStep>בוחרים את הקובץ שהורדתם</h3>
            <label
              onDragOver={(e) => { e.preventDefault(); setOver(true) }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}
              className={`flex min-h-[170px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[18px] border-2 p-6 text-center transition focus-within:outline-2 focus-within:outline-ind ${
                over ? 'border-solid border-ind bg-[#f1effd]' : file ? 'border-solid border-[#a7f3d0] bg-[#f3fdf8]' : 'border-dashed border-[#d6d1f5] bg-soft'}`}>
              <input type="file" accept=".zip,.json" className="sr-only" onChange={(e) => pick(e.target.files[0])} />
              {file ? (
                <>
                  <span className="grid size-12 place-items-center rounded-full bg-ok text-xl font-black text-white">✓</span>
                  <b className="text-[17px]"><bdi>{file.name}</bdi></b>
                  <span className="text-sm text-sub">הקובץ מוכן · לוחצים כדי להחליף</span>
                </>
              ) : (
                <>
                  <span className="grid size-12 place-items-center rounded-full bg-white text-2xl text-ind ring-1 ring-[#dcd7fb]">⇪</span>
                  <b className="text-[17px]">גוררים לכאן את הקובץ</b>
                  <span className="text-sm text-sub">או לוחצים כדי לבחור · ZIP או JSON</span>
                </>
              )}
            </label>
          </StepCard>

          {/* issue #11: privacy and consent, right before the main button */}
          <section aria-labelledby="privacy-title" className="mt-5 rounded-[18px] border border-[#bbf7d0] bg-[#f0fdf4] p-4 sm:p-5">
            <h3 id="privacy-title" className="mb-2 flex items-center gap-2 text-[16px] font-bold text-[#065f46]"><span aria-hidden="true">🔒</span>פרטיות ושקיפות</h3>
            <ul className="mb-3 grid gap-1.5 text-[15px] text-[#14532d]">
              <li>• הקובץ משמש להכנת הדו״ח בלבד, הוא לא נשמר במערכת ולא מועבר לאף גורם חיצוני.</li>
              <li>• מורידים את הקובץ <b>ביחד עם {kidName}</b>, מהחשבון {f ? 'שלה' : 'שלו'}, ומסבירים {f ? 'לה' : 'לו'} למה.</li>
            </ul>
            <label className="flex cursor-pointer items-start gap-2.5 text-[15px] font-semibold text-ink">
              <input type="checkbox" checked={agreed} onChange={(e) => { setAgreed(e.target.checked); setNeedAgree(false) }}
                className="mt-0.5 size-5 flex-none cursor-pointer accent-[#5b4be0]" aria-describedby={needAgree ? 'agree-err' : undefined} />
              הורדנו את הקובץ ביחד, ו{kidName} {f ? 'יודעת' : 'יודע'} שאני בודק/ת את הנתונים
            </label>
            {needAgree && <p id="agree-err" role="alert" className="mt-2 text-sm font-semibold text-risk">כדי להמשיך, צריך לסמן את האישור.</p>}
          </section>

          {/* the one main action on the screen */}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button onClick={analyse} className="w-full sm:w-auto">לניתוח הנתונים לחצו כאן ←</Button>
            <Button variant="ghost" onClick={onBack} className="w-full sm:w-auto">חזרה למדריך →</Button>
          </div>
          <p className="mt-2.5 text-sm text-sub">{file ? 'מנתחים את הקובץ ומכינים את הדוח.' : 'עוד אין קובץ? ננתח קובץ לדוגמה.'}</p>
        </main>
      </Page>
    </>
  )
}
