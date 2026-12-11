import { Button, Header, Kicker, Lead, Page, StepCard, Stepper, SubStep, Title } from '../components/ui'
import AppIcon from '../components/AppIcon'

// Where to tap in each app; each step shows a mini phone menu with one item highlighted
const GUIDES = {
  tiktok: {
    wait: 'הקובץ מגיע תוך כמה שעות עד יומיים. מורידים אותו ביחד עם הילד, מהחשבון שלו.',
    steps: [
      ['נכנסים לפרופיל ולוחצים על ☰ למעלה', ['בית', 'חברים', 'תיבת דואר', 'פרופיל ☰'], 3],
      ['הגדרות ופרטיות ← חשבון', ['פרטיות', 'חשבון', 'אבטחה', 'התראות'], 1],
      ['הורדת הנתונים שלך', ['פרטי משתמש', 'הורדת הנתונים שלך', 'מחיקת חשבון'], 1],
      ['בוחרים JSON ולוחצים בקשת נתונים', ['TXT', 'JSON', 'כל הנתונים', 'בקשת נתונים'], 1],
      ['כשמוכן: לשונית הורדה ← הורדה', ['בקשה', 'הורדה', 'קובץ ZIP מוכן'], 1],
    ],
  },
  youtube: {
    wait: 'Google שולחת מייל עם קישור, בדרך כלל תוך כמה שעות. מורידים מהחשבון של הילד, ביחד איתו.',
    steps: [
      ['נכנסים ל-takeout.google.com', ['takeout.google.com'], 0],
      ['מבטלים הכול ומסמנים רק YouTube', ['ביטול הבחירה', 'Gmail ☐', 'YouTube ☑', 'Drive ☐'], 2],
      ['אפשרויות ← היסטוריה בפורמט JSON', ['פורמטים', 'היסטוריה: JSON', 'סרטונים ☐'], 1],
      ['שלב הבא ← יצירת ייצוא', ['פעם אחת', 'ZIP', 'יצירת ייצוא'], 2],
      ['מורידים את הקובץ מהמייל', ['Google Takeout', 'הנתונים מוכנים', 'הורדה'], 2],
    ],
  },
  instagram: {
    wait: 'אינסטגרם שולחת התראה כשהקובץ מוכן, לפעמים תוך כמה ימים. מורידים ביחד עם הילד.',
    steps: [
      ['פרופיל ← ☰ ← מרכז החשבונות', ['הגדרות', 'מרכז החשבונות', 'פעילות'], 1],
      ['המידע וההרשאות שלך', ['פרטים אישיים', 'המידע וההרשאות שלך', 'אבטחה'], 1],
      ['הורדת המידע שלך ← הורדה למכשיר', ['העברת מידע', 'הורדת המידע שלך', 'הורדה למכשיר'], 2],
      ['טווח: שבוע אחרון · פורמט: JSON', ['כל הזמנים', 'שבוע אחרון', 'HTML', 'JSON'], 3],
      ['יצירת קובץ ← הורדה כשמוכן', ['יצירת קובץ', 'בתהליך…', 'הורדה'], 2],
    ],
  },
}

const APP_CHIPS = [['tiktok', 'טיקטוק'], ['youtube', 'יוטיוב'], ['instagram', 'אינסטגרם']]

export default function Guide({ app, onApp, onNext }) {
  const g = GUIDES[app]
  return (
    <>
      <Header />
      <Page>
        <main className="py-8 pb-14">
          <Kicker>דוח שבועי להורים</Kicker>
          <Title>להיות בשליטה על התוכן שהילד שלכם צורך</Title>
          <Lead className="text-[17px]">מורידים מהאפליקציה קובץ עם הנתונים, מעלים אותו לכאן, ומקבלים דוח ברור: במה צפה, מתי, ומה כדאי לבדוק.</Lead>

          <Stepper current={1} />

          {/* step 1 in one card, its parts in order: A pick the app, B follow the taps */}
          <StepCard n={1} title="מורידים את הקובץ מהאפליקציה">
          <h3 className="flex items-center gap-2 text-[17px] font-bold"><SubStep>א</SubStep>מאיזו אפליקציה?</h3>
          <div className="mt-3.5 mb-5 flex flex-wrap gap-2.5" role="group" aria-label="בחירת אפליקציה">
            {APP_CHIPS.map(([key, name]) => (
              <button key={key} type="button" aria-pressed={app === key} onClick={() => onApp(key)}
                className={`flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-[14px] border-2 px-4.5 text-base font-bold ${app === key ? 'border-ind bg-[#f5f3ff]' : 'border-line bg-white'}`}>
                <AppIcon app={key} />
                {name}
              </button>
            ))}
          </div>

          <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><SubStep>ב</SubStep>עושים את הצעדים האלה באפליקציה, לפי הסדר</h3>
          <ol className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,165px),1fr))] gap-3.5">
            {g.steps.map(([text, rows, hi], i) => (
              <li key={text} className="flex flex-col gap-3 rounded-[16px] bg-soft p-3.5">
                <div className="flex items-start gap-2.5 font-semibold leading-snug">
                  <span className="grid size-[26px] flex-none place-items-center rounded-full bg-white text-sm font-extrabold text-ind ring-1 ring-[#dcd7fb]">{i + 1}</span>
                  <span>{text}</span>
                </div>
                <div aria-hidden="true" className="mt-auto grid w-[136px] gap-1.5 self-center rounded-[20px] border-[3px] border-[#e2e0ea] bg-white px-2 pt-3.5 pb-2.5">
                  {rows.map((r, k) => (
                    <span key={r} className={`truncate rounded-md px-1.5 py-1 text-[10.5px] leading-tight ${k === hi ? 'bg-ind font-bold text-white' : 'bg-soft text-slate-500'}`}>{r}</span>
                  ))}
                </div>
              </li>
            ))}
          </ol>

          <div className="flex items-start gap-2.5 rounded-[14px] border border-[#fde3b0] bg-[#fff8eb] px-3.5 py-3 text-[15px] text-[#7c4a03]">
            <span>⏳</span><span>{g.wait}</span>
          </div>
          </StepCard>

          {/* the one main action on the screen */}
          <div className="mt-7 flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-4">
            <Button onClick={onNext} className="w-full sm:w-auto">יש לי את הקובץ, לשלב 2 ←</Button>
            <span className="text-sm text-sub">בשלב 2 מעלים את הקובץ ומקבלים את הדוח</span>
          </div>
        </main>
      </Page>
    </>
  )
}
