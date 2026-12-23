import { useState } from 'react'
import { Button, Header, Kicker, Lead, Page, Title } from '../components/ui'
import ReminderCard from '../components/ReminderCard'
import { words } from '../lib/report'
import { ageFrom, birthdayRange, childAge } from '../lib/age'

// Settings for one child, kept on the device with the child (#55):
// name, birthday (the age is worked out from it) and gender, a daily screen-time limit, and words to follow in the searches.
// Reminder (#34), language (#24) and sharing (#40) have their own issues.
const field = 'min-h-[48px] w-full rounded-xl border border-line bg-white px-3.5 text-base'

export default function Settings({ kid, otherNames = [], onSave, onBack }) {
  const [childName, setChildName] = useState(kid.child.name || '')
  const [birthday, setBirthday] = useState(kid.child.birthday || '')
  const [gender, setGender] = useState(kid.child.gender || 'f')
  const [limit, setLimit] = useState(kid.prefs?.limitMin ? String(kid.prefs.limitMin) : '')
  const [list, setList] = useState(kid.prefs?.words || [])
  const [word, setWord] = useState('')
  const name = words(kid.child).name
  const { min, max } = birthdayRange()
  const age = ageFrom(birthday) ?? (birthday ? null : childAge(kid.child))

  const add = (e) => {
    e.preventDefault()
    const w = word.trim()
    if (w && !list.includes(w)) setList([...list, w])
    setWord('')
  }
  // the name must be filled and different from the other children (an upload finds a child by name)
  const newName = childName.trim()
  const nameError = !newName ? 'צריך למלא שם' : otherNames.includes(newName) ? 'כבר יש ילד/ה עם השם הזה' : ''
  const save = () => {
    if (nameError) return
    const min = Number(limit)
    // keep `age` next to the birthday: the reports and the backend still read child.age
    onSave({
      child: { ...kid.child, name: newName, birthday: birthday || undefined, age: ageFrom(birthday) ?? kid.child.age, gender },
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
            <label className="grid gap-1.5 font-bold">שם
              <input className={field} value={childName} onChange={(e) => setChildName(e.target.value)} autoComplete="off"
                aria-invalid={!!nameError} aria-describedby={nameError ? 'name-error' : undefined} />
              {nameError && <span id="name-error" className="text-[14px] font-normal text-risk">{nameError}</span>}
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid content-start gap-1.5 font-bold">תאריך לידה
                <input className={`${field} h-12`} type="date" value={birthday} onChange={(e) => setBirthday(e.target.value)}
                  min={min} max={max} />
                <span className="text-[14px] font-normal text-sub">
                  {age != null ? `גיל ${age}. ` : ''}{birthday ? 'הגיל מתעדכן לבד בכל יום הולדת.' : 'הגיל מחושב מתאריך הלידה.'}
                </span>
              </label>
              <label className="grid content-start gap-1.5 font-bold">בן או בת
                <select className={`${field} h-12`} value={gender} onChange={(e) => setGender(e.target.value)}>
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
            <Button onClick={save} disabled={!!nameError} className="w-full sm:w-auto">שמירה</Button>
            <Button variant="ghost" onClick={onBack} className="w-full sm:w-auto">ביטול</Button>
          </div>

          <ReminderCard />
        </main>
      </Page>
    </>
  )
}
