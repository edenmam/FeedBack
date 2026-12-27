import { useEffect, useRef, useState } from 'react'
import { appNames, words } from '../lib/report'
import { childAge } from '../lib/age'
import ConfirmDialog from './ConfirmDialog'

const Avatar = ({ name, size = 'size-9', className = '' }) => (
  <span aria-hidden="true" className={`grid ${size} flex-none place-items-center rounded-full bg-ind-soft text-[15px] font-extrabold text-ind ${className}`}>
    {name.slice(0, 1)}
  </span>
)

// The child the report is about, as a menu: switch to another child, edit or remove one, or add one
export default function KidMenu({ kid, kids, onPick, onAdd, onEdit, onRemove }) {
  const [open, setOpen] = useState(false)
  const [actionsFor, setActionsFor] = useState(null) // the child whose ⋮ actions (edit, delete) are open
  const [toDelete, setToDelete] = useState(null) // the child waiting for "are you sure?"
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !box.current?.contains(e.target)) { setOpen(false); setActionsFor(null) } }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [open])

  const w = words(kid.child)
  const line = (k) => {
    const kw = words(k.child)
    return `${childAge(k.child) ? `${kw.kid} ${childAge(k.child)} · ` : ''}${appNames(k.platform === 'combined' ? k.reports?.week ?? k : k)}${k.fromFile ? '' : ' · דוגמה'}`
  }
  const choose = (fn) => () => { setOpen(false); setActionsFor(null); fn() }

  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="flex min-h-[46px] max-w-full items-center gap-2 rounded-full border border-line bg-white py-1 ps-1 pe-3 text-start transition hover:border-ind max-[359px]:ps-3 md:gap-2.5">
        {/* on a phone: one line with the name only; the smallest phones have no room for the circle either */}
        <Avatar name={w.name} className="max-[359px]:hidden" />
        <span className="min-w-0 leading-tight">
          <b className="block max-w-[180px] truncate text-[15px] text-ink">{w.name}</b>
          <span className="sr-only text-xs text-sub md:not-sr-only md:whitespace-nowrap">{kids.length > 1 ? `${kids.length} ילדים · להחלפה` : 'להוספת ילד/ה'}</span>
        </span>
        <span aria-hidden="true" className={`text-sub transition ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>

      {open && (
        <div role="menu" aria-label="בחירת ילד/ה"
          className="absolute end-0 top-full z-20 mt-2 w-[min(260px,calc(100vw-107px))] rounded-2xl border border-line bg-white p-1.5 shadow-[0_12px_32px_rgba(17,24,39,.12)]">
          {kids.map((k) => {
            const on = k.id === kid.id
            const name = words(k.child).name
            const more = actionsFor === k.id
            return (
              <div key={k.id} className={`group relative flex items-center rounded-xl ${on ? 'bg-ind-soft' : 'hover:bg-soft'}`}>
                <button type="button" role="menuitemradio" aria-checked={on} onClick={choose(() => onPick(k.id))}
                  className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-start">
                  <Avatar name={name} />
                  <span className="min-w-0 flex-1 leading-tight">
                    <b className="block break-words text-[15px] text-ink">{name}</b>
                    <span className="text-xs text-sub">{line(k)}</span>
                  </span>
                  {on && <span aria-hidden="true" className="font-extrabold text-ind">✓</span>}
                </button>
                <button type="button" aria-haspopup="menu" aria-expanded={more} aria-label={`פעולות על ${name}`} title="עוד פעולות"
                  onClick={() => setActionsFor(more ? null : k.id)}
                  className={`me-1.5 grid size-8 place-items-center rounded-lg text-sub transition hover:bg-white hover:text-ind ${more ? 'bg-white text-ind' : ''}`}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                    <circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" />
                  </svg>
                </button>
                {more && (
                  <div role="menu" aria-label={`פעולות על ${name}`}
                    className="absolute end-1.5 top-[calc(100%-4px)] z-30 w-[150px] rounded-xl border border-line bg-white p-1 shadow-[0_10px_24px_rgba(17,24,39,.14)]">
                    <button type="button" role="menuitem" onClick={choose(() => onEdit(k.id))}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[15px] font-bold text-ink hover:bg-soft">
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                      </svg>
                      עריכה
                    </button>
                    <button type="button" role="menuitem" onClick={choose(() => setToDelete(k))}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-[15px] font-bold text-risk hover:bg-risk/10">
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
                      </svg>
                      מחיקה
                    </button>
                  </div>
                )}
              </div>
            )
          })}
          <div className="my-1.5 border-t border-line" />
          <button type="button" role="menuitem" onClick={choose(onAdd)}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-start font-bold text-ind hover:bg-soft">
            <span aria-hidden="true" className="grid size-9 place-items-center rounded-full border-2 border-dashed border-ind/40 text-lg">+</span>
            הוספת ילד/ה
          </button>
        </div>
      )}
      <ConfirmDialog open={!!toDelete}
        title={toDelete ? `למחוק את ${words(toDelete.child).name}?` : ''}
        text="כל הדוחות וההגדרות של הילד/ה יימחקו מהמכשיר הזה. אי אפשר לבטל את זה."
        onConfirm={() => { onRemove(toDelete.id); setToDelete(null) }}
        onCancel={() => setToDelete(null)} />
    </div>
  )
}
