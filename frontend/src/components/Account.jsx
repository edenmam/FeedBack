import { useContext } from 'react'
import { AccountContext } from '../lib/account'

// Who is logged in, and a button to log out. Shows nothing when the app runs without login.
export function AccountBadge() {
  const account = useContext(AccountContext)
  if (!account) return null
  return (
    <span className="flex flex-none items-center gap-2 text-[13px] text-sub" dir="rtl">
      <bdi className="hidden max-w-[180px] truncate sm:inline" title={account.email}>{account.name}</bdi>
      <button type="button" onClick={account.onSignOut} className="rounded-full border border-line px-3 py-1 font-bold text-ind hover:border-ind">יציאה</button>
    </span>
  )
}
