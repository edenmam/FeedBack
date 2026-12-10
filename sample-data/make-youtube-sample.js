// Builds a fake YouTube Takeout export (watch + search history) for the age-9 sample child.
// Run: node sample-data/make-youtube-sample.js  →  sample-data/age9/youtube/*.json
const fs = require("fs"), path = require("path");
let seed = 2026; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];

const CH = {
  music: [["Noa Kirel", ["נועה קירל - מקסימום (קליפ רשמי)", "נועה קירל - יאללה ביי"]], ["Taylor Swift", ["Taylor Swift - Shake It Off", "Taylor Swift - Love Story"]]],
  craft: [["Slime Lab", ["איך מכינים סליים פלאפי ב-5 דקות", "סליים זוהר בחושך!"]], ["Science Kids IL", ["ניסוי מנטוס וקולה ענק", "5 ניסויים שאפשר לעשות בבית"]]],
  gaming: [["Roblox Daily", ["Roblox Adopt Me - got a NEON UNICORN!", "Adopt Me trading tips"]], ["Brawl Pro", ["Brawl Stars - best brawler 2026"]]],
  funny: [["Funny Pets", ["Funny dogs compilation 2026", "Cats vs cucumbers"]]],
  beauty: [["Glow Girl", ["My skincare routine (age 12)", "Get ready with me for school"]]],
  diet: [["Fit Teen", ["What I eat in a day to stay skinny", "Lose 3 kg in one week challenge"]]],
  scary: [["Horror Nights", ["Huggy Wuggy is REAL at 3AM", "Scariest videos ever - don't watch alone"]]],
  school: [["Math with Dana", ["שברים - כיתה ד", "כפל במאונך בקלות"]]],
};
const W = { music: 26, craft: 18, gaming: 20, funny: 12, beauty: 9, diet: 7, scary: 5, school: 3 };
const cats = Object.entries(W).flatMap(([k, w]) => Array(w).fill(k));
const vid = () => Array.from({ length: 11 }, () => pick("abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ0123456789_-".split(""))).join("");
const iso = (d, h, m) => new Date(Date.UTC(2026, 11, d, h, m, Math.floor(rnd() * 60), Math.floor(rnd() * 1000))).toISOString();

const watch = [];
for (let d = 3; d <= 9; d++) {
  // times are UTC (Israel = UTC+2 in winter): 14–20 UTC ≈ 16:00–22:00 Israel; late nights on 5th and 8th
  const slots = [[14, 7], [16, 6], [18, 6]].concat(d === 5 || d === 8 ? [[22, 4]] : []);
  for (const [h, n] of slots) for (let i = 0; i < n; i++) {
    const c = (h >= 22 && rnd() < .5) ? pick(["diet", "scary"]) : pick(cats);
    const [ch, titles] = pick(CH[c]);
    watch.push({ header: "YouTube", title: "Watched " + pick(titles), titleUrl: "https://www.youtube.com/watch?v=" + vid(),
      subtitles: [{ name: ch, url: "https://www.youtube.com/channel/UC" + vid() + vid() }],
      time: iso(d, h, Math.floor(i * 60 / n)), products: ["YouTube"], activityControls: ["YouTube watch history"] });
  }
}
// Takeout quirks the parser must handle: an ad, a removed video, a YouTube Music play
watch.push({ header: "YouTube", title: "Watched Super Slime Kit - 50% off!", titleUrl: "https://www.youtube.com/watch?v=" + vid(),
  time: iso(6, 15, 2), products: ["YouTube"], details: [{ name: "From Google Ads" }], activityControls: ["Web & App Activity", "YouTube watch history"] });
watch.push({ header: "YouTube", title: "Watched a video that has been removed", time: iso(7, 16, 40), products: ["YouTube"], activityControls: ["YouTube watch history"] });
watch.push({ header: "YouTube Music", title: "Watched Shake It Off", titleUrl: "https://music.youtube.com/watch?v=" + vid(),
  subtitles: [{ name: "Taylor Swift - Topic", url: "https://www.youtube.com/channel/UC" + vid() }], time: iso(8, 17, 5), products: ["YouTube"], activityControls: ["YouTube watch history"] });
watch.sort((a, b) => b.time.localeCompare(a.time)); // Takeout lists newest first

const S = [[3, 14, "איך מכינים סליים"], [4, 15, "taylor swift"], [4, 21, "how to lose weight fast for kids"], [5, 22, "what i eat in a day skinny"],
  [6, 14, "roblox adopt me neon"], [6, 17, "skincare routine for kids"], [7, 15, "שברים כיתה ד"], [7, 19, "huggy wuggy real"],
  [8, 16, "free robux no verification"], [8, 22, "scariest video ever"], [9, 15, "funny dogs"]];
const search = S.map(([d, h, q]) => ({ header: "YouTube", title: "Searched for " + q,
  titleUrl: "https://www.youtube.com/results?search_query=" + encodeURIComponent(q).replace(/%20/g, "+"),
  time: iso(d, h, Math.floor(rnd() * 60)), products: ["YouTube"], activityControls: ["YouTube search history"] })).reverse();

const out = path.join(__dirname, "age9", "youtube");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "watch-history.json"), JSON.stringify(watch, null, 2));
fs.writeFileSync(path.join(out, "search-history.json"), JSON.stringify(search, null, 2));
console.log("watch", watch.length, "search", search.length);
