import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const { applyExpansionsRead, shouldReadExpansions } = loadModule('components/repos/expansionReads')

const EMPTY = {loaded: {}, failed: {}}
const LIST = [{url: 'e1/'}]

test("a failed first read isn't taken as no expansions, and isn't read again in a loop", () => {
  const failed = applyExpansionsRead(EMPTY, 'v1', null)
  assert.deepEqual(failed, {loaded: {}, failed: {v1: true}})
  assert.equal(shouldReadExpansions(failed, {}, 'v1'), false)
  // a retry reads it again, and a list clears the failure
  assert.equal(shouldReadExpansions(failed, {}, 'v1', true), true)
  assert.deepEqual(applyExpansionsRead(failed, 'v1', []), {loaded: {v1: []}, failed: {}})
  assert.deepEqual(applyExpansionsRead(failed, 'v1', LIST), {loaded: {v1: LIST}, failed: {}})
})

test('a failed refresh keeps what was read', () => {
  const read = applyExpansionsRead(EMPTY, 'v1', LIST)
  assert.equal(applyExpansionsRead(read, 'v1', null), read)
  assert.equal(applyExpansionsRead(read, 'v1', undefined), read)
})

test('a list with nothing new leaves the cache alone when asked to', () => {
  const read = applyExpansionsRead(EMPTY, 'v1', LIST)
  assert.equal(applyExpansionsRead(read, 'v1', [{url: 'e1/'}], true), read)
  assert.notEqual(applyExpansionsRead(read, 'v1', [{url: 'e1/'}]), read)
})

test("a version's expansions are read once, unless forced, and not while they're being read", () => {
  assert.equal(shouldReadExpansions(EMPTY, {}, 'v1'), true)
  assert.equal(shouldReadExpansions(EMPTY, {v1: true}, 'v1'), false)
  assert.equal(shouldReadExpansions({loaded: {v1: []}, failed: {}}, {}, 'v1'), false)
  assert.equal(shouldReadExpansions({loaded: {v1: []}, failed: {}}, {}, 'v1', true), true)
  assert.equal(shouldReadExpansions(EMPTY, {}, null, true), false)
})
