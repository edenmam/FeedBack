// Reads an export file in the browser and turns it into the common format (contract 1, docs/contracts.md)
// using the team's own parsers in ../parsers. Nothing leaves the browser here.
import { strFromU8, unzipSync } from 'fflate'
import tiktokSrc from '../../../parsers/tiktok.js?raw'
import youtubeSrc from '../../../parsers/youtube.js?raw'
import instagramSrc from '../../../parsers/instagram.js?raw'

// The parsers are plain scripts (Node require / browser global), so load them as text and take their main function
const load = (src, name) => new Function(`${src}\nreturn ${name}`)()
const parseTikTok = load(tiktokSrc, 'parseTikTok')
const parseYouTube = load(youtubeSrc, 'parseYouTube')
const parseInstagram = load(instagramSrc, 'parseInstagram')

// An error whose message is meant for the parent
export class ExportError extends Error {}

const MSG = {
  empty: 'הקובץ ריק. נסו להוריד אותו שוב מהאפליקציה.',
  type: 'זה לא קובץ שאנחנו מכירים. מעלים את קובץ ה-ZIP או ה-JSON שהורדתם מהאפליקציה.',
  zip: 'לא הצלחנו לפתוח את קובץ ה-ZIP. אולי ההורדה לא הסתיימה? נסו להוריד אותו שוב.',
  json: 'לא הצלחנו לקרוא את הקובץ. ודאו שבחרתם בפורמט JSON כשביקשתם את הנתונים.',
  unknown: 'בקובץ הזה אין את הנתונים שאנחנו צריכים. בטיקטוק בוחרים JSON, וביוטיוב מורידים את היסטוריית הצפייה.',
  noData: 'לא מצאנו בקובץ צפיות או חיפושים מהתקופה האחרונה.',
}

const tryJson = (text) => { try { return JSON.parse(text) } catch { return undefined } }

// [{ path, text }] for every .json inside the upload
async function jsonFiles(file) {
  const buf = new Uint8Array(await file.arrayBuffer())
  if (!buf.length) throw new ExportError(MSG.empty)
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b // "PK"
  if (isZip) {
    let entries
    try { entries = unzipSync(buf, { filter: (f) => f.name.toLowerCase().endsWith('.json') }) } catch { throw new ExportError(MSG.zip) }
    return Object.entries(entries).map(([path, data]) => ({ path: path.toLowerCase(), text: strFromU8(data) }))
  }
  if (!file.name.toLowerCase().endsWith('.json')) throw new ExportError(MSG.type)
  const text = strFromU8(buf)
  // A broken JSON (a download that stopped half way) is a broken file, not an unknown app
  if (tryJson(text) === undefined) throw new ExportError(MSG.json)
  return [{ path: file.name.toLowerCase(), text }]
}

// What is inside, decided by the data itself (field names and links), not by the file name or the app's language:
// - TikTok: one big JSON with TikTok's own section names (VideoList, "Watch History", ...)
// - YouTube (Google Takeout): JSON lists of { header: "YouTube", titleUrl: "https://www.youtube.com/..." };
//   searches have "search_query" in the link
// - Instagram: many small JSON files built from string_map_data / string_list_data / media_map_data
function classify(files) {
  const tiktok = files.find((f) => /"(VideoList|SearchList|ChatHistory|ProfileMap)"/.test(f.text))
  if (tiktok) return { platform: 'tiktok', tiktok }

  let watch, search
  for (const f of files) {
    if (!/youtube\.com|"header"\s*:\s*"YouTube/.test(f.text)) continue
    const list = tryJson(f.text)
    if (!Array.isArray(list) || !list.length) continue
    const yt = list.filter((x) => /youtube/i.test(x?.header || '') || /youtube\.com/.test(x?.titleUrl || ''))
    if (!yt.length) continue
    const searches = yt.filter((x) => /search_query=/.test(x.titleUrl || '')).length
    if (searches > yt.length / 2) search ??= f
    else watch ??= f
  }
  if (watch || search) return { platform: 'youtube', watch, search }

  const insta = files.some((f) => /"(string_map_data|string_list_data|media_map_data|likes_media_likes)"/.test(f.text))
    || files.some((f) => /(^|\/)(your_instagram_activity|personal_information|connections|logged_information)\//.test(f.path))
  if (insta) return { platform: 'instagram' }
  return { platform: null }
}

// Quick look right after the parent picks a file: which app is it from? → 'tiktok' | 'youtube' | 'instagram' | null.
// Throws ExportError for an empty, broken or wrong kind of file, so the upload screen can say so straight away.
export async function detectExport(file) {
  const files = await jsonFiles(file)
  return classify(files).platform
}

// file → contract 1. `child` = { name, gender, age } from the upload form; `days` = 7 (week) or 30 (month)
export async function readExport(file, child, days = 7) {
  const files = await jsonFiles(file)
  const found = classify(files)
  const run = (fn) => {
    try { return fn() } catch (e) { throw new ExportError(/לא נמצאו נתונים/.test(e.message) ? MSG.noData : MSG.json) }
  }
  if (found.platform === 'tiktok') return run(() => parseTikTok(JSON.parse(found.tiktok.text), child, days))
  if (found.platform === 'youtube') {
    if (!found.watch) throw new ExportError('מצאנו רק את היסטוריית החיפוש מיוטיוב. צריך גם את היסטוריית הצפייה (watch-history).')
    return run(() => parseYouTube(JSON.parse(found.watch.text), found.search ? JSON.parse(found.search.text) : [], child, days))
  }
  // Instagram is many small files: the parser picks the ones it knows and skips the rest.
  // It gets the paths too, because newer exports are bare lists that only the file name explains
  if (found.platform === 'instagram') return run(() => parseInstagram(files, child, days))
  throw new ExportError(MSG.unknown)
}
