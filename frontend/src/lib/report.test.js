import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appNames, colorTopics, levelSplit } from './report.js'

test('"אחר" is shown in yellow, and the other topics keep their level', () => {
  const topics = colorTopics([{ name: 'גיימינג', percent: 60, level: 'green' }, { name: 'אחר', percent: 40, level: 'green' }])
  assert.deepEqual(topics.map((t) => t.level), ['green', 'yellow'])
  assert.deepEqual(levelSplit(topics), { green: 60, yellow: 40, red: 0 })
})

test('a dangerous topic stays red, whatever its name', () => {
  assert.equal(colorTopics([{ name: 'אחר', percent: 100, level: 'red' }])[0].level, 'red')
})

test('a report of several apps names them all', () => {
  assert.equal(appNames({ platform: 'youtube' }), 'יוטיוב')
  assert.equal(appNames({ platform: 'combined', platforms: ['tiktok', 'youtube', 'instagram'] }), 'טיקטוק, יוטיוב, אינסטגרם')
  assert.equal(appNames({ platform: 'combined' }), 'כמה אפליקציות')
  assert.equal(appNames(undefined), '')
})
