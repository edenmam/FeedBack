import { Button, Header, Kicker, Lead, Page, StepCard, Stepper, SubStep, Title } from '../components/ui'
import AppIcon from '../components/AppIcon'
import AgentCard from '../components/AgentCard'

// A web address inside Hebrew text: always left-to-right and on its own, so it never breaks or flips
const Url = ({ children }) => (
  <bdi dir="ltr" className="my-1 inline-block whitespace-nowrap rounded-md bg-white px-1.5 py-0.5 text-[14px] font-bold text-ind ring-1 ring-[#dcd7fb]">{children}</bdi>
)
// The exact words to look for on the screen
const Tap = ({ children }) => <b className="font-bold text-ink">״{children}״</b>

// Each app: 5 steps, each a short title, one line on what to tap, and a mini phone screen with that item highlighted.
// `warn` marks the one step people get wrong. Menu names change a little between app versions.
// `link` opens the app's data download page directly, which skips the first 2 steps (#36).
// Only YouTube has one: checked on a phone, the TikTok and Instagram links open the app's home instead.
const GUIDES = {
  tiktok: {
    // no link: on a phone the TikTok web link just opens the app's home screen, not the download page
    steps: [
      { t: 'פרופיל ← ☰', d: 'בטלפון של הילד/ה, בפינה העליונה.', m: [['בית', 'חברים', 'תיבת דואר', 'פרופיל ☰'], 3] },
      { t: 'הגדרות ופרטיות ← חשבון', d: <>בגרסאות מסוימות: <Tap>ניהול חשבון</Tap>.</>, m: [['פרטיות', 'חשבון', 'אבטחה'], 1] },
      { t: 'הורדת הנתונים שלך', d: <>לשונית <Tap>בקשת נתונים</Tap>.</>, m: [['פרטי משתמש', 'הורדת הנתונים שלך', 'מחיקת חשבון'], 1] },
      { t: 'בוחרים JSON ← בקשת נתונים', d: 'כל הנתונים, בפורמט JSON.', warn: 'JSON ולא TXT', m: [['TXT', 'JSON', 'כל הנתונים', 'בקשת נתונים'], 1] },
      { t: 'כשמוכן: הורדת נתונים ← הורדה', d: 'מגיעה התראה. יש 4 ימים להוריד.', m: [['בקשת נתונים', 'הורדת נתונים', 'הורדה'], 2] },
    ],
    wait: 'הקובץ מוכן בדרך כלל תוך כמה שעות, לפעמים כמה ימים. מעלים אותו כמו שהוא, בלי לפתוח את ה-ZIP.',
  },
  youtube: {
    link: 'https://takeout.google.com/settings/takeout/custom/youtube',
    steps: [
      { t: 'פותחים את Google Takeout', d: <>בדפדפן, בחשבון של הילד/ה:<br /><Url>takeout.google.com</Url></>, m: [['takeout.google.com'], 0] },
      { t: 'מסמנים רק YouTube', d: <><Tap>ביטול הבחירה</Tap>, ואז ✓ ליד YouTube.</>, m: [['ביטול הבחירה', 'Gmail ☐', 'YouTube ☑'], 2] },
      { t: 'היסטוריה בפורמט JSON', d: <><Tap>פורמטים מרובים</Tap> ← בשורה <Tap>היסטוריה</Tap> בוחרים JSON.</>, warn: 'ברירת המחדל היא HTML', m: [['פורמטים מרובים', 'היסטוריה: JSON', 'אישור'], 1] },
      { t: 'השלב הבא ← יצירת ייצוא', d: 'משאירים: פעם אחת, ZIP.', m: [['פעם אחת', '‎.zip', 'יצירת ייצוא'], 2] },
      { t: 'מורידים מהמייל', d: <>במייל מ-Google: <Tap>הורדת הקבצים</Tap>.</>, m: [['Google Takeout', 'הנתונים מוכנים', 'הורדה'], 2] },
    ],
    wait: 'בדרך כלל כמה דקות עד כמה שעות. מעלים את קובץ ה-ZIP כמו שהוא.',
  },
  instagram: {
    // no link: same as TikTok, on a phone it opens the app instead of the download page
    steps: [
      { t: 'פרופיל ← ☰ ← מרכז החשבונות', d: 'בטלפון של הילד/ה.', m: [['הגדרות', 'מרכז החשבונות', 'פעילות'], 1] },
      { t: 'המידע וההרשאות שלך', d: <>ואז <Tap>הורדת המידע שלך</Tap>.</>, m: [['פרטים אישיים', 'המידע וההרשאות שלך', 'אבטחה'], 1] },
      { t: 'הורדה למכשיר', d: <><Tap>כל המידע הזמין</Tap> ← הורדה למכשיר.</>, m: [['העברת מידע', 'הורדת המידע שלך', 'הורדה למכשיר'], 2] },
      { t: 'החודש האחרון · JSON', d: 'טווח, פורמט, ואז יצירת קבצים.', warn: 'JSON ולא HTML', m: [['החודש האחרון', 'HTML', 'JSON', 'יצירת קבצים'], 2] },
      { t: 'כשמוכן: הורדה', d: 'מגיעה התראה ומייל.', m: [['יצירת קובץ', 'בתהליך…', 'הורדה'], 2] },
    ],
    wait: 'זה יכול לקחת מכמה שעות ועד כמה ימים. הקובץ זמין להורדה רק לכמה ימים.',
  },
}

