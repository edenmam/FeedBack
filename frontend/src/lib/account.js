import { createContext } from 'react'

// The logged-in parent, for the header: { email, onSignOut }. Null when there is no login (no Supabase keys).
export const AccountContext = createContext(null)
