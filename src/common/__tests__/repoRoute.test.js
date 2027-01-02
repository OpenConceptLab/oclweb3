import test from 'node:test'
import assert from 'node:assert/strict'

const { REPO_ROUTE_PATHS, parseRepoPath, buildRepoPath, getSourceURI, withSourceURI, toScopedItemPath } = await import('../repoRoute.js')
const { default: { matchPath } } = await import('react-router-dom')

const matches = path => Boolean(matchPath(path, {path: REPO_ROUTE_PATHS, exact: true}))

test('an exact version of a concept or a mapping is a page of its repository', () => {
  const paths = [
    '/orgs/O/sources/B/concepts/1/22/',
    '/orgs/O/sources/B/v1/mappings/7/22/',
    '/orgs/O/collections/C/concepts/1/22',
    '/users/u/collections/C/expansions/e/concepts/1/22/',
    '/orgs/O/collections/C/HEAD/expansions/e/mappings/7/22/',
  ]
  paths.forEach(path => {
    assert.ok(matches(path), path)
    const route = parseRepoPath(path)
    assert.equal(route.resourceVersion, '22', path)
    assert.equal(buildRepoPath(route) + '/', path.replace(/\/?$/, '/'))
  })
  assert.ok(!matches('/orgs/O/sources/B/concepts/1/22/more/'))
  assert.ok(!matches('/orgs/O/collections/C/references/1/22/'))
})

test('a page without an exact version has none', () => {
  const route = parseRepoPath('/orgs/O/sources/B/v1/concepts/1/')
  assert.equal(route.resourceVersion, '')
  assert.equal(buildRepoPath(route), '/orgs/O/sources/B/v1/concepts/1')
  assert.equal(parseRepoPath('/orgs/O/collections/C/references/1/22/').resourceVersion, '')
})

test('choosing or closing an item leaves the exact version', () => {
  const route = parseRepoPath('/orgs/O/sources/B/concepts/1/22/')
  assert.equal(buildRepoPath(route, {resource: '1'}), '/orgs/O/sources/B/concepts/1')
  assert.equal(buildRepoPath(route, {resource: ''}), '/orgs/O/sources/B/concepts')
  assert.equal(buildRepoPath(route, {version: 'v1'}), '/orgs/O/sources/B/v1/concepts/1/22')
})

test('the source of the open item is read from the address and kept or left in it', () => {
  assert.equal(getSourceURI('?uri=/orgs/O/sources/B/&q=a'), '/orgs/O/sources/B/')
  assert.equal(getSourceURI('?q=a'), '')
  assert.equal(withSourceURI('?q=a%20b', '/orgs/O/sources/B/'), '?q=a%20b&uri=/orgs/O/sources/B/')
  assert.equal(withSourceURI('', '/orgs/O/sources/B/'), '?uri=/orgs/O/sources/B/')
  assert.equal(withSourceURI('?uri=/orgs/O/sources/B/&q=a%20b', ''), '?q=a%20b')
  assert.equal(withSourceURI('?uri=/orgs/O/sources/B/', ''), '')
})

test('a saved item opens under HEAD when the page is on HEAD', () => {
  const route = parseRepoPath('/orgs/CIEL/sources/CIEL/HEAD/concepts/')
  assert.equal(toScopedItemPath('/orgs/CIEL/sources/CIEL/concepts/123/', route), '/orgs/CIEL/sources/CIEL/HEAD/concepts/123/')
  assert.equal(toScopedItemPath('/users/me/sources/S/mappings/9/', parseRepoPath('/users/me/sources/S/HEAD/mappings/')), '/users/me/sources/S/HEAD/mappings/9/')
  assert.ok(matches(toScopedItemPath('/orgs/CIEL/sources/CIEL/concepts/123/', route)))
})

test('a saved item keeps its own URL off HEAD or when it already names HEAD', () => {
  assert.equal(toScopedItemPath('/orgs/CIEL/sources/CIEL/concepts/123/', parseRepoPath('/orgs/CIEL/sources/CIEL/concepts/')), '/orgs/CIEL/sources/CIEL/concepts/123/')
  assert.equal(toScopedItemPath('/orgs/CIEL/sources/CIEL/concepts/123/', parseRepoPath('/orgs/CIEL/sources/CIEL/v1/concepts/')), '/orgs/CIEL/sources/CIEL/concepts/123/')
  assert.equal(toScopedItemPath('/orgs/CIEL/sources/CIEL/HEAD/concepts/123/', parseRepoPath('/orgs/CIEL/sources/CIEL/HEAD/')), '/orgs/CIEL/sources/CIEL/HEAD/concepts/123/')
})
