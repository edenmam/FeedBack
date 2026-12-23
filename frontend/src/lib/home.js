import { createContext } from 'react'

// Where the logo in the header leads: { href, label, go() }. Null = the logo is not a link (login, or a file being analysed).
export const HomeContext = createContext(null)

// The current child's report, or the start screen when there is no child yet
export const homeOf = (hasReport) => (hasReport ? { screen: 'report', label: 'FeedBack, לדוח' } : { screen: 'guide', label: 'FeedBack, למסך הפתיחה' })
