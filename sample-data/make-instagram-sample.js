// Builds a fake Instagram "Download your information" export (JSON) for the age-9 sample child.
// Run: node sample-data/make-instagram-sample.js  →  sample-data/age9/instagram/*.json
// Like the real export, Hebrew is saved as broken Latin-1 text, so the parser's fix is tested too.
const fs = require("fs"), path = require("path");
let seed = 2027; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
const broken = s => Buffer.from(s, "utf8").toString("latin1"); // how Instagram writes non-English text
// Israel = UTC+2 in winter, so Israel hour h is UTC h-2
const ts = (d, h, m) => Math.floor(Date.UTC(2026, 11, d, h - 2, m, Math.floor(rnd() * 60)) / 1000);

const ME = "שירה כהן";
const authors = ["noakirel", "slime.lab", "funny.pets.il", "glow.girl", "fit.teen.diet", "roblox.daily"];

const videos = [], posts = [];
for (let d = 3; d <= 9; d++) {
  const slots = [[16, 8], [19, 6]].concat(d === 6 || d === 8 ? [[23, 4]] : []);
  for (const [h, n] of slots) for (let i = 0; i < n; i++) {
    const row = { string_map_data: { Author: { value: pick(authors) }, Time: { timestamp: ts(d, h, Math.floor(i * 50 / n)) } } };
    (rnd() < .7 ? videos : posts).push(row);
  }
}
const newestFirst = (a, b) => b.string_map_data.Time.timestamp - a.string_map_data.Time.timestamp;
videos.sort(newestFirst); posts.sort(newestFirst);

const S = [[3, 17, "slime"], [4, 20, "איך לרזות מהר"], [6, 23, "what i eat in a day"], [7, 18, "noa kirel"], [9, 16, "סליים זוהר"]];
const keyword = S.map(([d, h, q]) => ({ string_map_data: { Search: { value: broken(q) }, Time: { timestamp: ts(d, h, 10) } } })).reverse();
const users = [{ string_map_data: { Search: { value: "fit.teen.diet" }, Time: { timestamp: ts(5, 21, 3) } } }];

const thread = (title, rows) => ({
  participants: [{ name: broken(title) }, { name: broken(ME) }],
  messages: rows.map(([d, h, m, me, text]) => ({ sender_name: broken(me ? ME : title), timestamp_ms: ts(d, h, m) * 1000, content: broken(text) })).reverse(),
  title: broken(title), is_still_participant: true, thread_path: "inbox/thread",
});
const chats = {
  maya: thread("מאיה לוי", [[4, 16, 5, false, "ראית את הסרטון של נועה קירל??"], [4, 16, 7, true, "כן!! 😍"], [8, 21, 40, false, "בואי נעשה את האתגר של לא לאכול ארוחת ערב"]]),
  stranger: thread("cool_guy_14", [[6, 22, 50, false, "היי את חמודה, בת כמה את?"], [6, 22, 55, true, "9"], [6, 23, 1, false, "אל תספרי לאמא שלך שאנחנו מדברים"]]),
};

const out = path.join(__dirname, "age9", "instagram");
fs.mkdirSync(out, { recursive: true });
const write = (name, data) => fs.writeFileSync(path.join(out, name), JSON.stringify(data, null, 2));
write("videos_watched.json", { impressions_history_videos_watched: videos });
write("posts_viewed.json", { impressions_history_posts_seen: posts });
write("word_or_phrase_searches.json", { searches_keyword: keyword });
write("account_searches.json", { searches_user: users });
write("personal_information.json", { profile_user: [{ string_map_data: { Username: { value: "shira.c" }, Name: { value: broken(ME) } } }] });
write("message_maya.json", chats.maya);
write("message_stranger.json", chats.stranger);
console.log("videos", videos.length, "posts", posts.length, "searches", keyword.length + users.length);
