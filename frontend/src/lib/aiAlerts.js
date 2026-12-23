// What the app sends to the AI server (POST /api/analyze) and what it takes from the answer (#7).
// Sent: the whole export of the period (beforeAI, parsers/analyze.js), with the real usernames. The server hides them, and
// the children's names, before anything goes to OpenAI, and puts them back in the answer (analyze.service.js).
// Taken: the alerts, the short written summary, the topics with their shares, and the level of each search. The score, areas,
// viewing times and every other number always come from parsers/analyze.js.

const same = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const list = (v) => (Array.isArray(v) ? v : [])
const items = (groups) => list(groups).flatMap((g) => list(g?.items))

// beforeAI -> its texts by kind: { message: [{ text, from }], comment, search, video: [{ text }] }. from null = the child wrote it.
function textsOf(b) {
  const plain = (rows, key = 'text') => rows.filter((e) => e?.[key]).map((e) => ({ text: e[key], from: null }))
  return {
    message: list(b.messages ?? b['Direct Messages']).filter((m) => m?.text).map((m) => ({ text: m.text, from: m.fromChild ? null : m.from })),
    comment: plain(list(b.comments ?? b.Comment)),
    search: plain(items(b.searchHistory ?? b.searches ?? b.Activity?.SearchList)),
    video: plain(items(b.watchHistory ?? b.watched), 'title'),
  }
}

// The one request for a report, or null when the export has no text to read (TikTok gives links without titles).
// kidId and childName are only for the server, to hide the name of a saved child and of a new one.
export function buildRequest(beforeAI, { period = null, kidId = null, childName = null } = {}) {
  return Object.values(textsOf(beforeAI)).some((l) => l.length) ? { beforeAI, period, kidId, childName } : null
}

const MAX_SUMMARY = 600 // the prompt asks for one sentence

const LEVELS = ['green', 'yellow', 'red']
const NO_TOPICS = { topics: [], contentBreakdown: null, basis: null }

// The topics as the server checked them (utils/topics.js there), field by field. Without its breakdown, or when the
// numbers do not add up, there are no topics: a wrong chart is worse than none.
function readTopics(answer) {
  const topics = list(answer?.topics).filter((t) => t?.name && typeof t.name === 'string' && LEVELS.includes(t.level) && Number.isInteger(t.percent) && t.percent >= 0)
    .map(({ name, percent, level, why, examples, todo }) => ({ name, percent, level, why: String(why ?? ''), examples: list(examples).filter((e) => typeof e === 'string').slice(0, 3), todo: todo ? String(todo) : null }))
  const { green, yellow, red } = answer?.contentBreakdown ?? {}
  const basis = answer?.basis ? { items: Number(answer.basis.items) || 0, readableOnly: !!answer.basis.readableOnly } : null
  if (!topics.length || green + yellow + red !== 100 || topics.reduce((n, t) => n + t.percent, 0) !== 100) return { ...NO_TOPICS, basis } // basis stays: the report says whether there was anything to read
  return { topics, contentBreakdown: { green, yellow, red }, basis }
}

// The searches the AI rated, only those that are in the export
function readSearches(answer, beforeAI) {
  const real = new Set(textsOf(beforeAI).search.map((s) => s.text))
  return list(answer?.searches).filter((s) => real.has(s?.text) && LEVELS.includes(s.level) && s.count > 0).map(({ text, count, level }) => ({ text, count, level }))
}

// The analysis' searches with the AI's levels: it can raise a level or add a risky search the list had no room for, never lower one
export function mergeSearches(rules, ai) {
  const rank = (s) => LEVELS.indexOf(s.level)
  const found = new Map(ai.map((s) => [s.text, s]))
  const out = rules.map((s) => (found.has(s.text) && rank(found.get(s.text)) > rank(s) ? { ...s, level: found.get(s.text).level } : s))
  const listed = new Set(rules.map((s) => s.text))
  return [...out, ...ai.filter((s) => !listed.has(s.text) && s.level !== 'green')]
    .sort((a, b) => rank(b) - rank(a) || b.count - a.count).slice(0, Math.max(14, rules.length))
}