const APP_CHIPS = [['tiktok', 'טיקטוק'], ['youtube', 'יוטיוב'], ['instagram', 'אינסטגרם']]

export default function Guide({ app, onApp, onNext, kids }) {
  const g = GUIDES[app]
  return (
    <>
      <Header />
      <Page>
        <main className="py-8 pb-14">
          <Kicker>דוח להורים</Kicker>
          <Title>להיות בשליטה על התוכן שהילד שלכם צורך</Title>
          <Lead className="text-[17px]">מורידים מהאפליקציה קובץ עם הנתונים, מעלים אותו לכאן, ומקבלים דוח ברור: במה צפה, מתי, ומה כדאי לבדוק.</Lead>

          <Stepper current={1} />

          {/* step 1 in one card, its parts in order: A pick the app, B follow the taps */}
          <StepCard n={1} title="מורידים את הקובץ מהאפליקציה">
          <AgentCard kids={kids} />

          <p className="mb-4 text-[15px] font-bold text-sub">או מורידים לבד:</p>
          <h3 className="flex items-center gap-2 text-[17px] font-bold"><SubStep>א</SubStep>מאיזו אפליקציה?</h3>
          <div className="mt-3.5 mb-5 flex flex-wrap gap-2.5" role="group" aria-label="בחירת אפליקציה">
            {APP_CHIPS.map(([key, name]) => (
              <button key={key} type="button" aria-pressed={app === key} onClick={() => onApp(key)}
                className={`flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-[14px] border-2 px-4.5 text-base font-bold ${app === key ? 'border-ind bg-[#eef2ff]' : 'border-line bg-white'}`}>
                <AppIcon app={key} />
                {name}
              </button>
            ))}
          </div>

          <h3 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><SubStep>ב</SubStep>עושים את הצעדים האלה, לפי הסדר</h3>

          {/* shortcut: open the download page directly and skip steps 1-2 */}
          {g.link && <a href={g.link} target="_blank" rel="noopener noreferrer"
            className="mb-4 flex min-h-[52px] items-center justify-between gap-3 rounded-[14px] border-2 border-ind bg-[#eef2ff] px-4 py-3 font-bold text-ind">
            <span>
              ⚡ קיצור דרך: פותחים ישר את עמוד ההורדה
              <span className="block text-[14px] font-normal text-slate-600">ומדלגים על צעדים 1 ו-2. פותחים בטלפון של הילד/ה, בחשבון שלו או שלה.</span>
            </span>
            <span aria-hidden="true">↗</span>
          </a>}

          {g.soon && (
            <p className="mb-4 flex items-start gap-2.5 rounded-[14px] border border-[#fde3b0] bg-[#fff8eb] px-3.5 py-3 text-[15px] text-[#7c4a03]">
              <span aria-hidden="true">ℹ️</span><span>{g.soon}</span>
            </p>
          )}

          <ol className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-3.5">
            {g.steps.map((st, i) => (
              <li key={st.t} className="flex flex-col gap-2.5 rounded-[16px] bg-soft p-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="grid size-[26px] flex-none place-items-center rounded-full bg-white text-sm font-extrabold text-ind ring-1 ring-[#dcd7fb]">{i + 1}</span>
                  <b className="font-semibold leading-snug">{st.t}</b>
                </div>
                <p className="-mt-1 text-[14px] leading-snug text-slate-600">{st.d}</p>
                {st.warn && (
                  <span className="self-start rounded-lg bg-[#fef2f2] px-2 py-1 text-[13px] font-bold text-[#b91c1c]">⚠️ {st.warn}</span>
                )}
                {/* mini phone screen: the item to tap is highlighted */}
                <div aria-hidden="true" className="mt-auto grid w-[136px] gap-1.5 self-center rounded-[20px] border-[3px] border-[#e2e0ea] bg-white px-2 pt-3.5 pb-2.5">
                  {st.m[0].map((r, k) => (
                    <span key={r} className={`truncate rounded-md px-1.5 py-1 text-[10.5px] leading-tight ${k === st.m[1] ? 'bg-ind font-bold text-white' : 'bg-soft text-slate-500'}`}>{r}</span>
                  ))}
                </div>
              </li>
            ))}
          </ol>

          <div className="flex items-start gap-2.5 rounded-[14px] border border-[#fde3b0] bg-[#fff8eb] px-3.5 py-3 text-[15px] text-[#7c4a03]">
            <span aria-hidden="true">⏳</span><span>{g.wait}</span>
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
