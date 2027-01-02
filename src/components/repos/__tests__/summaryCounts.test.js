import test from 'node:test'
import assert from 'node:assert/strict'

const { getResourceCounts, hasCountedNewItem } = await import('../summaryCounts.js')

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

test('a new item is counted once the stored total grows', () => {
  const before = {concepts: {active: 0, retired: 0}}
  assert.equal(hasCountedNewItem(before, {concepts: {active: 0, retired: 0}}, 'concepts'), false)
  assert.equal(hasCountedNewItem(before, {concepts: {active: 1, retired: 0}}, 'concepts'), true)
})

test('a recount of the other resource does not count the new item', () => {
  const before = {concepts: {active: 3}, mappings: {active: 2}}
  assert.equal(hasCountedNewItem(before, {concepts: {active: 4}, mappings: {active: 2}}, 'mappings'), false)
})

test('without a count from before the save, the new item is never taken as counted', () => {
  assert.equal(hasCountedNewItem(false, {concepts: {active: 0}}, 'concepts'), false)
  assert.equal(hasCountedNewItem(undefined, {concepts: {active: 1}}, 'concepts'), false)
})

test('a failed summary after the save is not counted yet', () => {
  assert.equal(hasCountedNewItem({mappings: {active: 5}}, undefined, 'mappings'), false)
})
