// Shared labels, colours and small calculations for the report

export const LEVELS = {
  green: { label: 'טוב', color: '#10b981', soft: '#ecfdf5' },
  yellow: { label: 'לשים לב', color: '#f59e0b', soft: '#fffbeb' },
  red: { label: 'מסוכן', color: '#ef4444', soft: '#fef2f2' },
}
export const level = (l) => LEVELS[l] || LEVELS.green
export const LEVEL_ORDER = { red: 0, yellow: 1, green: 2 }

export const C = { ink: '#111827', sub: '#64748b', track: '#eeedf5', purple: '#6366f1', ind: '#6366f1', indDark: '#4f46e5' }

// Topic colours: calm brand tones for ordinary topics, coral and rose for risky ones
const CALM = ['#6366f1', '#818cf8', '#38bdf8', '#14b8a6', '#4338ca', '#a5b4fc', '#0ea5e9']
const HOT = ['#f25c6e', '#e11d48', '#fb7185']
// "אחר" = videos we could not match to a topic: we don't know what is in them, so the report shows them in yellow, not as good.
// Only the display changes: the safety score and saved reports keep the analysis' own level.
const OTHER = 'אחר'
const OTHER_COLOR = '#fbbf24'
export function colorTopics(topics = []) {
  let c = 0
  let h = 0
  return topics.map((t) => {
    if (t.level === 'red') return { ...t, color: HOT[h++ % HOT.length] }
    if (t.name === OTHER) return { ...t, level: 'yellow', color: OTHER_COLOR, darkText: true }
    return { ...t, color: CALM[c++ % CALM.length] }
  })
}

export const APPS = { tiktok: 'טיקטוק', youtube: 'יוטיוב', instagram: 'אינסטגרם' }
// The app or apps of a report, in Hebrew. A report of several apps has platform "combined" and the list in `platforms`.
export function appNames(r) {
  const names = (r?.platforms ?? [r?.platform]).map((p) => APPS[p]).filter(Boolean)
  return names.length ? names.join(', ') : r?.platform === 'combined' ? 'כמה אפליקציות' : ''
}
// Words that change with the report's period
export const PERIODS = {
  week: { label: 'שבועי', this: 'השבוע', inThe: 'בשבוע', days: 7, prev: 'השבוע הקודם', inPrev: 'בשבוע הקודם', next: 'בעוד שבוע' },
  month: { label: 'חודשי', this: 'החודש', inThe: 'בחודש', days: 30, prev: 'החודש הקודם', inPrev: 'בחודש הקודם', next: 'בעוד חודש' },
}
export const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
export const isNight = (h) => h >= 23 || h < 6

export function fmtDate(iso) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('he-IL', { day: 'numeric', month: 'long' })
}

// Hebrew words that change with the child's gender
export function words(child = {}) {
  const f = child.gender === 'f'
  const name = child.name?.trim() || (f ? 'הילדה' : 'הילד') // fallback when no name was typed
  return { name, watched: f ? 'צפתה' : 'צפה', searched: f ? 'מה היא חיפשה' : 'מה הוא חיפש', kid: f ? 'בת' : 'בן' }
}

// Share of topics by traffic-light level, in %
export function levelSplit(topics = []) {
  const sum = { green: 0, yellow: 0, red: 0 }
  topics.forEach((t) => (sum[t.level] = (sum[t.level] || 0) + t.percent))
  const all = sum.green + sum.yellow + sum.red || 1
  return Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, Math.round((v / all) * 100)]))
}
