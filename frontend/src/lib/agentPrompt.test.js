import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENTS, agentPrompt } from './agentPrompt.js'

test('the weekly part is only in the weekly instructions', () => {
  assert.ok(!agentPrompt().includes('פעם בשבוע'))
  assert.ok(agentPrompt({ weekly: true }).includes('פעם בשבוע, באופן אוטומטי'))
})

test('both versions name the 3 export pages, JSON, and keep passwords with the parent', () => {
  for (const text of [agentPrompt(), agentPrompt({ weekly: true })]) {
    for (const part of ['tiktok.com', 'accountscenter.instagram.com', 'takeout.google.com', 'JSON', 'אל תבקשו סיסמה']) assert.ok(text.includes(part), part)
  }
})

test('every agent opens over https', () => {
  for (const a of AGENTS) assert.equal(new URL(a.url).protocol, 'https:')
})
