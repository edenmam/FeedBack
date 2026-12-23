import { test } from 'node:test'
import assert from 'node:assert/strict'
import { homeOf } from './home.js'

test('the logo leads to the report when there is a child, otherwise to the start screen', () => {
  assert.equal(homeOf(true).screen, 'report')
  assert.equal(homeOf(false).screen, 'guide')
  for (const has of [true, false]) assert.match(homeOf(has).label, /^FeedBack, /)
})
