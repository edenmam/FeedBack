import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENT, agentPrompt, whatsappLink } from './agentPrompt.js'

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

test('the files go to the parent\'s own device and nowhere else; the weekly message only asks for a reminder', () => {
  for (const text of both) {
    assert.ok(text.includes('להוריד אותו ישירות למכשיר שלי, בלי לפתוח את ה-ZIP') && text.includes('אל תעלו ואל תשלחו אותו לשום מקום אחר'))
    assert.ok(!text.includes('#agent'))
  }
  assert.ok(both[1].includes('ושלחו לי תזכורת כשהם מוכנים להורדה.'))
})

test('the WhatsApp link goes to the agent, carries the whole message and stays under 8,000 characters', () => {
  for (const text of both) {
    const url = new URL(whatsappLink(text))
    assert.equal(url.origin + url.pathname, `https://wa.me/${AGENT.whatsapp}`)
    assert.equal(url.searchParams.get('text'), text)
    assert.ok(url.href.length < 8000, String(url.href.length))
  }
})
