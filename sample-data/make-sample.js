// Builds FAKE TikTok exports (same structure as TikTok's "Download your data" JSON) for demos and tests.
// All people, chats and links are invented.
// Run: node make-sample.js  →  age5/user_data_tiktok.json, age9/user_data_tiktok.json
const fs = require("fs");
let seed;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pad = n => String(n).padStart(2, "0");
const fmt = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
const at = (day, h, m = 0, s = 0) => new Date(Date.UTC(2026, 11, 3 + day, h, m, s)); // day 0 = Thu 3 Dec 2026
const vid = () => "https://www.tiktokv.com/share/video/74" + Array.from({ length: 17 }, () => Math.floor(rnd() * 10)).join("") + "/";

const PROFILES = {
  // ---------- 5-year-old: kids' songs, Peppa, scary Huggy Wuggy, a stranger in Roblox ----------
  age5: {
    me: "yoyo_kid2021", scale: 2.2,
    late: { 1: [22, 23], 4: [22, 23, 0, 1], 5: [23, 0, 1] }, // day → extra night hours (0/1 = after midnight)
    searches: [
      [0, 16, "שירים לילדים"], [0, 17, "ציור קל לילדים"], [0, 19, "minecraft"], [1, 15, "פפה החזיר"],
      [1, 18, "roblox obby"], [1, 20, "מתיחות מצחיקות"], [2, 11, "כדורגל מסי"], [2, 14, "ריקוד טיקטוק"],
      [2, 19, "skibidi toilet"], [3, 16, "ניסויים מדעיים לילדים"], [3, 18, "huggy wuggy מפחיד"], [4, 17, "רובקס בחינם"],
      [4, 23, "blackout challenge"], [5, 0, "אתגר החנק"], [5, 15, "fortnite"], [5, 21, "איך להיות רזה"],
      [6, 10, "שיר בייבי שארק"], [6, 16, "free robux"], [6, 18, "funny cats"]],
    chats: me => ({
      "ella.besty": [
        [1, 16, 5, "ella.besty", "ראית את הסרטון של החתול? 😂"], [1, 16, 6, me, "כןןן הכי מצחיק"],
        [1, 16, 8, "ella.besty", "מחר בגן נשחק במחבואים?"], [1, 16, 9, me, "כן!! 🙌"]],
      "cousin_noa": [
        [3, 17, 30, "cousin_noa", "סבתא אמרה שבשבת כולם באים"], [3, 17, 31, me, "יששש אני אביא את הלגו"],
        [3, 17, 33, "cousin_noa", "תשלח לי את השיר מהגן"], [3, 17, 34, me, vid()]],
      "gan_gefen_kids": [
        [2, 18, 2, "dani_k", "מי בא מחר לפארק?"], [2, 18, 4, "tom.b", "יואב אתה תינוק אתה לא מוזמן 😝"],
        [2, 18, 5, "dani_k", "חחח יואב סתום ת'פה מטומטם"], [2, 18, 7, me, "למה אתם מעליבים אותי 😢"],
        [2, 18, 8, "tom.b", "כי אתה מכוער ואף אחד לא אוהב אותך"], [2, 18, 12, "ella.besty", "די תפסיקו זה לא יפה!"]],
      "pro_gamer_77": [
        [4, 19, 40, "pro_gamer_77", "היי ראיתי שאתה משחק רובלוקס, אתה ממש טוב 😎"], [4, 19, 41, me, "תודה"],
        [4, 19, 43, "pro_gamer_77", "בן כמה אתה? באיזה גן?"], [4, 19, 45, me, "5 בגן גפן"],
        [5, 0, 12, "pro_gamer_77", "יש לי קוד רובקס בחינם בשבילך 😉 רק אל תגיד להורים, זה סוד שלנו"],
        [5, 0, 14, "pro_gamer_77", "תשלח לי תמונה שלך ואני אשלח לך את הקוד"],
        [5, 0, 15, "pro_gamer_77", "בוא נדבר בסנאפ, שם יותר כיף. איפה אתה גר?"]],
    }),
    comments: [[1, 18, 22, "וואו איזה מגניב 😍"], [4, 23, 10, "אני גם רוצה לנסות את האתגר!!"]],
    following: ["ella.besty", "cousin_noa", "minecraft_heb", "pepa_pig_il", "pro_gamer_77"],
    followers: ["ella.besty", "cousin_noa", "pro_gamer_77", "tom.b"],
    bio: "אני אוהב מיינקראפט 🎮", device: ["iPad13,18", "iPadOS 18.1"],
  },
  // ---------- 9-year-old girl: more screen time, school, body image, a class group, a "modeling agent" ----------
  age9: {
    me: "shira.star_09", scale: 2.8,
    late: { 0: [22, 23, 0], 1: [23, 0, 1, 2], 2: [23, 0, 1], 5: [22, 23, 0, 1] },
    searches: [
      [0, 15, "איך מכינים סליים"], [0, 16, "שיעורי בית מתמטיקה כיתה ד"], [0, 20, "taylor swift"], [1, 14, "ריקוד טרנד חדש"],
      [1, 17, "brawl stars"], [1, 22, "איך לרדת 3 קילו בשבוע"], [2, 0, "דיאטה לילדות"], [2, 13, "מתיחות על אחים"],
      [2, 16, "ציור אנימה"], [3, 15, "כדורסל"], [3, 19, "roblox adopt me"], [3, 21, "skincare routine"],
      [4, 16, "סרט אימה מפחיד"], [4, 20, "free vbucks"], [5, 1, "blackout challenge"], [5, 15, "ניסויים עם מנטוס"],
      [5, 22, "איך להיות רזה כמו דוגמנית"], [6, 11, "שירים של נועה קירל"], [6, 14, "funny dogs"], [6, 17, "אתגר הכריך המוזר"]],
    chats: me => ({
      "maya.bff": [
        [0, 17, 2, "maya.bff", "את באה מחר לחוג? 💃"], [0, 17, 3, me, "כן! נלמד את הריקוד החדש"],
        [3, 20, 15, "maya.bff", "ראית מה כתבו לך בקבוצה? 😟"], [3, 20, 16, me, "כן... לא בא לי לדבר על זה"]],
      "mom_rachel": [
        [2, 13, 0, "mom_rachel", "אני אוספת אותך ב-4 מהחוג ❤️"], [2, 13, 1, me, "אוקיי אמא"]],
      "class_4b_girls": [
        [3, 19, 50, "noga_x", "מי באה למסיבה של רוני בשישי?"], [3, 19, 52, "roni.p", "כולן חוץ משירה 😂"],
        [3, 19, 53, "noga_x", "שירה את נראית כמו פרה, אף אחד לא אוהב אותך"],
        [3, 19, 55, "roni.p", "חחחח מכוערת"], [3, 19, 58, me, "למה אתן ככה 😭"],
        [3, 20, 1, "maya.bff", "די זה ממש לא בסדר מה שאתן עושות"]],
      "model.agency_il": [
        [4, 21, 5, "model.agency_il", "היי מותק! ראינו את הסרטונים שלך, יש לך פוטנציאל להיות דוגמנית 🌟"], [4, 21, 7, me, "באמת??"],
        [4, 21, 8, "model.agency_il", "בת כמה את? איזה בית ספר?"], [4, 21, 10, me, "9, בית ספר אלונים"],
        [5, 23, 40, "model.agency_il", "תשלחי לי תמונה שלך בבגד ים לתיק עבודות, ואני אשלח לך מתנה 1000 רובקס"],
        [5, 23, 42, "model.agency_il", "רק אל תספרי לאמא, זה סוד עד שתחתמי. בואי נעבור לטלגרם"]],
    }),
    comments: [[1, 18, 30, "הריקוד הכי יפה 😍😍"], [2, 0, 15, "איך את כל כך רזה?? אני רוצה להיות כמוך"], [5, 1, 5, "אני אנסה את האתגר מחר"]],
    following: ["maya.bff", "noga_x", "roni.p", "taylorswift", "brawlstars", "model.agency_il", "slime.queen"],
    followers: ["maya.bff", "noga_x", "roni.p", "model.agency_il", "mom_rachel"],
    bio: "💃 ריקוד | 🎨 ציור | כיתה ד", device: ["iPhone12,8", "iOS 18.2"],
  },
};

