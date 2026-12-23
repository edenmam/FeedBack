import { APPS } from './report.js'

// The files of one upload: up to 3, one per app. Each is { id, file, state: 'checking' | 'ok' | 'error', app, message }
export const MAX_FILES = 3

// What is wrong with each file, in the same order; '' = fine. Two files of the same app: the first one stays.
export const fileProblems = (list) => list.map((f, i) => {
  if (f.state === 'error') return f.message
  const twice = f.state === 'ok' && list.slice(0, i).some((b) => b.state === 'ok' && b.app === f.app)
  return twice ? `כבר בחרתם קובץ מ${APPS[f.app]}. מעלים קובץ אחד מכל אפליקציה, אז מסירים אחד מהם.` : ''
})

// Adds the new files after the good ones: a file that didn't work makes room for them. `left` = how many had no place.
export function addFiles(list, added) {
  const problems = fileProblems(list)
  const all = [...list.filter((_, i) => !problems[i]), ...added]
  return { list: all.slice(0, MAX_FILES), left: Math.max(0, all.length - MAX_FILES) }
}

// Apps of a joined report (parsers/combine.js) with nothing in its dates. The dates end at the newest activity in all
// the files, so an older file would leave the report silently, and the parent would think that app was checked.
export const emptyApps = (parsed) => (parsed.platforms ?? []).filter((app) =>
  !['watched', 'searches', 'messages', 'likes', 'comments'].some((k) => parsed[k]?.some((x) => x.platform === app)))
