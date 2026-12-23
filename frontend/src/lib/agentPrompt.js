// The Hebrew instructions the parent gives to an AI agent, so it gets the export files from the 3 apps for them.
// The agent is an outside service. The rules keep it to the official export pages, and the parent signs in through the agent's own secure link, never in the chat.
// The formats and dates match the steps in screens/Guide.jsx: change them in both places.

// The one agent the guide offers for now. New users need an invite or join its waitlist (checked December 2026).
// The WhatsApp number is the one Instinct itself gave as its official number. Parents share the child's login there: never change it without checking.
export const AGENT = { name: 'Instinct', url: 'https://app.instinct.com/', whatsapp: '16508702892' }

// Kept short: the whole text travels inside a WhatsApp link, where every Hebrew letter takes 6 characters.
const RULES = `היי! אני הורה, ואני צריך/ה עזרה בהורדת קובצי הנתונים של הילד/ה שלי מטיקטוק, מאינסטגרם ומיוטיוב. דברו איתי בעברית פשוטה, צעד אחד בכל פעם.

כללים
- קודם שאלו אותי: האם אני ההורה או האפוטרופוס, האם הילד/ה יודע/ת, ובאילו אפליקציות יש חשבון. אם אני לא ההורה או שהילד/ה לא יודע/ת, עצרו.
- בלי סיסמאות בצ'אט, רק בקישור המאובטח שלכם. אם צריך אישור בטלפון, כתבו לי על מה ללחוץ.
- ודאו איתי שזה החשבון של הילד/ה.
- רק עמודי ההורדה הרשמיים. אל תקראו הודעות, אל תפתחו את הקבצים ואל תשנו שום דבר בחשבון.

מה לבקש (אם אין כבר בקשה פתוחה)
1. טיקטוק: הגדרות > חשבון > הורדת הנתונים שלך. כל הנתונים, JSON.
2. אינסטגרם: accountscenter.instagram.com > המידע וההרשאות שלך > הורדת המידע שלך. כל המידע, החודש האחרון, JSON.
3. יוטיוב: takeout.google.com. רק YouTube, רק היסטוריה, JSON, פעם אחת, ZIP.

כשקובץ מוכן, עזרו לי להוריד אותו ישירות למכשיר שלי, בלי לפתוח את ה-ZIP: שלחו לי אותו כאן, או כתבו לי איפה מחכה קישור ההורדה. אל תעלו ואל תשלחו אותו לשום מקום אחר, ומחקו את העותק שלכם אחרי שאאשר ששמרתי.`

const WEEKLY = `אחרי הפעם הראשונה, עשו את זה כל שבוע באופן אוטומטי, ביום ובשעה שאבחר: בקשו קבצים חדשים, בדקו פעם ביום עד שהם מוכנים, ושלחו לי תזכורת כשהם מוכנים להורדה. כשאכתוב "עצרו", בטלו ומחקו את פרטי הכניסה ששמרתם.`

const ONCE = 'בסוף, מחקו את פרטי הכניסה ששמרתם.'

export const agentPrompt = ({ weekly = false } = {}) => [RULES, weekly ? WEEKLY : ONCE].join('\n\n')

// Opens the WhatsApp chat with the agent, with the message already written. The parent only presses send.
export const whatsappLink = (text) => `https://wa.me/${AGENT.whatsapp}?text=${encodeURIComponent(text)}`
