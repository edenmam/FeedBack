// The ages the app is for. The upload form and the birthday picker both follow these two numbers.
export const MIN_AGE = 3
export const MAX_AGE = 17

// The ages to choose from in the upload form. A child who is already outside the range keeps their real age in the list.
export function ageOptions(current) {
  const ages = Array.from({ length: MAX_AGE - MIN_AGE + 1 }, (_, i) => MIN_AGE + i)
  const age = Number(current)
  return !age || ages.includes(age) ? ages : [...ages, age].sort((a, b) => a - b)
}

// The first and last birthday of a child in the range, for the birthday picker's min/max
export function birthdayRange(now = new Date()) {
  const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()]
  // the same day n years ago; on 29 February, a year without that day gives 28 February
  const yearsAgo = (n) => new Date(y - n, m, Math.min(d, new Date(y - n, m + 1, 0).getDate()))
  const min = yearsAgo(MAX_AGE + 1)
  min.setDate(min.getDate() + 1) // a child born a day earlier is already MAX_AGE + 1
  return { min: isoDay(min), max: isoDay(yearsAgo(MIN_AGE)) }
}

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
