import { useEffect, useRef, useState } from 'react'
import { APPS, words } from '../lib/report'
import { childAge } from '../lib/age'

const Avatar = ({ name, size = 'size-9' }) => (
  <span aria-hidden="true" className={`grid ${size} flex-none place-items-center rounded-full bg-ind-soft text-[15px] font-extrabold text-ind`}>
    {name.slice(0, 1)}
  </span>
)

// The child the report is about, as a menu: switch to another child, edit or remove one, or add one
export default function KidMenu({ kid, kids, onPick, onAdd, onEdit, onRemove }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !box.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', close) }
  }, [open])

  const w = words(kid.child)
  const line = (k) => {
    const kw = words(k.child)
    return `${childAge(k.child) ? `${kw.kid} ${childAge(k.child)} · ` : ''}${APPS[k.platform] || ''}${k.fromFile ? '' : ' · דוגמה'}`
  }
  const choose = (fn) => () => { setOpen(false); fn() }

  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2.5 rounded-full border border-line bg-white py-1 ps-1 pe-3 text-start transition hover:border-ind">
        <Avatar name={w.name} />
        <span className="leading-tight">
          <b className="block text-[15px] text-ink">{w.name}</b>
          <span className="text-xs text-sub">{kids.length > 1 ? `${kids.length} ילדים · להחלפה` : 'להוספת ילד/ה'}</span>
        </span>
        <span aria-hidden="true" className={`text-sub transition ${open ? 'rotate-180' : ''}`}>▾</span>
      </button>

      {open && (
        <div role="menu" aria-label="בחירת ילד/ה"
          className="absolute end-0 top-full z-20 mt-2 w-[260px] overflow-hidden rounded-2xl border border-line bg-white p-1.5 shadow-[0_12px_32px_rgba(17,24,39,.12)]">
          {kids.map((k) => {
            const on = k.id === kid.id
            const name = words(k.child).name
            return (
              <div key={k.id} className={`group flex items-center rounded-xl ${on ? 'bg-ind-soft' : 'hover:bg-soft'}`}>
                <button type="button" role="menuitemradio" aria-checked={on} onClick={choose(() => onPick(k.id))}
                  className="flex flex-1 items-center gap-2.5 px-2.5 py-2 text-start">
                  <Avatar name={name} />
                  <span className="flex-1 leading-tight">
                    <b className="block text-[15px] text-ink">{name}</b>
                    <span className="text-xs text-sub">{line(k)}</span>
                  </span>
                  {on && <span aria-hidden="true" className="font-extrabold text-ind">✓</span>}
                </button>
                <button type="button" role="menuitem" aria-label={`עריכת הפרטים של ${name}`} title="עריכה"
                  onClick={choose(() => onEdit(k.id))}
                  className="grid size-8 place-items-center rounded-lg text-sub opacity-60 transition hover:bg-white hover:text-ind hover:opacity-100 group-hover:opacity-100">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                  </svg>
                </button>
                <button type="button" role="menuitem" aria-label={`מחיקת ${name} מהרשימה`} title="מחיקה מהרשימה"
                  onClick={() => window.confirm(`למחוק את ${name} ואת הדוחות שלו/ה מהמכשיר הזה?`) && onRemove(k.id)}
                  className="me-1.5 grid size-8 place-items-center rounded-lg text-sub opacity-60 transition hover:bg-white hover:text-risk hover:opacity-100 group-hover:opacity-100">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
                  </svg>
                </button>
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
    </div>
  )
}
