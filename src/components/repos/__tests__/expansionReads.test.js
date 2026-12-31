import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const { EXPANSIONS_QUERY, applyExpansionsRead, shouldReadExpansions, withCreatedExpansion } = loadModule('components/repos/expansionReads')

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

test('a failed refresh keeps what was read, and says it failed so the version offers a retry', () => {
  const read = applyExpansionsRead(EMPTY, 'v1', LIST)
  const failed = applyExpansionsRead(read, 'v1', null)
  assert.deepEqual(failed, {loaded: {v1: LIST}, failed: {v1: true}})
  assert.equal(failed.loaded.v1, LIST)
  // failing again changes nothing; a list clears it
  assert.equal(applyExpansionsRead(failed, 'v1', undefined), failed)
  assert.deepEqual(applyExpansionsRead(failed, 'v1', LIST, true), {loaded: {v1: LIST}, failed: {}})
})

test('a new expansion is listed as its create answered, whatever the read after it does', () => {
  const read = applyExpansionsRead(EMPTY, 'v1', LIST)
  const created = {url: 'e2/', extras: {}, is_processing: true}
  const listed = withCreatedExpansion(read, 'v1', created, '2026-12-10T00:00:00Z')
  assert.deepEqual(listed.loaded.v1, [...LIST, {...created, created_on: '2026-12-10T00:00:00Z'}])
  // then the read after it fails: still listed, and the version says the read failed
  assert.deepEqual(applyExpansionsRead(listed, 'v1', null), {loaded: listed.loaded, failed: {v1: true}})
  // its own created_on when it has one
  assert.equal(withCreatedExpansion(read, 'v1', {...created, created_on: 'c'}, 'now').loaded.v1[1].created_on, 'c')
  // listed already, no URL, or a version not read: left alone
  assert.equal(withCreatedExpansion(listed, 'v1', created, 'now'), listed)
  assert.equal(withCreatedExpansion(read, 'v1', {}, 'now'), read)
  assert.equal(withCreatedExpansion(read, 'v2', created, 'now'), read)
})

test("every expansion of a version is read, not the API's first page", () => {
  assert.equal(EXPANSIONS_QUERY.limit, 100)
  assert.equal(EXPANSIONS_QUERY.verbose, true)
  assert.equal(EXPANSIONS_QUERY.includeSummary, true)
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

test("HEAD's expansions for New Version: a list, even empty, is loaded; anything else is a failed read", () => {
  const { HEAD_READ, getHeadExpansionsRead } = loadModule('components/repos/expansionReads')
  assert.deepEqual(getHeadExpansionsRead({status: 200, data: LIST}), {state: HEAD_READ.loaded, expansions: LIST})
  assert.deepEqual(getHeadExpansionsRead({status: 200, data: []}), {state: HEAD_READ.loaded, expansions: []})
  for(const answer of [null, undefined, 'timeout of 0ms exceeded', {detail: 'Server error'}, {status: 502, data: []}, {status: 200, data: {detail: 'x'}}])
    assert.deepEqual(getHeadExpansionsRead(answer), {state: HEAD_READ.failed, expansions: null}, JSON.stringify(answer))
})
