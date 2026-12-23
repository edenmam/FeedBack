import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formOf, needsFile, SAMPLE_FORM } from './uploadForm.js'

const dana = { child: { name: 'דנה', gender: 'f', age: 11 }, platform: 'youtube', fromFile: true }

test('the upload form has the details of the parent\'s own child', () => {
  assert.deepEqual(formOf(dana), { name: 'דנה', gender: 'f', age: '11', app: 'youtube' })
  assert.equal(formOf({ ...dana, platform: null }).app, 'tiktok')
})

test('after a report of several apps, the guide opens on one of them', () => {
  assert.equal(formOf({ ...dana, platform: 'combined', reports: { week: { platforms: ['youtube', 'tiktok'] } } }).app, 'youtube')
  assert.equal(formOf({ ...dana, platform: 'combined' }).app, 'tiktok')
})

test('without a child the form is the sample child', () => assert.deepEqual(formOf(undefined), SAMPLE_FORM))

test('a file is needed once there is a real report, and the demo works without one', () => {
  assert.equal(needsFile([]), false)
  assert.equal(needsFile([{ ...dana, fromFile: false }]), false)
  assert.equal(needsFile([{ ...dana, fromFile: false }, dana]), true)
})
