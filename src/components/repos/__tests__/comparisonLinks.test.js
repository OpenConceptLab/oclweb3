import test from 'node:test'
import assert from 'node:assert/strict'

const { getBaseURLs, getViewURL, getCompareURL, getSourceLabel } = await import('../comparisonLinks.js')
const { createLocation } = (await import('history')).default
const { parseRepoPath, buildRepoPath, getSourceURI, toHistoryPath } = await import('../../../common/repoRoute.js')
const { getResourceIdFromUrl, getResourceURL, getStoredId } = await import('../../../common/uri.js')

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
  assert.deepEqual(getSides(getCompareURL(unique, ...args)), [`${base1}concepts/7/`, `${base2}concepts/7/`])
})

test('an ID that one source uses is compared as it is, whatever its characters', () => {
  ['a%20b', 'a&b', 'a b'].forEach(id => assert.deepEqual(
    getSides(getCompareURL({id}, ...args)), [`${base1}concepts/${id}/`, `${base2}concepts/${id}/`]
  ))
})

test('mappings are compared on the mappings comparison page', () => {
  const url = getCompareURL({id: '9'}, 'mappings', base1, base2)
  assert.ok(url.startsWith('/mappings/compare?'))
  assert.deepEqual(getSides(url), [`${base1}mappings/9/`, `${base2}mappings/9/`])
  const shared9 = {...shared, id: '9', version_url: '/orgs/O/sources/B/mappings/9/22/', prev_version_url: '/orgs/O/sources/B/mappings/9/11/'}
  assert.ok(getCompareURL(shared9, 'mappings', base1, base2).startsWith('/mappings/compare?'))
})

test('a shared ID opens its compared revision inside the compared expansion', () => {
  assert.equal(getViewURL(shared, 'changed_major', ...args), newer)
  assert.equal(getViewURL(shared, 'new', ...args), newer)
  assert.equal(getViewURL(shared, 'changed_retired', ...args), older)
  const removed = {...shared, version_url: shared.prev_version_url, prev_version_url: undefined}
  assert.equal(getViewURL(removed, 'removed', ...args), older)
  assert.deepEqual(getSides(getCompareURL(shared, ...args)), [older, newer])
})

test('an unretired code opens on the newer side, where it is active', () => {
  assert.equal(getViewURL(unique, 'changed_unretired', ...args), base2 + 'concepts/7/')
  assert.equal(getViewURL(shared, 'changed_unretired', ...args), newer)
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

test('links follow the older and newer sides the API answers with, not the order they were picked in', () => {
  const changelog = {meta: {version1: {uri: base1}, version2: {uri: base2}}}
  assert.deepEqual(getBaseURLs(changelog, base2, base1), [base1, base2])
  assert.equal(getViewURL(shared, 'changed_major', 'concepts', ...getBaseURLs(changelog, base2, base1)), newer)
  assert.deepEqual(getSides(getCompareURL(shared, 'concepts', ...getBaseURLs(changelog, base2, base1))), [older, newer])
  assert.deepEqual(getBaseURLs(false, base1, base2), [base1, base2])
})

// What the repo page and its split view do with the address a link opens
const getRequestedPath = path => {
  const { resource, resourceVersion } = parseRepoPath(path)
  const id = getResourceIdFromUrl(`${base2}concepts/${encodeURIComponent(resource)}/`, 'concepts')
  return new URL(getResourceURL(base2, 'concepts', id, resourceVersion), 'https://api.example.org').pathname
}

const specialIds = {'a b': 'a%20b', 'a%20b': 'a%2520b', '100%': '100%25', 'a+b': 'a%2Bb', 'a@b': 'a%40b'}

Object.entries(specialIds).forEach(([id, encoded]) => {
  const change = {...shared, id, version_url: `/orgs/O/sources/B/concepts/${id}/22/`}
  const requested = `${base2}concepts/${encoded}/22/`

  test(`the View link of "${id}" asks the API for that ID`, () => {
    const { pathname } = new URL(getViewURL(change, 'changed_major', ...args), 'https://app.example.org')
    assert.equal(getRequestedPath(pathname), requested)
    const uniqueIdPath = new URL(getViewURL({id}, 'new', ...args), 'https://app.example.org').pathname
    assert.equal(getRequestedPath(uniqueIdPath), `${base2}concepts/${encoded}/`)
  })

  test(`the page's address still names "${id}" after the router rewrites it`, () => {
    const { pathname } = new URL(getViewURL(change, 'changed_major', ...args), 'https://app.example.org')
    const rewrite = path => new URL(createLocation(toHistoryPath(path) + '?uri=/orgs/O/sources/B/').pathname, 'https://app.example.org').pathname
    assert.equal(getRequestedPath(rewrite(pathname)), requested)
    assert.equal(getRequestedPath(rewrite(buildRepoPath(parseRepoPath(pathname)))), requested)
  })
})

// A row of an expansion's list: the API shows the ID decoded, and stores it encoded
const listRows = {
  'a:b': ['/orgs/O/sources/B/concepts/a%3Ab/', `${base2}concepts/a%253Ab/`],
  'a b': ['/orgs/O/sources/B/concepts/a b/', `${base2}concepts/a%20b/`],
  'a%20b': ['/orgs/O/sources/B/concepts/a%2520b/', `${base2}concepts/a%252520b/`],
}

Object.entries(listRows).forEach(([id, [url, requested]]) => {
  test(`a click on the list row of "${id}" asks the API for the ID it stored`, () => {
    const route = parseRepoPath('/orgs/O/collections/C/HEAD/expansions/new/concepts')
    const path = buildRepoPath(route, {tab: 'concepts', resource: getStoredId({id, url}, 'concepts')})
    const rewritten = new URL(createLocation(toHistoryPath(path)).pathname, 'https://app.example.org').pathname
    assert.equal(getRequestedPath(rewritten), requested)
  })
})
