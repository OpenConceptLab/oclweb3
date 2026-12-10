import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

const {
  diffOrder, getFilters, getDefaultSelected, hasNoChanges, getFieldOrder, getChangeLabel, getRows
} = loadModule('components/repos/VersionResourcesComparison')
const DiffFilterList = loadComponent('components/repos/DiffFilterList')

const OLD_ORDER = ['new', 'changed_retired', 'changed_major', 'changed_minor', 'changed_mappings_only', 'removed']
const counts = (diff, rows = {}) => ({meta: {diff: {concepts: diff}}, concepts: rows})
// What an API with changed_unretired answers when two codes came back and nothing else changed
const unretiredOnly = counts(
  {new: 0, removed: 0, changed_total: 2, changed_retired: 0, changed_unretired: 2, changed_major: 0, changed_minor: 0},
  {changed_unretired: {A: {id: 'A', display_name: 'Alpha'}, B: {id: 'B', display_name: 'Beta'}}}
)
// What today's API answers: no changed_unretired, and the same two codes counted as new
const currentAPI = counts({new: 2, removed: 0, changed_total: 1, changed_retired: 0, changed_major: 1, changed_minor: 0})

const renderFilters = changelog => {
  const filters = getFilters(changelog, 'concepts')
  return renderToStaticMarkup(createElement(DiffFilterList, {
    fieldOrder: getFieldOrder(filters), filterDefinitions: {}, counts: filters, selected: [], onChange: () => {}
  }))
}

test('unretired codes come right after retired ones', () => {
  assert.deepEqual(diffOrder, ['new', 'changed_retired', 'changed_unretired', ...OLD_ORDER.slice(2)])
})

test('when unretired codes are the only change, the list opens on them', () => {
  const filters = getFilters(unretiredOnly, 'concepts')
  assert.equal(filters.changed_unretired, 2)
  assert.equal(getDefaultSelected(filters), 'changed_unretired')
  assert.equal(hasNoChanges(filters), false)
  assert.ok(getFieldOrder(filters).includes('changed_unretired'))
  const rows = getRows(unretiredOnly, 'concepts', [getDefaultSelected(filters)], [])
  assert.deepEqual(rows.map(row => [row.id, getChangeLabel(row.section, row.change)]), [['A', 'Unretired'], ['B', 'Unretired']])
})

test('with an API that has no unretired count, Compare is as it was', () => {
  const filters = getFilters(currentAPI, 'concepts')
  assert.equal('changed_unretired' in filters, false)
  assert.deepEqual(getFieldOrder(filters), OLD_ORDER)
  assert.equal(getDefaultSelected(filters), 'new')
  // a missing count is never taken for one above zero
  assert.equal(getDefaultSelected(getFilters(counts({new: 0, changed_retired: 0, changed_major: 3}), 'concepts')), 'changed_major')
  const markup = renderFilters(currentAPI)
  assert.equal(markup.includes('changed_unretired'), false)
  assert.equal(markup.includes('NaN'), false)
})

test('the Unretired filter shows its count', () => {
  const markup = renderFilters(unretiredOnly)
  assert.match(markup, /diff-filter-checkbox-changed_unretired.*?>2</)
  assert.equal(markup.includes('NaN'), false)
})

test('until a response counts unretired codes, there is no Unretired filter', () => {
  // loading, or queued by an API that may not count them
  assert.deepEqual(getFieldOrder({}), OLD_ORDER)
})

test('a comparison with no changes says so', () => {
  const filters = getFilters(counts({new: 0, removed: 0, changed_total: 0, changed_retired: 0, changed_unretired: 0, changed_major: 0, changed_minor: 0}), 'concepts')
  assert.equal(hasNoChanges(filters), true)
  assert.equal(getDefaultSelected(filters), undefined)
})

test('each row names its type of change', () => {
  assert.equal(getChangeLabel('changed_unretired', {}), 'Unretired')
  assert.equal(getChangeLabel('changed_mappings_only', {}, ['changed_unretired']), 'Mappings Unretired')
  assert.equal(getChangeLabel('changed_mappings_only', {}, ['changed_unretired', 'new']), 'Mappings Changed')
  assert.equal(getChangeLabel('new', {retired: true}), 'New (retired)')
  assert.equal(getChangeLabel('removed', {retired: true}), 'Removed (retired)')
  assert.equal(getChangeLabel('new', {}), 'New')
  assert.equal(getChangeLabel('changed_retired', {retired: true}), 'Retired')
})
