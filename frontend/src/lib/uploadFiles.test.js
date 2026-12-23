import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { addFiles, emptyApps, fileProblems } from './uploadFiles.js'

const { combineReports } = createRequire(import.meta.url)('../../../parsers/combine.js')
const ok = (app, id = app) => ({ id, state: 'ok', app })
const bad = { id: 'bad', state: 'error', message: 'הקובץ ריק.' }

test('one file per app is fine, and a file that can\'t be read keeps its own message', () => {
  assert.deepEqual(fileProblems([ok('tiktok'), bad, ok('youtube'), { id: 'x', state: 'checking' }]), ['', 'הקובץ ריק.', '', ''])
})

test('two files of the same app: only the second is marked, and removing the first clears it', () => {
  const [first, second] = [ok('tiktok', 1), ok('tiktok', 2)]
  const problems = fileProblems([first, second])
  assert.equal(problems[0], '')
  assert.match(problems[1], /כבר בחרתם קובץ מטיקטוק/)
  assert.deepEqual(fileProblems([second]), [''])
})

test('new files join the good ones, replace the bad ones, and stop at 3', () => {
  assert.deepEqual(addFiles([ok('tiktok'), bad], [ok('youtube')]), { list: [ok('tiktok'), ok('youtube')], left: 0 })
  const full = addFiles([ok('tiktok')], [ok('youtube'), ok('instagram'), bad])
  assert.deepEqual([full.list.length, full.left], [3, 1])
})

const parsed = (platform, day) => ({
  platform, child: { name: 'נועה' }, settings: {}, stats: { videos: 1, minutes: 4 },
  watched: [{ time: `${day}T10:00:00`, title: 'x' }], searches: [], messages: [],
})

test('an app whose file is older than the report\'s week is found', () => {
  assert.deepEqual(emptyApps(combineReports([parsed('tiktok', '2026-12-01'), parsed('youtube', '2026-12-20')], 7)), ['tiktok'])
  assert.deepEqual(emptyApps(combineReports([parsed('tiktok', '2026-12-18'), parsed('youtube', '2026-12-20')], 7)), [])
  assert.deepEqual(emptyApps(parsed('tiktok', '2026-12-01')), []) // one app, nothing joined
})
