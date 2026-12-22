// What the app sends to the AI server (POST /api/analyze) and what it takes from the answer (#7).
// Sent: only the messages worth reading (analysis.forAI, docs/algorithm.md), without the names of the child, the people
// who wrote or the chats: everyone gets a label ("איש קשר 1"), and the real names stay here to put back in the answer.
// Names that people typed inside a message are part of its text, so they are sent as they are.
// Taken: only the alerts about messages. The score, topics, areas and searches always come from parsers/analyze.js.

const MAX_REQUESTS = 8 // for one report: every request also pays for the server's long prompt (about 6,000 tokens)
const LABEL = /(?:איש קשר|שיחה|קבוצה) \d+/g
const same = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()

// A parsed export (contract 1) and its forAI -> the requests to send; [] when there is no message to send.
// In one request with several chats, the AI reports the most obvious stranger and misses a second one. So the chats where
// the rules already found something go together, and every other chat goes alone, or shares when there are too many.
export function buildRequests(parsed, forAI) {
  const chats = forAI?.chats ?? []
  const found = new Set(forAI?.found.map((a) => a.from))
  const known = chats.filter((c) => c.messages.some((m) => found.has(m.from)))
  const others = chats.filter((c) => !known.includes(c))
  const groups = Array.from({ length: Math.min(others.length, MAX_REQUESTS - (known.length ? 1 : 0)) }, () => [])
  others.forEach((c, i) => groups[i % groups.length].push(c))
  if (known.length) groups.unshift(known)
  return groups.map((group) => buildRequest(parsed, forAI.child, group))
}

// Some chats -> { body, names, messages }. body goes to the server; names (label -> real name) and messages stay in the browser for readAnswer.
function buildRequest(parsed, child, chats) {
  const names = new Map()
  const labels = new Map()
  const label = (kind, name) => {
    const key = `${kind}|${name}`
    if (!labels.has(key)) {
      const text = `${kind} ${[...labels.keys()].filter((k) => k.startsWith(`${kind}|`)).length + 1}`
      labels.set(key, text)
      names.set(text, name)
    }
    return labels.get(key)
  }
  const messages = chats.flatMap(({ chat, messages: list }) => {
    const group = new Set(list.filter((m) => m.from !== 'child').map((m) => m.from)).size > 1
    const chatLabel = label(group ? 'קבוצה' : 'שיחה', chat)
    return list.map((m) => ({ chat: chatLabel, from: m.from === 'child' ? null : label('איש קשר', m.from), text: m.text }))
  })
  return {
    names,
    messages,
    body: {
      platform: parsed.platform,
      child: { age: child.age, gender: child.gender },
      // The server needs these two fields, but only the messages matter here. With no dates or numbers, a chat that is
      // the same in the week and in the month is the same request, and is sent once (askServer in api/reportApi.js).
      stats: { videos: 0, minutes: 0, nightPercent: 0 },
      searches: [],
      messages: messages.map((m) => ({ ...m, fromChild: m.from === null })),
    },
  }
}

// The server's answer -> its message alerts, with the real names back.
// An alert about someone we did not send is dropped, and so is a quote that is not in that person's messages.
export function readAnswer(answer, { names, messages }) {
  const real = (text) => String(text ?? '').replace(LABEL, (l) => names.get(l) ?? l)
  return (Array.isArray(answer?.alerts) ? answer.alerts : []).flatMap((a) => {
    if (a?.type !== 'message' || !['red', 'yellow'].includes(a.level) || !a.title) return []
    const from = a.from ?? null // null = the child wrote it
    const theirs = messages.filter((m) => m.from === from)
    const quote = same(a.quote)
    const found = quote && theirs.find((m) => same(m.text).includes(quote))
    if (!theirs.length || (from === null && !found)) return []
    return [{
      level: a.level, type: 'message', topic: null, short: real(a.title), title: real(a.title), detail: real(a.detail),
      quote: found ? found.text : null,
      highlight: found && Array.isArray(a.highlight) ? a.highlight.filter((h) => h && found.text.includes(h)) : [],
      from: from && names.get(from),
      suggestion: a.suggestion ? real(a.suggestion) : null,
    }]
  })
}

// The rules' message alerts + the AI's. The AI can add an alert or make one more urgent, but never removes or lowers one:
// the server does not get what the rules found, so a missing alert does not mean the AI checked it and disagreed.
export function mergeAlerts(rules, ai) {
  const out = [...rules]
  for (const a of ai) {
    const i = out.findIndex((r) => (a.from ? r.from === a.from : a.quote && r.quote === a.quote))
    // a yellow alert about someone a rule alert already names (a group's insults are one alert for all of them) adds nothing
    const named = a.from && a.level === 'yellow' && rules.some((r) => r.detail.includes(a.from))
    if (i < 0) { if (!named) out.push(a) }
    else if (out[i].level === 'yellow' && a.level === 'red') out[i] = { ...a, topic: out[i].topic, why: out[i].why }
  }
  return out
}
