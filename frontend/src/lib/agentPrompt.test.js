import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENT, agentPrompt } from './agentPrompt.js'

test('the weekly part is only in the weekly instructions', () => {
  assert.ok(!agentPrompt().includes('פעם בשבוע'))
  assert.ok(agentPrompt({ weekly: true }).includes('פעם בשבוע, באופן אוטומטי'))
})

test('both versions name the 3 export pages, JSON, and never ask for a password in the chat', () => {
  for (const text of [agentPrompt(), agentPrompt({ weekly: true })]) {
    for (const part of ['tiktok.com', 'accountscenter.instagram.com', 'takeout.google.com', 'JSON', 'אל תבקשו ממני סיסמה', 'מחקו את פרטי הכניסה']) assert.ok(text.includes(part), part)
  }
})

test('the agent opens over https', () => {
  assert.equal(new URL(AGENT.url).protocol, 'https:')
})
