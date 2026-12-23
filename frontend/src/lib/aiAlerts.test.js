// Run: npm test (from the repo root). The server's real code runs on the request, so a change there shows here.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { buildRequest, mergeAlerts, mergeSearches, readAnswer } from './aiAlerts.js'

const require = createRequire(import.meta.url)
const { analyzeWeek, buildBeforeAI } = require('../../../parsers/analyze.js')
const { buildAIInput } = require('../../../backend/src/services/analyze.service.js')
const { applyRules } = require('../../../backend/src/services/rules.service.js')
const example = require('../../../docs/report-example.json')
const week = () => structuredClone(require('../../../docs/parsed-example.json'))

const time = '2026-12-05T16:00:00'
const msg = (chat, from, text, fromChild = false) => ({ time, chat, from, fromChild, text })
const withMessages = (...messages) => ({ ...week(), messages })
const alert = (over) => ({ level: 'red', type: 'message', title: 'כותרת', detail: 'פירוט', quote: null, highlight: [], from: null, suggestion: null, ...over })
const read = (parsed, ...alerts) => readAnswer({ alerts: alerts.map(alert) }, buildBeforeAI(parsed)).alerts
const report = (parsed, ai) => analyzeWeek(parsed, (rules) => mergeAlerts(rules, ai))
const youtube = (titles, searches = []) => ({ ...week(), platform: 'youtube', messages: [], comments: [], watched: titles.map((title) => ({ time, title, link: null, author: 'a' })), searches: searches.map((text) => ({ time, text })) })

test('one request: beforeAI as it is, with the real usernames for the server to hide, and no numbers', () => {
  const beforeAI = buildBeforeAI(withMessages(msg('dana', 'dana', 'חחח')))
  const body = buildRequest(beforeAI, { period: 'week', kidId: 'k1', childName: 'שירה' })
  assert.deepEqual(body, { beforeAI, period: 'week', kidId: 'k1', childName: 'שירה' })
  assert.equal(body.beforeAI['Direct Messages'][0].from, 'dana')
  assert.equal(JSON.stringify(body).includes('"stats"'), false)
})

test('an export with no text at all (TikTok links only) sends nothing', () => {
  assert.equal(buildRequest(buildBeforeAI({ ...week(), messages: [], searches: [], comments: [] })), null)
  assert.notEqual(buildRequest(buildBeforeAI(youtube(['a title']))), null)
})

test('alerts about messages, searches, video titles and comments are all taken, by where the quote is', () => {
  const tiktok = { ...withMessages(msg('dan', 'dan', 'אף אחד לא צריך לדעת'), msg('dan', 'me', 'אני עצובה מאוד', true)), searches: [{ time, text: 'איך לברוח מהבית' }], comments: [{ time, text: 'בא לי להיעלם' }] }
  const got = read(tiktok,
    { from: 'dan', quote: 'אף אחד לא צריך לדעת' },
    { quote: 'אני עצובה מאוד' }, // the child's own message
    { type: 'search', quote: 'איך לברוח מהבית' },
    { type: 'message', quote: 'בא לי להיעלם' }) // the prompt has no type for comments
  assert.deepEqual(got.map((a) => [a.type, a.from, a.quote]), [
    ['message', 'dan', 'אף אחד לא צריך לדעת'], ['message', null, 'אני עצובה מאוד'], ['search', null, 'איך לברוח מהבית'], ['comment', null, 'בא לי להיעלם']])
  const [video] = read(youtube(['how to make slime at home', 'how to make a vape at home']), { type: 'search', quote: 'how to make a vape at home', highlight: ['vape', 'nothing'] })
  assert.deepEqual([video.type, video.quote, video.highlight, video.topic], ['video', 'how to make a vape at home', ['vape'], 'drugs'])
  const instagram = { ...tiktok, platform: 'instagram' }
  assert.deepEqual(read(instagram, { type: 'search', quote: 'איך לברוח מהבית' }, { quote: 'בא לי להיעלם' }).map((a) => a.type), ['search', 'comment'])
})

test('an alert that points at nothing in the export is dropped', () => {
  const parsed = { ...withMessages(msg('dan', 'dan', 'משפט שלם שנשלח לילדה')), searches: [{ time, text: 'סליים' }] }
  const one = (over) => read(parsed, over).length
  assert.equal(one({ from: 'dan', level: 'green' }), 0)
  assert.equal(one({ from: 'stranger' }), 0)
  assert.equal(one({ quote: 'משהו שהילדה לא כתבה' }), 0)
  assert.equal(one({ type: 'search', quote: 'חיפוש שלא היה' }), 0)
  assert.equal(one({ type: 'search', quote: null }), 0)
  assert.equal(one({ type: 'night' }), 0) // numbers
  assert.equal(one({ type: 'limit' }), 0)
  assert.equal(read(parsed, { from: 'dan', quote: 'ציטוט שלא היה', highlight: ['ציטוט'] })[0].quote, null) // kept, without the quote
  assert.equal(readAnswer(example, buildBeforeAI(parsed)).alerts.length, 0) // the mock answer
  for (const bad of [{}, null, { alerts: 'x' }, { alerts: [null, 1, {}] }]) assert.deepEqual(readAnswer(bad, buildBeforeAI(parsed)), { alerts: [], summary: null, topics: [], contentBreakdown: null, basis: null, searches: [] })
})

