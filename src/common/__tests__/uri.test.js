import test from 'node:test'
import assert from 'node:assert/strict'

const { dropVersion, getResourceURL, getStoredId } = await import('../uri.js')

test('a version id that repeats an earlier segment drops only the version', () => {
  assert.equal(dropVersion('/orgs/Arogya/collections/ciel/ciel/'), '/orgs/Arogya/collections/ciel/') // eslint-disable-line spellcheck/spell-checker
})

test('versioned repo, concept and mapping URIs drop their version', () => {
  assert.equal(dropVersion('/orgs/CIEL/sources/CIEL/v2026-09-24/'), '/orgs/CIEL/sources/CIEL/')
  assert.equal(dropVersion('/users/tester/collections/C1/v1/'), '/users/tester/collections/C1/')
  assert.equal(dropVersion('/orgs/CIEL/sources/CIEL/concepts/123/456/'), '/orgs/CIEL/sources/CIEL/concepts/123/')
  assert.equal(dropVersion('/orgs/CIEL/sources/CIEL/mappings/789/1011/'), '/orgs/CIEL/sources/CIEL/mappings/789/')
})

test('unversioned URIs come back as they are', () => {
  assert.equal(dropVersion('/orgs/CIEL/sources/CIEL/'), '/orgs/CIEL/sources/CIEL/')
  assert.equal(dropVersion('/orgs/CIEL/sources/CIEL/concepts/123/'), '/orgs/CIEL/sources/CIEL/concepts/123/')
  assert.equal(dropVersion('/orgs/CIEL/'), '/orgs/CIEL/')
  assert.equal(dropVersion(''), '')
  assert.equal(dropVersion(undefined), undefined)
})

test('a concept or mapping is requested with its ID and version encoded once', () => {
  assert.equal(getResourceURL('/orgs/O/sources/S/', 'concepts', 'a b'), '/orgs/O/sources/S/concepts/a%20b/')
  assert.equal(getResourceURL('/orgs/O/sources/S/', 'concepts', 'a%20b'), '/orgs/O/sources/S/concepts/a%2520b/')
  assert.equal(getResourceURL('/orgs/O/sources/S/v1/', 'mappings', '7', '22'), '/orgs/O/sources/S/v1/mappings/7/22/')
})

test("a list row's stored ID comes from its URL, as the API stored it", () => {
  assert.equal(getStoredId({id: 'a:b', url: '/orgs/O/sources/S/concepts/a%3Ab/'}, 'concepts'), 'a%3Ab')
  assert.equal(getStoredId({id: 'a b', url: '/orgs/O/sources/S/concepts/a b/'}, 'concepts'), 'a b')
  assert.equal(getStoredId({id: 'a%20b', url: '/users/u/sources/S/concepts/a%2520b/', version_url: '/users/u/sources/S/concepts/a%2520b/7/'}, 'concepts'), 'a%2520b')
  assert.equal(getStoredId({id: 'concepts', url: '/orgs/O/sources/S/concepts/concepts/'}, 'concepts'), 'concepts')
  assert.equal(getStoredId({id: 'a:b', version_url: '/orgs/O/sources/S/mappings/a%3Ab/9/'}, 'mappings'), 'a%3Ab')
  assert.equal(getStoredId({id: '7'}, 'concepts'), '7')
  assert.equal(getStoredId({id: '7', url: '/orgs/O/sources/S/'}, 'concepts'), '7')
})
