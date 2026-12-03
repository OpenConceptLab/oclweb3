import test from 'node:test'
import assert from 'node:assert/strict'

const { getViewURL, getCompareURL, getSourceLabel } = await import('../comparisonLinks.js')

const base1 = '/orgs/O/collections/C/HEAD/expansions/old/'
const base2 = '/orgs/O/collections/C/HEAD/expansions/new/'
const args = [ 'concepts', base1, base2 ]
const unique = {id: '7'}
const shared = {
  id: '1', source: '/orgs/O/sources/B/',
  version_url: '/orgs/O/sources/B/concepts/1/22/', prev_version_url: '/orgs/O/sources/B/concepts/1/11/'
}

test('an ID that one source uses opens in the compared expansions', () => {
  assert.equal(getViewURL(unique, 'new', ...args), base2 + 'concepts/7/')
  assert.equal(getViewURL(unique, 'removed', ...args), base1 + 'concepts/7/')
  assert.equal(getViewURL(unique, 'changed_retired', ...args), base1 + 'concepts/7/')
  assert.equal(getCompareURL(unique, ...args), `/concepts/compare?lhs=${base1}concepts/7/&rhs=${base2}concepts/7/`)
})

test('a shared ID opens the compared revision of its own source', () => {
  assert.equal(getViewURL(shared, 'changed_major', ...args), shared.version_url)
  assert.equal(getViewURL(shared, 'changed_retired', ...args), shared.prev_version_url)
  assert.equal(getViewURL({...shared, prev_version_url: undefined}, 'removed', ...args), shared.version_url)
  assert.equal(getCompareURL(shared, ...args), `/concepts/compare?lhs=${encodeURIComponent(shared.prev_version_url)}&rhs=${encodeURIComponent(shared.version_url)}`)
})

test('the compare link keeps an ID with special characters', () => {
  const change = {...shared, version_url: '/orgs/O/sources/B/concepts/a%20b&c/2/'}
  const params = new URLSearchParams(getCompareURL(change, ...args).split('?')[1])
  assert.equal(params.get('rhs'), change.version_url)
})

test('only a shared ID names its source', () => {
  assert.equal(getSourceLabel(shared), 'O / B')
  assert.equal(getSourceLabel(unique), undefined)
})
