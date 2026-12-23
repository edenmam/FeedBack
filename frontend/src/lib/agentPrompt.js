// The Hebrew message the parent gives to an AI agent: every week it gets the export files from the 3 apps and uploads them to FeedBack.
// The agent is an outside service. The parent signs in through the agent's own secure links, never in the chat.
// The message says openly that the accounts are the child's: the agent decides by itself what it agrees to do with a child's data.

// The one agent the guide offers for now. New users need an invite or join its waitlist (checked December 2026).
// The WhatsApp number is the one Instinct itself gave as its official number. Parents share the child's login there: never change it without checking.
export const AGENT = { name: 'Instinct', url: 'https://app.instinct.com/', whatsapp: '16508702892' }

const SITE = 'https://feedback-6l5r.onrender.com'

// *bold* is WhatsApp's own. Kept short: the whole text travels inside a WhatsApp link, where every Hebrew letter takes 6 characters.
export const agentPrompt = () => `היי!

אני הורה, ואני רוצה שתגדיר עבורי תהליך אוטומטי שבועי לאיסוף נתוני הפעילות והצפייה של הילד/ה שלי ברשתות החברתיות ולהעלאתם לאפליקציית FeedBack.

*1. חיבור לחשבונות*

שלח לי קישורים מאובטחים לחיבור החשבונות של הילד/ה:
- Instagram
- TikTok
- YouTube (דרך Google)

בנוסף, שלח לי קישור מאובטח להתחברות לאפליקציית FeedBack:
${SITE}

*2. הורדת הנתונים – אחת לשבוע*

בכל שבוע יש לאסוף את נתוני שבעת הימים האחרונים בלבד, בפורמט JSON:

- *YouTube:* באמצעות Google Takeout (takeout.google.com). יש לבחור רק את YouTube ואת YouTube Music, ולייצא את הנתונים בפורמט JSON.
- *TikTok:* דרך Profile ← Menu ← Settings and privacy ← Account ← Download your data. יש לבחור JSON ולכלול את נתוני הפעילות והצפייה מהשבוע האחרון.
- *Instagram:* דרך Accounts Center ← Your information and permissions ← Export your information. יש לבחור JSON ולכלול את נתוני הפעילות והצפייה מהשבוע האחרון.

*3. העלאה לאפליקציה*

לאחר הורדת הקבצים, העלה אותם לאפליקציית FeedBack:
${SITE}

ודא שכל הקבצים הועלו בהצלחה.

*4. תזמון ודיווח*

הגדר את התהליך כך שיתבצע אוטומטית אחת לשבוע, ויכלול:
- איסוף נתוני השבוע האחרון מכל הפלטפורמות.
- הורדת הקבצים והעלאתם לאפליקציה.
- שליחת הודעה אליי בסיום התהליך, עם אישור שההעלאה הצליחה או פירוט של בעיות שהתעוררו.

אם נדרשת ממני פעולה ידנית, שלח לי הנחיות ברורות לביצועה.

חשוב: אם פלטפורמה אינה מאפשרת סינון לשבעת הימים האחרונים או ייצוא אוטומטי, דווח לי על כך ואל תניח שהפעולה הושלמה.`

// Opens the WhatsApp chat with the agent, with the message already written. The parent only presses send.
export const whatsappLink = (text) => `https://wa.me/${AGENT.whatsapp}?text=${encodeURIComponent(text)}`
