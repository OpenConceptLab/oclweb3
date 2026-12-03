import test from 'node:test'
import assert from 'node:assert/strict'

const { getResourceCounts } = await import('../summaryCounts.js')

const source = {type: 'Source Version', summary: {active_concepts: 50, active_mappings: 0}}
const collection = {type: 'Collection Version', summary: {active_concepts: 50, active_mappings: 7}}
const summary = {concepts: {active: 48, retired: 2}, mappings: {active: 9, retired: 1}}

test('a source shows its known active counts while the full summary loads', () => {
  assert.deepEqual(getResourceCounts(source, false, 'concepts'), {active: 50, retired: false, total: false})
})

test('a known count of zero is shown, not treated as still loading', () => {
  assert.deepEqual(getResourceCounts(source, false, 'mappings'), {active: 0, retired: false, total: false})
})

test('a source with no counted total yet stays loading', () => {
  const uncounted = {type: 'Source', summary: {active_concepts: null}}
  assert.deepEqual(getResourceCounts(uncounted, false, 'concepts'), {active: false, retired: false, total: false})
  assert.deepEqual(getResourceCounts(false, false, 'concepts'), {active: false, retired: false, total: false})
})

test('a collection stays loading: its line counts retired members, which the known count leaves out', () => {
  assert.deepEqual(getResourceCounts(collection, false, 'mappings'), {active: false, retired: false, total: false})
})

test('the full summary replaces the known counts once it arrives', () => {
  assert.deepEqual(getResourceCounts(source, summary, 'concepts'), {active: 48, retired: 2, total: 50})
  assert.deepEqual(getResourceCounts(collection, summary, 'mappings'), {active: 9, retired: 1, total: 10})
})

test('a full summary with no counts for a resource reads as none', () => {
  assert.deepEqual(getResourceCounts(source, {concepts: {active: 48}}, 'mappings'), {active: 0, retired: 0, total: 0})
})
