import test from 'node:test'
import assert from 'node:assert/strict'
import { MIN_AGE, MAX_AGE, ageFrom, ageOptions, birthdayRange } from './age.js'

test('the upload form offers every age in the range', () => {
  const ages = ageOptions('9')
  assert.equal(ages[0], MIN_AGE)
  assert.equal(ages.at(-1), MAX_AGE)
  assert.equal(ages.length, MAX_AGE - MIN_AGE + 1)
})

test('a child outside the range keeps their real age in the list', () => {
  assert.equal(ageOptions(MAX_AGE + 1).at(-1), MAX_AGE + 1)
  assert.equal(ageOptions(MIN_AGE - 1)[0], MIN_AGE - 1)
})

test('the birthday picker covers exactly the same ages', () => {
  for (const now of [new Date(2026, 11, 22), new Date(2026, 11, 31), new Date(2028, 1, 29)]) {
    const { min, max } = birthdayRange(now)
    assert.equal(ageFrom(min, now), MAX_AGE)
    assert.equal(ageFrom(max, now), MIN_AGE)
  }
})
