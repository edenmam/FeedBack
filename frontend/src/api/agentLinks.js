// The upload links for the parent's AI agent, in Supabase (supabase/schema.sql).
// The parent's side makes and cancels links as the logged-in parent. The agent's side has no login, only the token.
import { hashToken } from '../lib/agentLink'
import { supabase } from '../lib/supabase'

// ---------- The parent ----------

// The parent's working links: [{ kidId, child, tokenHash, expiresAt }]
export async function loadAgentLinks() {
  const { data, error } = await supabase.from('agent_links').select('kid_id, child, token_hash, expires_at').gt('expires_at', new Date().toISOString())
  if (error) throw error
  return data.map((r) => ({ kidId: r.kid_id, child: r.child, tokenHash: r.token_hash, expiresAt: r.expires_at }))
}

// One link per child: a new token replaces the old one, and the same token stays as it is
export async function saveAgentLink({ kidId, child, token }) {
  const { error } = await supabase.from('agent_links')
    .upsert({ kid_id: kidId, child, token_hash: await hashToken(token) }, { onConflict: 'parent_id,kid_id' })
  if (error) throw error
}

export async function cancelAgentLink(kidId) {
  const { error } = await supabase.from('agent_links').delete().eq('kid_id', kidId)
  if (error) throw error
}

// The tokens made in this browser, by child: the database has only their hashes, and a weekly task must keep its link
const keyOf = (userId) => `feedback.agentTokens.${userId}`
export function savedTokens(userId) {
  try { return JSON.parse(localStorage.getItem(keyOf(userId))) ?? {} } catch { return {} }
}
export function keepToken(userId, kidId, token) {
  const { [kidId]: _old, ...rest } = savedTokens(userId)
  try { localStorage.setItem(keyOf(userId), JSON.stringify(token ? { ...rest, [kidId]: token } : rest)) } catch { /* private mode: a new link next time */ }
}

// ---------- The agent ----------

// The link's child ({ name, gender, age }), or null when the link is wrong, ended or cancelled
export async function agentLinkChild(token) {
  const { data, error } = await supabase.rpc('agent_link_child', { token })
  if (error) throw error
  return data
}

// Adds the finished report to the parent's account. Throws an error with the message invalid_link, daily_limit or bad_report.
export async function saveAgentReport(token, { week, month, summary }) {
  const { data, error } = await supabase.rpc('agent_save_report', { token, platform: week.platform, week, month, summary })
  if (error) throw error
  if (data !== true) throw new Error('not saved')
}
