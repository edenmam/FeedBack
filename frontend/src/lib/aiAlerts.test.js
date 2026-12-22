// Run: npm test (from the repo root). The server's real rules run on the request, so a change there shows here.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { buildRequests, mergeAlerts, readAnswer } from './aiAlerts.js'

const require = createRequire(import.meta.url)
const { analyzeWeek } = require('../../../parsers/analyze.js')
const { buildAIInput } = require('../../../backend/src/services/analyze.service.js')
const { applyRules } = require('../../../backend/src/services/rules.service.js')
const example = require('../../../docs/report-example.json')
const week = () => structuredClone(require('../../../docs/parsed-example.json'))

const msg = (chat, from, text, fromChild = false) => ({ time: '2026-12-05T16:00:00', chat, from, fromChild, text })
const withMessages = (...messages) => ({ ...week(), messages })
const requests = (parsed) => buildRequests(parsed, analyzeWeek(parsed).forAI)
const request = (parsed) => requests(parsed)[0]
const alert = (over) => ({ level: 'red', type: 'message', title: 'כותרת', detail: 'פירוט', quote: null, highlight: [], from: null, suggestion: null, ...over })
const report = (parsed, ai) => analyzeWeek(parsed, (rules) => mergeAlerts(rules, ai))

test('the request has no names of senders, chats or the child, no videos and no searches', () => {
  const parsed = withMessages(msg('דנה כהן', 'דנה כהן', 'רוצה לבוא אליי היום אחרי הצהריים?'))
  const { body } = request(parsed)
  const sent = JSON.stringify(body)
  for (const s of ['דנה', 'שירה', 'tiktokv', 'watched']) assert.ok(!sent.includes(s), s)
  assert.deepEqual(body.searches, [])
  assert.equal(body.messages[0].from, 'איש קשר 1')
  assert.equal(body.messages[0].chat, 'שיחה 1')
})

test('no messages worth reading: nothing to send', () => {
  assert.deepEqual(requests(withMessages()), [])
  assert.deepEqual(requests(withMessages(msg('דנה', 'דנה', 'חחח'))), [])
})

test('the names come back in the answer, also with more than nine people', () => {
  const parsed = withMessages(...Array.from({ length: 11 }, (_, i) => msg('class', `user${i + 1}`, `הודעה ארוכה מספיק מספר ${i + 1}`)))
  const [a] = readAnswer({ alerts: [alert({ from: 'איש קשר 11', detail: 'איש קשר 11 כתב בקבוצה 1.', quote: 'הודעה ארוכה מספיק מספר 11' })] }, request(parsed))
  assert.equal(a.from, 'user11')
  assert.equal(a.detail, 'user11 כתב בclass.')
})

test('only message alerts about the messages that were sent are used', () => {
  const r = request(withMessages(msg('dan', 'dan', 'משפט שלם שנשלח לילדה')))
  const read = (over) => readAnswer({ alerts: [alert(over)] }, r)
  assert.equal(read({ from: 'איש קשר 1', type: 'search' }).length, 0)
  assert.equal(read({ from: 'איש קשר 1', level: 'green' }).length, 0)
  assert.equal(read({ from: 'איש קשר 7' }).length, 0)
  assert.equal(read({ from: null, quote: 'משהו שהילדה לא כתבה' }).length, 0)
  assert.equal(read({ from: 'איש קשר 1', quote: 'ציטוט שלא היה', highlight: ['ציטוט'] })[0].quote, null) // kept, without the quote
  assert.equal(readAnswer(example, r).length, 0) // the mock answer
  assert.equal(readAnswer({}, r).length, 0)
})

test('without AI alerts the report is exactly the local analysis', () => {
  assert.deepEqual(report(week(), []), analyzeWeek(week()))
})

test('an alert the rules missed is added, and counts in the score, the areas and the summary', () => {
  const parsed = withMessages(msg('dan', 'dan', 'אף אחד לא צריך לדעת שאנחנו מדברים'))
  const before = analyzeWeek(parsed)
  assert.equal(before.alerts.filter((a) => a.type === 'message').length, 0)
  const ai = readAnswer({ safetyScore: 1, summary: 'x', topics: [], alerts: [alert({ from: 'איש קשר 1', title: 'בקשה לשמור סוד' })] }, request(parsed))
  const after = report(parsed, ai)
  assert.equal(after.alerts[0].from, 'dan')
  assert.equal(after.areas.messages, 85)
  assert.ok(after.safetyScore < before.safetyScore && after.safetyScore > 1)
  assert.match(after.summary, /בקשה לשמור סוד/)
  assert.deepEqual(after.topics, before.topics)
  assert.deepEqual(after.searches, before.searches)
})

test('the AI can raise a rule alert but not lower or repeat it', () => {
  const rule = { level: 'yellow', type: 'message', topic: 'stranger', from: 'dan', title: 'rule', detail: 'dan', why: 'why' }
  const ai = { level: 'red', type: 'message', topic: null, from: 'dan', title: 'ai', detail: 'dan' }
  assert.deepEqual(mergeAlerts([rule], [ai]), [{ ...ai, topic: 'stranger', why: 'why' }])
  assert.deepEqual(mergeAlerts([{ ...rule, level: 'red' }], [{ ...ai, level: 'yellow' }]), [{ ...rule, level: 'red' }])
  assert.deepEqual(mergeAlerts([rule], []), [rule])
})

test('the sample week through the server\'s own rules does not repeat the alerts already in the report', () => {
  const alerts = requests(week()).flatMap((r) =>
    readAnswer(applyRules({ alerts: [], topics: [], searches: [], areas: {}, safetyScore: 90 }, buildAIInput(r.body)), r))
  assert.deepEqual(report(week(), alerts).alerts, analyzeWeek(week()).alerts)
})

test('chats the rules flagged go together, every other chat alone, at most 8 requests with every message once', () => {
  const chats = (n) => Array.from({ length: n }, (_, i) => msg(`user${i}`, `user${i}`, `הודעה ארוכה מספיק מספר ${i}`))
  const bad = (name) => msg(name, name, 'אל תספרי לאף אחד, זה סוד')
  const texts = (parsed) => requests(parsed).map((r) => r.messages.map((m) => m.text))
  assert.deepEqual(texts(withMessages(...chats(2), bad('x'), bad('y'))).map((t) => t.length), [2, 1, 1])
  const many = texts(withMessages(...chats(20), bad('x')))
  assert.equal(many.length, 8)
  assert.equal(new Set(many.flat()).size, 21)
  assert.equal(many.flat().length, 21)
})

test('the same chat makes the same request in the week and in the month', () => {
  const parsed = withMessages(msg('dan', 'dan', 'משפט שלם שנשלח לילדה'))
  const month = { ...parsed, range: { from: '2026-11-10', to: '2026-12-09' }, stats: { ...parsed.stats, videos: 9000 } }
  assert.deepEqual(request(month).body, request(parsed).body)
})
