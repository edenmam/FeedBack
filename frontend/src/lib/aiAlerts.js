// What the app sends to the AI server (POST /api/analyze) and what it takes from the answer (#7).
// Sent: the whole export of the period (beforeAI, parsers/analyze.js), with the real usernames. The server hides them, and
// the children's names, before anything goes to OpenAI, and puts them back in the answer (analyze.service.js).
// Taken: the alerts, and the short written summary. The score, areas, searches and every number always come from parsers/analyze.js.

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

// The server's answer -> { alerts, summary }. summary: the AI's own words for the parent (the server already removed copied
// messages from it), or null.
// alerts: about messages, comments, searches and video titles.
// Each one must point at something that is really in the export: a sender, or a quote. The kind is where the quote was
// found, not what the AI called it (it has no type for a comment or a video). Night and screen time are numbers: not taken.
export function readAnswer(answer, beforeAI) {
  const summary = typeof answer?.summary === 'string' && /\p{L}/u.test(answer.summary) ? same(answer.summary).slice(0, MAX_SUMMARY) : null
  return { alerts: readAlerts(answer, beforeAI), summary }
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
      topic: type === 'message' ? null : list(beforeAI.riskWarnings).find((w) => w.text === found.text)?.topic ?? null,
      quote: found ? found.text : null,
      highlight: found ? list(a.highlight).filter((h) => h && found.text.includes(h)) : [],
      from,
      suggestion: a.suggestion || null,
    }]
  })
}

// One alert for each sender, for each quote, and for each topic the child searched or wrote about (a video on that topic is
// another matter: the feed may have chosen it).
const sought = (a) => a.type === 'search' || a.type === 'comment'
const sameMatter = (a, b) => (a.from ? a.from === b.from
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
