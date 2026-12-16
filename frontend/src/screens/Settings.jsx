import { useState } from 'react'
import { Button, Header, Kicker, Lead, Page, Title } from '../components/ui'
import { words } from '../lib/report'

// Settings for one child, kept on the device with the child (#55):
// age and gender, a daily screen-time limit, and words to follow in the searches.
// Reminder (#34), language (#24) and sharing (#40) have their own issues.
const field = 'min-h-[48px] w-full rounded-xl border border-line bg-white px-3.5 text-base'

export default function Settings({ kid, onSave, onBack }) {
  const [age, setAge] = useState(String(kid.child.age || 9))
  const [gender, setGender] = useState(kid.child.gender || 'f')
  const [limit, setLimit] = useState(kid.prefs?.limitMin ? String(kid.prefs.limitMin) : '')
  const [list, setList] = useState(kid.prefs?.words || [])
  const [word, setWord] = useState('')
  const name = words(kid.child).name

  const add = (e) => {
    e.preventDefault()
    const w = word.trim()
    if (w && !list.includes(w)) setList([...list, w])
    setWord('')
  }
  const save = () => {
    const min = Number(limit)
    onSave({
      child: { ...kid.child, age: Number(age), gender },
      prefs: { limitMin: min > 0 ? Math.round(min) : null, words: list },
    })
  }

  return (
    <>
      <Header />
      <Page>
        <main className="py-8 pb-14">
          <Kicker>הגדרות</Kicker>
          <Title>ההגדרות של {name}</Title>
          <Lead>נשמרות רק במכשיר הזה, ומשפיעות על הדוחות של {name}.</Lead>

          <div className="grid gap-5 rounded-[22px] border border-line bg-white p-5 shadow-[0_10px_30px_rgba(17,24,39,.05)] sm:p-7">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-1.5 font-bold">גיל
                <select className={field} value={age} onChange={(e) => setAge(e.target.value)}>
                  {Array.from({ length: 10 }, (_, i) => String(i + 5)).map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 font-bold">בן או בת
                <select className={field} value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="f">בת</option>
                  <option value="m">בן</option>
                </select>
              </label>
            </div>

            <label className="grid gap-1.5 font-bold">הגבלת זמן מסך ביום, בדקות
              <input className={field} type="number" inputMode="numeric" min="0" step="15" placeholder="למשל 90" value={limit} onChange={(e) => setLimit(e.target.value)} />
              <span className="text-[14px] font-normal text-sub">הדוח משווה את הצפייה בכל יום להגבלה הזאת. ריק = לפי ההגדרה באפליקציה.</span>
            </label>

            <div>
              <b className="mb-1.5 block">מילים למעקב</b>
              <p className="mb-2.5 text-[14px] text-sub">חיפושים עם המילים האלה יסומנו בכתום בבועות החיפושים.</p>
              <form onSubmit={add} className="flex gap-2">
                <input className={field} aria-label="מילה חדשה למעקב" placeholder="למשל: דיאטה" value={word} onChange={(e) => setWord(e.target.value)} />
                <Button type="submit" variant="ghost" className="flex-none">הוספה</Button>
              </form>
              {list.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {list.map((w) => (
                    <li key={w} className="flex items-center gap-1.5 rounded-full bg-[#efeafd] py-1 ps-3 pe-1.5 font-bold text-ind">
                      <bdi>{w}</bdi>
                      <button type="button" aria-label={`הסרת ${w}`} onClick={() => setList(list.filter((x) => x !== w))}
                        className="grid size-7 place-items-center rounded-full hover:bg-white">✕</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button onClick={save} className="w-full sm:w-auto">שמירה</Button>
            <Button variant="ghost" onClick={onBack} className="w-full sm:w-auto">ביטול</Button>
          </div>
        </main>
      </Page>
    </>
  )
}
