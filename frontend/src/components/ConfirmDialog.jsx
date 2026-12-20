import { useEffect, useRef } from 'react'
import { Button } from './ui'

// An "are you sure?" window in the app's own style, instead of the browser's confirm().
// Uses the native <dialog>, so Escape, focus and the dark backdrop come for free.
export default function ConfirmDialog({ open, title, text, confirmLabel = 'מחיקה', cancelLabel = 'ביטול', onConfirm, onCancel }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog ref={ref} dir="rtl" aria-labelledby="confirm-title" onCancel={(e) => { e.preventDefault(); onCancel() }}
      onClick={(e) => e.target === ref.current && onCancel()}
      className="m-auto w-[min(92vw,420px)] rounded-[22px] border border-line bg-white p-0 text-ink shadow-[0_24px_60px_rgba(17,24,39,.25)] backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]">
      {open && (
        <div className="grid gap-4 p-6 text-start">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-risk/10 text-risk">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
            </svg>
          </span>
          <div>
            <h2 id="confirm-title" className="text-xl font-extrabold">{title}</h2>
            {text && <p className="mt-1.5 text-sub">{text}</p>}
          </div>
          <div className="mt-2 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-start">
            <button type="button" onClick={onConfirm}
              className="inline-flex min-h-[52px] cursor-pointer items-center justify-center rounded-full bg-risk px-6 text-[17px] font-extrabold text-white transition hover:bg-[#dc2626]">{confirmLabel}</button>
            <Button variant="ghost" onClick={onCancel} autoFocus>{cancelLabel}</Button>
          </div>
        </div>
      )}
    </dialog>
  )
}
