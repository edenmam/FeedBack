// The secret upload link for the parent's AI agent: ORIGIN/#agent=TOKEN. It only adds reports for one child (supabase/schema.sql).
// The token stays after the "#", which browsers never send to a server. The database gets only its SHA-256 hash.

const TOKEN = /^[A-Za-z0-9_-]{43}$/ // 32 bytes in base64url
const START = '#agent='

export function newAgentToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// The same hash the database makes from the token: 64 hex digits
export async function hashToken(token) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const agentUploadLink = (origin, token) => `${origin}/${START}${token}`

// location.hash -> null when this is not an agent link, or { token }; token null = an agent link that is broken or cut
export function agentLinkFrom(hash) {
  if (!hash.startsWith(START)) return null
  const token = hash.slice(START.length)
  return { token: TOKEN.test(token) ? token : null }
}
