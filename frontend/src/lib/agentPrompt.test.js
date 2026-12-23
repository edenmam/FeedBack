import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENT, agentPrompt, whatsappLink } from './agentPrompt.js'

const uploadLink = `https://feedback-with-a-long-name.onrender.com/#agent=${'A'.repeat(43)}`
const withLink = [agentPrompt({ uploadLink }), agentPrompt({ weekly: true, uploadLink })]
const both = [agentPrompt(), agentPrompt({ weekly: true })]

test('the weekly part is only in the weekly message', () => {
  assert.ok(!both[0].includes('כל שבוע'))
  assert.ok(both[1].includes('כל שבוע באופן אוטומטי'))
})

test('both versions name the 3 apps, JSON, and never ask for a password in the chat', () => {
  for (const text of both) {
    for (const part of ['טיקטוק', 'accountscenter.instagram.com', 'takeout.google.com', 'JSON', "בלי סיסמאות בצ'אט", 'מחקו את פרטי הכניסה']) assert.ok(text.includes(part), part)
  }
})

test('the WhatsApp link goes to the agent, carries the whole message and stays under 8,000 characters', () => {
  for (const text of [...both, ...withLink]) {
    const url = new URL(whatsappLink(text))
    assert.equal(url.origin + url.pathname, `https://wa.me/${AGENT.whatsapp}`)
    assert.equal(url.searchParams.get('text'), text)
    assert.ok(url.href.length < 8000, String(url.href.length))
  }
})

test('with an upload link the agent uploads the files itself, knows who gets them, and may ask first or send them to the parent', () => {
  for (const text of withLink) {
    assert.ok(text.includes(`\n${uploadLink}\nחכו עד שכתוב שהדוח נשמר.`))
    for (const part of ['ומעלים רק לקישור של FeedBack שלמטה. אל תקראו הודעות', 'FeedBack הוא האתר שבחרתי', 'שאלו אותי לפני ההעלאה', 'שלחו לי את הקבצים כאן', 'כולם יחד', 'הקישור סודי', "בלי סיסמאות בצ'אט", 'מחקו את פרטי הכניסה']) assert.ok(text.includes(part), part)
    for (const part of ['- רק עמודי ההורדה הרשמיים', 'כשקובץ מוכן']) assert.ok(!text.includes(part), part)
  }
  assert.ok(withLink[1].includes('עד שהם מוכנים, והעלו אותם יחד לאותו קישור.'))
})

test('without an upload link nothing about it is in the message', () => {
  for (const text of both) {
    assert.ok(!text.includes('#agent') && !text.includes('הקישור סודי'))
    assert.ok(text.includes('- רק עמודי ההורדה הרשמיים.') && text.includes('כשקובץ מוכן, שלחו לי אותו כאן'))
  }
})