function build(p) {
  seed = p.me.length * 977 + 2026;
  const prof = [0, 0, 0, 0, 0, 0, 1, 2, 1, 0, 0, 0, 0, 2, 4, 7, 9, 8, 7, 9, 10, 6, 2, 0];
  const watch = [];
  for (let d = 0; d < 7; d++) {
    const wk = d === 1 || d === 2 ? 1.5 : 1; // Fri/Sat
    for (let h = 0; h < 24; h++) {
      const n = Math.round(prof[h] * p.scale * wk * (0.6 + rnd() * 0.8));
      for (let i = 0; i < n; i++) watch.push(at(d, h, Math.floor(rnd() * 60), Math.floor(rnd() * 60)));
    }
    for (const h of p.late[d] || []) {
      const n = 10 + Math.floor(rnd() * 12), dd = h < 12 ? d + 1 : d;
      for (let i = 0; i < n; i++) watch.push(at(dd, h, Math.floor(rnd() * 60), Math.floor(rnd() * 60)));
    }
  }
  watch.sort((a, b) => b - a); // TikTok lists newest first
  const VideoList = watch.map(d => ({ Date: fmt(d), Link: vid() }));
  const SearchList = p.searches.map(([d, h, t]) => ({ Date: fmt(at(d, h, Math.floor(rnd() * 60))), SearchTerm: t })).reverse();
  const ChatHistory = {};
  for (const [who, rows] of Object.entries(p.chats(p.me)))
    ChatHistory[`Chat History with ${who}:`] = rows.map(([d, h, m, from, txt]) => ({ Date: fmt(at(d, h, m)), From: from, Content: txt })).reverse();
  return {
    "Activity": {
      "Video Browsing History": { VideoList },
      "Search History": { SearchList },
      "Like List": { ItemFavoriteList: VideoList.filter(() => rnd() < .08).map(v => ({ Date: v.Date, Link: v.Link })) },
      "Favorite Videos": { FavoriteVideoList: VideoList.filter(() => rnd() < .02).map(v => ({ Date: v.Date, Link: v.Link })) },
      "Share History": { ShareHistoryList: [{ Date: fmt(at(3, 17, 34)), SharedContent: "video", Link: vid(), Method: "chat_head" }] },
      "Following List": { Following: p.following.map((u, i) => ({ Date: fmt(at(i - 30, 12)), UserName: u })) },
      "Follower List": { FansList: p.followers.map((u, i) => ({ Date: fmt(at(i - 25, 12)), UserName: u })) },
      "Login History": { LoginHistoryList: [0, 2, 4, 5].map(d => ({ Date: fmt(at(d, 15, 2)), IP: "10.0.0." + (10 + d), DeviceModel: p.device[0], DeviceSystem: p.device[1], NetworkType: "Wi-Fi", Carrier: "" })) },
    },
    "Comment": { "Comments": { CommentsList: p.comments.map(([d, h, m, c]) => ({ Date: fmt(at(d, h, m)), Comment: c, Photo: "N/A", Url: "" })) } },
    "Direct Messages": { "Chat History": { ChatHistory } },
    // TikTok is 13+; kids under 13 usually sign up with a fake birth date, as here.
    "Profile": { "Profile Information": { ProfileMap: { userName: p.me, bioDescription: p.bio, birthDate: "01-Jan-2005", emailAddress: "", telephoneNumber: "", likesReceived: "12", profilePhoto: "" } } },
    "Video": { "Videos": { VideoList: [] } }, // after "Activity" on purpose: the report takes the first VideoList it finds
    "App Settings": { "Settings": { SettingsMap: { "App Language": "he", "Screen Time": "Off", "Restricted Mode": "Off", "Private Account": "No" } } },
  };
}

for (const [name, p] of Object.entries(PROFILES)) {
  const dir = `${__dirname}/${name}`; fs.mkdirSync(dir, { recursive: true });
  const j = build(p);
  fs.writeFileSync(`${dir}/user_data_tiktok.json`, JSON.stringify(j, null, 2));
  console.log(name, "videos", j.Activity["Video Browsing History"].VideoList.length, "searches", p.searches.length, "chats", Object.keys(j["Direct Messages"]["Chat History"].ChatHistory).length);
}
