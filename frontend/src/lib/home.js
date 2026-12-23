import { createContext } from 'react'

// Where the logo in the header leads: { href, label, go() }. Null = the logo is not a link (login, or a file being analysed).
export const HomeContext = createContext(null)
