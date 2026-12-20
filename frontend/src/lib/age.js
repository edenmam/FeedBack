// The child's age, worked out from the birthday set in the settings (Gal, Dec 2026).
// Children saved before birthdays (or added from the upload form) only have `age`: that is used as is.
export function ageFrom(birthday, now = new Date()) {
  const b = birthday ? new Date(`${birthday}T00:00:00`) : null
  if (!b || Number.isNaN(b.getTime())) return null
  let age = now.getFullYear() - b.getFullYear()
  if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) age--
  return age >= 0 ? age : null
}

export const childAge = (child, now) => ageFrom(child?.birthday, now) ?? (Number(child?.age) || null)

// yyyy-mm-dd in local time, for <input type="date"> min/max
export const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
