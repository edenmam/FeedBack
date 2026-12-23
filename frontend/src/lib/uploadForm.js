import { childAge } from './age.js'

// The details in the upload form: the made-up child of the demo, until the parent has a child
export const SAMPLE_FORM = { name: 'שירה', gender: 'f', age: '9', app: 'tiktok' }

// The form with a child's own details, so a new file is saved under that child
export const formOf = (kid) => (kid
  ? { name: kid.child.name, gender: kid.child.gender, age: String(childAge(kid.child) || 9), app: kid.platform || SAMPLE_FORM.app }
  : SAMPLE_FORM)

// With a real report saved, no sample: it could replace the child's report, or add a made-up child next to them
export const needsFile = (kids) => kids.some((k) => k.fromFile)
