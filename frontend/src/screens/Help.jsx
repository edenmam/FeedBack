import { Button, Header, Kicker, Lead, Page, Title } from '../components/ui'

// What to do when something in the report is worrying (#54).
// We only link to the national center's own public channels (מוקד 105); there is no chat or partnership of ours.
const CENTER = [
  { icon: '📞', label: 'חיוג ל-105', sub: 'כל שעות היממה, מכל טלפון', href: 'tel:105' },
  { icon: '💬', label: 'וואטסאפ של המוקד', sub: '052-1210105', href: 'https://wa.me/972521210105' },
  { icon: 'ℹ️', label: 'האתר של המוקד', sub: 'דיווח בטופס ומידע להורים', href: 'https://www.gov.il/he/departments/units/105_call_center' },
]

const TIPS = [
  { icon: '🚨', t: 'זר פונה לילד', d: 'לא למחוק את השיחה: צילומי מסך עוזרים למוקד. לחסום את המשתמש, ולהגיד לילד שהוא לא אשם ושטוב שסיפר.' },
  { icon: '👥', t: 'חרם או בריונות בקבוצה', d: 'לשאול איך הוא מרגיש לפני שמחפשים אשמים. לשמור צילומי מסך, ולפנות למחנכת או ליועצת. אם יש איומים או תמונות, לפנות ל-105.' },
  { icon: '🥗', t: 'דיאטות ודימוי גוף', d: 'לא להגיב על משקל ועל אוכל. לשאול מה ראה ומה חשב על זה. אם יש שינוי באכילה או במצב הרוח, לפנות לרופאת הילדים.' },
]

export default function Help({ onBack }) {
  return (
    <>
      <Header />
      <Page>
        <main className="py-8 pb-14">
          <Kicker>עזרה</Kicker>
          <Title>משהו בדוח מדאיג אותך?</Title>
          <Lead>קודם כול לנשום. רוב הדברים נפתרים בשיחה רגועה. ואם צריך עזרה, יש למי לפנות.</Lead>

          <section className="rounded-[22px] border border-line bg-white p-5 shadow-[0_10px_30px_rgba(17,24,39,.05)] sm:p-7">
            <h2 className="text-[clamp(20px,2.4vw,24px)] font-extrabold">מוקד 105</h2>
            <p className="mb-4 text-sub">המוקד הלאומי להגנה על ילדים ברשת. אפשר לפנות גם בלי להיות בטוחים שזו בעיה.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {CENTER.map((c) => (
                <a key={c.label} href={c.href} target={c.href.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer"
                  className="flex min-h-[64px] items-center gap-3 rounded-[14px] border-2 border-ind bg-[#eef2ff] px-4 py-3 text-ind">
                  <span aria-hidden="true" className="text-xl">{c.icon}</span>
                  <span>
                    <b className="block">{c.label}</b>
                    <bdi className="text-[14px] text-slate-600">{c.sub}</bdi>
                  </span>
                </a>
              ))}
            </div>
          </section>

          <h2 className="mt-8 mb-3 text-[clamp(20px,2.4vw,24px)] font-extrabold">מה עושים כש...</h2>
          <ul className="grid gap-3.5 md:grid-cols-3">
            {TIPS.map((tip) => (
              <li key={tip.t} className="rounded-[16px] bg-soft p-4">
                <b className="mb-1.5 flex items-center gap-2"><span aria-hidden="true">{tip.icon}</span>{tip.t}</b>
                <p className="text-[15px] leading-relaxed text-slate-700">{tip.d}</p>
              </li>
            ))}
          </ul>

          <Button variant="ghost" onClick={onBack} className="mt-8 w-full sm:w-auto">→ חזרה לדוח</Button>
        </main>
      </Page>
    </>
  )
}
