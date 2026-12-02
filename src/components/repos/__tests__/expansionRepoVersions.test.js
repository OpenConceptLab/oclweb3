import test from 'node:test'
import assert from 'node:assert/strict'

const { getExpansionRepoVersions, getRepoFromURL } = await import('../expansionRepoVersions.js')

const version = (shortCode, name, owner = 'OCL') => ({
  owner, short_code: shortCode, version: name, version_url: `/orgs/${owner}/sources/${shortCode}/${name}/`,
})

test('merges explicit and evaluated versions, marking a version in both once', () => {
  const items = getExpansionRepoVersions({
    explicit_source_versions: [version('CIEL', 'v1')],
    evaluated_source_versions: [version('CIEL', 'v1'), version('LOINC', '2.82')],
  })
  assert.deepEqual(items.map(item => [item.version.short_code, item.explicit, item.evaluated]), [
    ['CIEL', true, true],
    ['LOINC', false, true],
  ])
})

test('includes collection versions, explicit ones first', () => {
  const items = getExpansionRepoVersions({
    explicit_collection_versions: [version('Zeta', 'v2')],
    evaluated_source_versions: [version('Alpha', 'v1')],
  })
  assert.deepEqual(items.map(item => item.version.short_code), ['Zeta', 'Alpha'])
})

test('only a default expansion\'s evaluated versions are locked', () => {
  const lists = {explicit_source_versions: [version('CIEL', 'v1')], evaluated_source_versions: [version('LOINC', '2.82')]}
  assert.deepEqual(getExpansionRepoVersions({...lists, default: true}).map(item => item.locked), [false, true])
  assert.deepEqual(getExpansionRepoVersions(lists).map(item => item.locked), [false, false])
})

test('an expansion with no versions gives an empty list', () => {
  assert.deepEqual(getExpansionRepoVersions(null), [])
  assert.deepEqual(getExpansionRepoVersions({explicit_source_versions: [null]}), [])
})

test('groups explicit versions first, then evaluated, locked first in each', () => {
  const items = getExpansionRepoVersions({
    default: true,
    explicit_source_versions: [version('Beta', 'v1'), version('Alpha', 'v1')],
    evaluated_source_versions: [version('Beta', 'v1'), version('Gamma', 'v1')],
    evaluated_collection_versions: [version('Delta', 'v1')],
  })
  assert.deepEqual(items.map(item => [item.version.short_code, item.explicit, item.locked]), [
    ['Beta', true, true],
    ['Alpha', true, false],
    ['Delta', false, true],
    ['Gamma', false, true],
  ])
})

test('reads a repo, or one of its versions, from a URL', () => {
  assert.deepEqual(getRepoFromURL('/users/jo/sources/CIEL/'), {
    url: '/users/jo/sources/CIEL/', owner: 'jo', owner_type: 'User', short_code: 'CIEL', id: 'CIEL', type: 'Source',
  })
  assert.deepEqual(getRepoFromURL('/orgs/OCL/collections/C1/', 'HEAD'), {
    url: '/orgs/OCL/collections/C1/', owner: 'OCL', owner_type: 'Organization', short_code: 'C1', id: 'C1',
    version: 'HEAD', version_url: '/orgs/OCL/collections/C1/', type: 'Collection Version',
  })
  assert.equal(getRepoFromURL('/orgs/OCL/sources/CIEL/v2/').version_url, '/orgs/OCL/sources/CIEL/v2/')
  assert.equal(getRepoFromURL('/orgs/OCL/'), null)
  assert.equal(getRepoFromURL(null), null)
})
