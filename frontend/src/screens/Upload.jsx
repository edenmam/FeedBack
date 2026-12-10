import { useState } from 'react'
import { Button, Header, Kicker, Lead, Page, Title } from '../components/ui'

const field = 'mb-4 min-h-[50px] w-full rounded-xl border-2 border-line bg-white px-3.5 text-base focus:border-mag focus:outline-none'

export default function Upload({ form, onForm, onFile, onSample, onBack }) {
  const [over, setOver] = useState(false)
  const set = (k) => (e) => onForm({ ...form, [k]: e.target.value })
  const pick = (f) => f && onFile(f)
  return (
    <>
      <Header />
      <Page>
        <main className="py-8 pb-14">
          <Kicker>שלב 2 מתוך 3</Kicker>
          <Title>מעלים את הקובץ</Title>
          <Lead className="text-[17px]">עוד רגע הדוח מוכן.</Lead>

          <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <div className="card">
              <label className="mb-1.5 block font-bold" htmlFor="kid">שם הילד או הילדה</label>
              <input id="kid" className={field} value={form.name} onChange={set('name')} autoComplete="off" />
              <label className="mb-1.5 block font-bold" htmlFor="gender">בן או בת</label>
              <select id="gender" className={field} value={form.gender} onChange={set('gender')}>
                <option value="m">בן</option><option value="f">בת</option>
              </select>
              <label className="mb-1.5 block font-bold" htmlFor="age">גיל</label>
              <select id="age" className={field} value={form.age} onChange={set('age')}>
                {[5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <label className="mb-1.5 block font-bold" htmlFor="app">אפליקציה</label>
              <select id="app" className={`${field} mb-0`} value={form.app} onChange={set('app')}>
                <option value="tiktok">טיקטוק</option><option value="youtube">יוטיוב</option><option value="instagram">אינסטגרם</option>
              </select>
            </div>

            <div>
              <label
                onDragOver={(e) => { e.preventDefault(); setOver(true) }}
                onDragLeave={() => setOver(false)}
                onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]) }}
                className={`relative flex min-h-[250px] cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] p-6 text-center transition focus-within:outline-2 focus-within:outline-mag ${over ? 'border-[2.5px] border-solid border-mag bg-[#f6ecfd]' : 'border-[2.5px] border-dashed border-[#d8cdf7] bg-[#fcfaff]'}`}>
                <input type="file" accept=".zip,.json" className="sr-only" onChange={(e) => pick(e.target.files[0])} />
                <span className="bg-grad grid size-16 place-items-center rounded-[18px] text-3xl text-white">⇪</span>
                <b className="text-[19px]">גוררים לכאן את הקובץ</b>
                <span className="text-sm text-sub">או לוחצים כדי לבחור · ZIP או JSON</span>
              </label>
              <div className="mt-3.5 flex items-center gap-2 rounded-xl bg-[#ecfdf5] px-3.5 py-2.5 text-sm text-[#065f46]">
                🔒 הקובץ נבדק רק בדפדפן שלך ולא נשמר אצלנו.
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button variant="ghost" onClick={onSample} className="w-full sm:w-auto">לנסות עם קובץ לדוגמה</Button>
                <Button variant="ghost" onClick={onBack} className="w-full sm:w-auto">חזרה למדריך →</Button>
              </div>
            </div>
          </div>
        </main>
      </Page>
    </>
  )
}
