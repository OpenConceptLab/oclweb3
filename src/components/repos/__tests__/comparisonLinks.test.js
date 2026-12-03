import test from 'node:test'
import assert from 'node:assert/strict'

const { getViewURL, getCompareURL, getSourceLabel } = await import('../comparisonLinks.js')
const { parseRepoPath, getSourceURI } = await import('../../../common/repoRoute.js')

const base1 = '/orgs/O/collections/C/HEAD/expansions/old/'
const base2 = '/orgs/O/collections/C/HEAD/expansions/new/'
const args = [ 'concepts', base1, base2 ]
const unique = {id: '7'}
const shared = {
  id: '1', source: '/orgs/O/sources/B/',
  version_url: '/orgs/O/sources/B/concepts/1/22/', prev_version_url: '/orgs/O/sources/B/concepts/1/11/'
}
const older = `${base1}concepts/1/11/?uri=/orgs/O/sources/B/`
const newer = `${base2}concepts/1/22/?uri=/orgs/O/sources/B/`
const getSides = url => {
  const params = new URLSearchParams(url.split('?')[1])
  return [params.get('lhs'), params.get('rhs')]
}

test('an ID that one source uses opens in the compared expansions', () => {
  assert.equal(getViewURL(unique, 'new', ...args), base2 + 'concepts/7/')
  assert.equal(getViewURL(unique, 'removed', ...args), base1 + 'concepts/7/')
  assert.equal(getViewURL(unique, 'changed_retired', ...args), base1 + 'concepts/7/')
  assert.equal(getCompareURL(unique, ...args), `/concepts/compare?lhs=${base1}concepts/7/&rhs=${base2}concepts/7/`)
})

test('a shared ID opens its compared revision inside the compared expansion', () => {
  assert.equal(getViewURL(shared, 'changed_major', ...args), newer)
  assert.equal(getViewURL(shared, 'new', ...args), newer)
  assert.equal(getViewURL(shared, 'changed_retired', ...args), older)
  const removed = {...shared, version_url: shared.prev_version_url, prev_version_url: undefined}
  assert.equal(getViewURL(removed, 'removed', ...args), older)
  assert.deepEqual(getSides(getCompareURL(shared, ...args)), [older, newer])
})

test('a retired shared ID with no older revision opens on its own side', () => {
  assert.equal(getViewURL({...shared, prev_version_url: undefined}, 'changed_retired', ...args), newer)
})

test('a shared ID whose member is its latest has no version in its address', () => {
  const change = {...shared, version_url: '/orgs/O/sources/B/concepts/1/'}
  assert.equal(getViewURL(change, 'new', ...args), `${base2}concepts/1/?uri=/orgs/O/sources/B/`)
})

test('a shared ID without a known revision still names its source', () => {
  const change = {id: '1', source: shared.source}
  assert.equal(getViewURL(change, 'new', ...args), `${base2}concepts/1/?uri=/orgs/O/sources/B/`)
  assert.equal(getViewURL(change, 'removed', ...args), `${base1}concepts/1/?uri=/orgs/O/sources/B/`)
})

test('a shared mapping ID opens its compared revision too', () => {
  const change = {...shared, id: '9', version_url: '/orgs/O/sources/B/mappings/9/22/'}
  assert.equal(getViewURL(change, 'new', 'mappings', base1, base2), `${base2}mappings/9/22/?uri=/orgs/O/sources/B/`)
})

test('the View link reaches the page of that revision', () => {
  const [path, search] = getViewURL(shared, 'changed_major', ...args).split('?')
  const { version, expansion, tab, resource, resourceVersion } = parseRepoPath(path)
  assert.deepEqual([version, expansion, tab, resource, resourceVersion], ['HEAD', 'new', 'concepts', '1', '22'])
  assert.equal(getSourceURI('?' + search), shared.source)
})

test('a shared ID with special characters is encoded to view, and as it is to compare', () => {
  const change = {
    ...shared, id: 'a%20b&c', version_url: '/orgs/O/sources/B/concepts/a%20b&c/2/',
    prev_version_url: '/orgs/O/sources/B/concepts/a%20b&c/1/'
  }
  assert.equal(getViewURL(change, 'new', ...args), `${base2}concepts/a%2520b%26c/2/?uri=/orgs/O/sources/B/`)
  assert.equal(getSides(getCompareURL(change, ...args))[1], `${base2}concepts/a%20b&c/2/?uri=/orgs/O/sources/B/`)
})

test('a shared ID is compared only when both revisions are known', () => {
  assert.equal(getCompareURL({...shared, prev_version_url: undefined}, ...args), undefined)
  assert.equal(getCompareURL({...shared, version_url: undefined}, ...args), undefined)
})

test('only a shared ID names its source', () => {
  assert.equal(getSourceLabel(shared), 'O / B')
  assert.equal(getSourceLabel(unique), undefined)
})
