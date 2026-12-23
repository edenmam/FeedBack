import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AGENT, agentPrompt, whatsappLink } from './agentPrompt.js'

const text = agentPrompt()

test('the message names the 3 apps, JSON, the weekly task and where to upload', () => {
  for (const part of ['Instagram', 'TikTok', 'takeout.google.com', 'JSON', 'אחת לשבוע', 'https://feedback-6l5r.onrender.com', 'קישורים מאובטחים', 'ואל תניח שהפעולה הושלמה']) assert.ok(text.includes(part), part)
})

test('the message is honest: a parent writes, about the child\'s accounts', () => {
  assert.ok(text.includes('אני הורה') && text.includes('החשבונות של הילד/ה'))
})

test('the WhatsApp link goes to the agent, carries the whole message and stays under 8,000 characters', () => {
  const url = new URL(whatsappLink(text))
  assert.equal(url.origin + url.pathname, `https://wa.me/${AGENT.whatsapp}`)
  assert.equal(url.searchParams.get('text'), text)
  assert.ok(url.href.length < 8000, String(url.href.length))
})
