import { createContext } from 'react'

// The logged-in parent, for the header: { id, name, email, onSignOut }; name is the Google name, or the email. Null when there is no login (no Supabase keys).
export const AccountContext = createContext(null)
