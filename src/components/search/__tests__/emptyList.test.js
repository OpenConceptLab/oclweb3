import test from 'node:test'
import assert from 'node:assert/strict'

const { getEmptyListState } = await import('../emptyList.js')

const empty = {total: 0, loading: false, loadingCounts: false, input: '', filters: {}, retiredChanged: false, hasCounts: true, retiredCount: 0}

test('a list with nothing in it, retired included, is empty', () => {
  assert.equal(getEmptyListState(empty), 'empty')
  assert.equal(getEmptyListState({...empty, retiredCount: undefined}), 'empty')
})

test('a list whose items are all retired keeps its table', () => {
  assert.equal(getEmptyListState({...empty, retiredCount: 3}), null)
})

test('it is pending until the counts come, and not empty if they never do', () => {
  assert.equal(getEmptyListState({...empty, loadingCounts: true, hasCounts: false}), 'pending')
  assert.equal(getEmptyListState({...empty, hasCounts: false, retiredCount: undefined}), null)
})

test('a search that found nothing is not an empty list', () => {
  assert.equal(getEmptyListState({...empty, input: 'malaria'}), null)
  assert.equal(getEmptyListState({...empty, filters: {locale: {en: true}}}), null)
  assert.equal(getEmptyListState({...empty, retiredChanged: true}), null)
})

test('nothing is known while loading or after a failure', () => {
  assert.equal(getEmptyListState({...empty, loading: true}), null)
  assert.equal(getEmptyListState({...empty, total: undefined}), null)
  assert.equal(getEmptyListState({...empty, total: 2}), null)
})
