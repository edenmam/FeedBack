import assert from 'node:assert/strict'
import { test } from 'node:test'
import { colorTopics, levelSplit } from './report.js'

test('"אחר" is shown in yellow, and the other topics keep their level', () => {
  const topics = colorTopics([{ name: 'גיימינג', percent: 60, level: 'green' }, { name: 'אחר', percent: 40, level: 'green' }])
  assert.deepEqual(topics.map((t) => t.level), ['green', 'yellow'])
  assert.deepEqual(levelSplit(topics), { green: 60, yellow: 40, red: 0 })
})

test('a dangerous topic stays red, whatever its name', () => {
  assert.equal(colorTopics([{ name: 'אחר', percent: 100, level: 'red' }])[0].level, 'red')
})

test('a topic from the AI keeps its own level, so the donut and the bar agree', () => {
  assert.equal(colorTopics([{ name: 'אחר', percent: 100, level: 'green' }], true)[0].level, 'green')
})