// The server's answer -> { alerts, summary, topics, contentBreakdown, basis, searches }. summary: the AI's own words for the parent (the server already removed copied
// messages from it), or null.
// alerts: about messages, comments, searches and video titles.
// Each one must point at something that is really in the export: a sender, or a quote. The kind is where the quote was
// found, not what the AI called it (it has no type for a comment or a video). Night and screen time are numbers: not taken.
export function readAnswer(answer, beforeAI) {
  const summary = typeof answer?.summary === 'string' && /\p{L}/u.test(answer.summary) ? same(answer.summary).slice(0, MAX_SUMMARY) : null
  return { alerts: readAlerts(answer, beforeAI), summary, ...readTopics(answer), searches: readSearches(answer, beforeAI) }
}

function readAlerts(answer, beforeAI) {
  const texts = textsOf(beforeAI)
  const find = (rows, quote) => rows.find((e) => same(e.text) === quote) ?? rows.find((e) => same(e.text).includes(quote))
  return list(answer?.alerts).flatMap((a) => {
    if (!a?.title || !['red', 'yellow'].includes(a.level) || ['night', 'limit'].includes(a.type)) return []
    const from = a.from ?? null
    const quote = same(a.quote)
    const kinds = from ? ['message'] : a.type === 'message' ? ['message', 'comment', 'search', 'video'] : ['search', 'video', 'comment', 'message']
    const rows = (kind) => texts[kind].filter((e) => e.from === from)
    const type = kinds.find((kind) => quote && find(rows(kind), quote)) ?? (from && rows('message').length ? 'message' : null)
    if (!type) return []
    const found = quote ? find(rows(type), quote) : undefined
    return [{
      level: a.level, type, short: a.title, title: a.title, detail: String(a.detail ?? ''),
      // the topic of the word list, if it knows this text: mergeAlerts joins alerts on one topic by it
      topic: list(beforeAI.riskWarnings).find((w) => w.text === found?.text && (!from || w.from === from))?.topic ?? null,
      quote: found ? found.text : null,
      highlight: found ? list(a.highlight).filter((h) => h && found.text.includes(h)) : [],
      from,
      suggestion: a.suggestion || null,
    }]
  })
}

// Two alerts about one sender are about different matters when the AI's is red, on another message and on another topic: a
// plan to get drunk must not disappear because the same friend already has an alert about an insult.
const otherMatter = (ai, b) => ai.level === 'red' && ai.quote && b.quote && ai.quote !== b.quote && !(ai.topic && ai.topic === b.topic)

// One alert for each sender (and matter, above), for each quote, and for each topic the child searched or wrote about (a video on that topic is
// another matter: the feed may have chosen it).
const sought = (a) => a.type === 'search' || a.type === 'comment'
const sameMatter = (a, b) => (a.from ? a.from === b.from && !otherMatter(a, b)
  : (a.quote && a.quote === b.quote) || (a.topic && a.topic === b.topic && (a.type === b.type || (sought(a) && sought(b)))))

// The rules' alerts + the AI's. The AI can add an alert or make one more urgent, but never removes or lowers one:
// a missing alert does not mean the AI checked it and disagreed.
export function mergeAlerts(rules, ai) {
  const out = [...rules]
  for (const a of ai) {
    const i = out.findIndex((r) => sameMatter(a, r))
    // a yellow alert about someone a rule alert already names (a group's insults are one alert for all of them) adds nothing
    const named = a.from && a.level === 'yellow' && rules.some((r) => r.detail.includes(a.from))
    if (i < 0) { if (!named) out.push(a) }
    else if (out[i].level === 'yellow' && a.level === 'red') out[i] = { ...a, topic: out[i].topic, why: out[i].why }
  }
  return out
}
