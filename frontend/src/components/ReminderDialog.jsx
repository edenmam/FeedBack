import { useEffect, useRef } from 'react'
import ReminderCard from './ReminderCard'

// The weekly email reminder from the settings, in a window over the report.
// Native <dialog> like ConfirmDialog: Escape, focus and the dark backdrop come for free.
export default function ReminderDialog({ open, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog ref={ref} dir="rtl" aria-label="תזכורת שבועית במייל" onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="no-print m-auto w-[min(92vw,560px)] rounded-[22px] border border-line bg-white p-0 text-ink shadow-[0_24px_60px_rgba(17,24,39,.25)] backdrop:bg-ink/40 backdrop:backdrop-blur-[2px]">
      {open && (
        <div className="text-start [&>section]:mt-0 [&>section]:border-0 [&>section]:shadow-none">
          <div className="flex justify-end px-3 pt-3">
            <button type="button" aria-label="סגירה" autoFocus onClick={onClose}
              className="grid size-11 cursor-pointer place-items-center rounded-full text-lg text-sub transition hover:bg-soft hover:text-ink">✕</button>
          </div>
          <ReminderCard />
        </div>
      )}
    </dialog>
  )
}
