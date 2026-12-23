// The Supabase client, for logins and for saving children and reports.
// Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.local (see .env.example).
// Without them `supabase` is null and the app works as before: no login, everything kept in this browser.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// keepalive: the click that saves an agent's link also opens WhatsApp, and the save must finish even if this page is left
const send = (input, init) => fetch(input, String(input).includes('/rest/v1/agent_links') ? { ...init, keepalive: true } : init)

export const supabase = url && key ? createClient(url, key, { global: { fetch: send } }) : null
