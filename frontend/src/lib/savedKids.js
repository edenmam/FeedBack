// The parent's children and their reports, kept in this browser (localStorage) so a refresh keeps them.
// Only the finished reports are kept, never the export file itself.
const KEY = 'feedback.kids.v1'

export function loadKids() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null')
    return Array.isArray(saved?.kids) ? saved : { kids: [], activeId: null }
  } catch {
    return { kids: [], activeId: null }
  }
}

export function saveKids(kids, activeId) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ kids, activeId }))
  } catch {
    // storage full or blocked (private mode): the app still works, it just won't remember after a refresh
  }
}
