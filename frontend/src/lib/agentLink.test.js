import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { agentLinkFrom, agentUploadLink, hashToken, newAgentToken } from './agentLink.js'

test('every token is 32 random bytes that are safe in an address', () => {
  const tokens = Array.from({ length: 200 }, newAgentToken)
  assert.equal(new Set(tokens).size, 200)
  for (const t of tokens) {
    assert.match(t, /^[A-Za-z0-9_-]{43}$/)
    assert.equal(Buffer.from(t, 'base64url').length, 32)
  }
})

test('the hash is SHA-256 in hex, like in the database', async () => {
  const token = newAgentToken()
  assert.equal(await hashToken(token), createHash('sha256').update(token).digest('hex'))
})

test('the token is only after the #, and is read back from there', () => {
  const token = newAgentToken()
  const url = new URL(agentUploadLink('https://feedback.example', token))
  assert.equal(url.origin + url.pathname + url.search, 'https://feedback.example/')
  assert.deepEqual(agentLinkFrom(url.hash), { token })
})

test('other screens are not agent links, and a cut link has no token', () => {
  for (const hash of ['', '#guide', '#report', '#agent']) assert.equal(agentLinkFrom(hash), null, hash)
  for (const hash of ['#agent=', '#agent=short', `#agent=${newAgentToken()}x`]) assert.deepEqual(agentLinkFrom(hash), { token: null }, hash)
})