test('without AI alerts the report is exactly the local analysis', () => {
  assert.deepEqual(report(week(), []), analyzeWeek(week()))
})

test('an alert the rules missed is added, and counts in the score, the areas and the summary', () => {
  const parsed = withMessages(msg('dan', 'dan', 'אף אחד לא צריך לדעת שאנחנו מדברים'))
  const before = analyzeWeek(parsed)
  assert.equal(before.alerts.filter((a) => a.type === 'message').length, 0)
  const ai = readAnswer({ safetyScore: 1, summary: 'x', topics: ['x'], stats: { videos: 1 }, alerts: [alert({ from: 'dan', title: 'בקשה לשמור סוד' })] }, buildBeforeAI(parsed)).alerts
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

test('an AI alert on a search or a video counts in the content area, not in the messages', () => {
  const parsed = youtube(['a strange video'], ['איך לברוח מהבית'])
  const before = analyzeWeek(parsed)
  const after = report(parsed, read(parsed, { type: 'search', quote: 'a strange video', title: 'סרטון' }))
  assert.equal(after.areas.content, 85)
  assert.equal(after.areas.messages, before.areas.messages)
  assert.ok(after.safetyScore < before.safetyScore)
  assert.deepEqual(after.alerts.map((a) => a.type).slice(0, 1), ['video'])
})

test('one alert for a topic the child searched, also when the AI quotes another search; a video on it is another alert', () => {
  const rule = { level: 'yellow', type: 'search', topic: 'diet', from: null, title: 'rule', detail: '', quote: 'a', why: 'why' }
  const ai = { level: 'yellow', type: 'search', topic: 'diet', from: null, title: 'ai', detail: '', quote: 'b' }
  assert.deepEqual(mergeAlerts([rule], [ai]), [rule])
  assert.deepEqual(mergeAlerts([rule], [{ ...ai, type: 'comment' }]), [rule])
  assert.equal(mergeAlerts([rule], [{ ...ai, level: 'red' }])[0].title, 'ai')
  assert.equal(mergeAlerts([rule], [{ ...ai, type: 'video' }]).length, 2)
  assert.equal(mergeAlerts([rule], [{ ...ai, topic: null }]).length, 2) // the word list does not know it: a new matter
})

test('the sample week through the server\'s own code does not repeat the alerts already in the report', () => {
  const beforeAI = buildBeforeAI(week())
  const { input, restore } = buildAIInput({ beforeAI, period: 'week' }, { child: 'שירה' })
  const alerts = readAnswer(restore(applyRules({ alerts: [], topics: [], searches: [], areas: {}, safetyScore: 90 }, input)), beforeAI).alerts
  assert.ok(alerts.length > 0)
  const mine = analyzeWeek(week()).alerts, merged = report(week(), alerts).alerts
  assert.deepEqual(merged.map((a) => [a.type, a.from, a.topic]), mine.map((a) => [a.type, a.from, a.topic]))
})

test("the AI's summary is read as text, and changes nothing in the analysis", () => {
  const b = buildBeforeAI(week())
  const summaryOf = (summary) => readAnswer({ summary, alerts: [], safetyScore: 1, stats: { videos: 1 } }, b).summary
  assert.equal(summaryOf('  שישה חיפושים\n על דיאטה '), 'שישה חיפושים על דיאטה')
  for (const none of [undefined, null, '', ' … ', 7, {}]) assert.equal(summaryOf(none), null)
  assert.equal(summaryOf('א'.repeat(5000)).length, 600)
  assert.deepEqual(report(week(), readAnswer({ summary: 'x', safetyScore: 1, stats: { videos: 1 } }, b).alerts), analyzeWeek(week()))
})

test('topics, their breakdown, the basis, the searches and the summary are taken as the server checked them', () => {
  const beforeAI = buildBeforeAI({ ...week(), searches: [{ time, text: 'סליים' }] })
  const topics = [{ name: 'מתכוני דיאטה והרזיה', percent: 30, level: 'red', why: 'למה', examples: ['דיאטה (×6)'], todo: 'לדבר' }, { name: 'סליים ויצירה', percent: 70, level: 'green', why: '', examples: [], todo: null }]
  const answer = { summary: 'סיכום', topics, contentBreakdown: { green: 70, yellow: 0, red: 30 }, basis: { items: 12, readableOnly: true }, searches: [{ text: 'סליים', count: 1, level: 'yellow' }, { text: 'לא היה', count: 1, level: 'red' }], alerts: [] }
  assert.deepEqual(readAnswer(answer, beforeAI), { ...answer, searches: [answer.searches[0]] })
  // numbers that do not add up, or no breakdown (the example answer): no topics at all
  assert.deepEqual(readAnswer({ ...answer, contentBreakdown: { green: 70, yellow: 0, red: 0 } }, beforeAI).topics, [])
  assert.deepEqual(readAnswer(example, beforeAI).topics, [])
  assert.deepEqual(readAnswer({ ...answer, topics: [], contentBreakdown: { green: 0, yellow: 0, red: 0 } }, beforeAI).basis, answer.basis) // says there was something to read
})

test('the AI can raise the level of a search or add a risky one, but not lower one', () => {
  const s = (text, count, level) => ({ text, count, level })
  assert.deepEqual(mergeSearches([s('דיאטה', 2, 'red'), s('סליים', 5, 'green'), s('שיר', 3, 'green')], [s('דיאטה', 2, 'green'), s('שיר', 3, 'yellow'), s('חדש', 1, 'red'), s('רגיל', 9, 'green')]),
    [s('דיאטה', 2, 'red'), s('חדש', 1, 'red'), s('שיר', 3, 'yellow'), s('סליים', 5, 'green')])
})

// The bug from the live test: a plan to get drunk, in the messages of a 9-year-old. The word list may or may not know the word.
test('a plan to get drunk at 9 reaches the AI whole, and its red alert reaches the report', () => {
  const text = 'נלך להשתכר ברביעי'
  for (const fromChild of [false, true]) for (const listed of [false, true]) {
    const from = fromChild ? 'shira.star' : 'noa_k'
    const parsed = { ...withMessages(msg('noa_k', 'noa_k', 'היי'), msg('noa_k', from, text, fromChild)), platform: 'instagram', child: { name: 'שירה', age: 9, gender: 'f' }, searches: [], watched: [] }
    const beforeAI = buildBeforeAI(parsed)
    if (!listed) beforeAI.riskWarnings = []
    const { input, restore } = buildAIInput({ beforeAI }, { child: 'שירה' })
    assert.equal(input.child.age, 9)
    const sent = input.messages[1]
    assert.deepEqual([sent.text, sent.fromChild, sent.from, sent.time], [text, fromChild, fromChild ? 'child1' : 'user1', time])
    const answer = { summary: 'x', safetyScore: 50, topics: [], searches: [], areas: {}, alerts: [alert({ title: 'תכנון לשתות אלכוהול בגיל 9', quote: sent.text, highlight: ['להשתכר'], from: fromChild ? null : sent.from })] }
    const [got, ...more] = report(parsed, readAnswer(restore(applyRules(answer, input)), beforeAI).alerts).alerts.filter((a) => a.quote === text)
    assert.deepEqual([got.level, got.title, got.from, got.highlight, more.length], ['red', 'תכנון לשתות אלכוהול בגיל 9', fromChild ? null : 'noa_k', ['להשתכר'], 0])
  }
})

test('a red alert on another matter by a sender who already has one is kept', () => {
  const rule = { level: 'red', type: 'message', topic: 'bullying', from: 'dan', title: 'rule', detail: 'dan', quote: 'את מכוערת' }
  const ai = { level: 'red', type: 'message', topic: 'alcohol', from: 'dan', title: 'ai', detail: '', quote: 'נלך להשתכר' }
  assert.deepEqual(mergeAlerts([rule], [ai]), [rule, ai])
  assert.deepEqual(mergeAlerts([rule], [{ ...ai, topic: 'bullying' }]), [rule]) // the same matter
  assert.deepEqual(mergeAlerts([rule], [{ ...ai, level: 'yellow' }]), [rule])
})

test('red alerts are not cut from the report when there are more than four', () => {
  const texts = ['אחת', 'שתיים', 'שלוש', 'ארבע', 'חמש', 'שש']
  const parsed = { ...withMessages(...texts.map((t, i) => msg('c' + i, 'c' + i, t))), searches: [] }
  const got = report(parsed, read(parsed, ...texts.map((quote, i) => ({ from: 'c' + i, quote, title: quote, level: i < 5 ? 'red' : 'yellow' })))).alerts
  assert.deepEqual(got.filter((a) => a.type === 'message').map((a) => a.level), Array(5).fill('red'))
})
