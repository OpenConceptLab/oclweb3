import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const { getExpansionRepoVersions, getLockedRepoVersion, getRepoFromURL, getRepoVersionKind } = await import('../expansionRepoVersions.js')

const repoVersion = (type, shortCode, name, owner) => ({
  owner, short_code: shortCode, version: name, url: `/orgs/${owner}/${type}/${shortCode}/`,
  version_url: `/orgs/${owner}/${type}/${shortCode}/${name}/`,
})
const version = (shortCode, name, owner = 'OCL') => repoVersion('sources', shortCode, name, owner)
const valueSet = (shortCode, name, owner = 'OCL') => repoVersion('collections', shortCode, name, owner)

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

const lock = (expansion, lockingOn) => Object.fromEntries(
  getExpansionRepoVersions(expansion, lockingOn).map(item => [`${item.version.short_code}:${item.version.version}`, item.lock]))
const HEAD_DEFAULT = {default: true, collection_version: 'HEAD'}

test("HEAD's default expansion locks what it evaluated, while the server's locking is on", () => {
  const lists = {explicit_source_versions: [version('CIEL', 'v1')], evaluated_source_versions: [version('LOINC', '2.82')]}
  assert.deepEqual(lock({...lists, ...HEAD_DEFAULT}, true), {'CIEL:v1': null, 'LOINC:2.82': 'until_rebuild'})
  assert.deepEqual(lock({...lists, default: true, url: '/orgs/O/collections/C/HEAD/expansions/e/'}, true)['LOINC:2.82'], 'until_rebuild')
  assert.equal(lock({...lists, ...HEAD_DEFAULT}, false)['LOINC:2.82'], null)
  assert.equal(lock({...lists, ...HEAD_DEFAULT, default: false}, true)['LOINC:2.82'], null)
  // a version takes no new references, and a rebuild decides again
  assert.equal(lock({...lists, default: true, collection_version: 'v1'}, true)['LOINC:2.82'], null)
})

test('of two evaluated versions of a repo, only the newest is the lock', () => {
  assert.deepEqual(lock({...HEAD_DEFAULT, evaluated_source_versions: [
    {...version('CIEL', 'v2'), created_at: '2026-02-01T00:00:00Z'},
    {...version('CIEL', 'v1'), created_at: '2026-01-01T00:00:00Z'},
    {...version('LOINC', 'v1'), created_at: '2025-01-01T00:00:00Z'},
  ]}, true), {'CIEL:v2': 'until_rebuild', 'CIEL:v1': null, 'LOINC:v1': 'until_rebuild'})
})

test('a rebuild keeps what system-version names, by URL or canonical URL, and the value sets copied from HEAD', () => {
  const copied = {
    built_with: 'lock', default: true, collection_version: 'v1',
    parameters: {'system-version': 'https://loinc.org|2.82, /orgs/OCL/sources/CIEL/|v1'},
    evaluated_source_versions: [
      version('CIEL', 'v1'), {...version('LOINC', '2.82'), canonical_url: 'https://loinc.org'}, version('RxNorm', 'v1')],
    evaluated_collection_versions: [valueSet('VS', 'v1')],
  }
  const expected = {'CIEL:v1': 'kept', 'LOINC:2.82': 'kept', 'RxNorm:v1': null, 'VS:v1': 'kept'}
  assert.deepEqual(lock(copied, false), expected)
  assert.deepEqual(lock(copied, true), expected)
  // without Copy HEAD's parameters only system-version is kept
  assert.equal(lock({...copied, built_with: null}, true)['VS:v1'], null)
  assert.equal(lock({...copied, ...HEAD_DEFAULT, built_with: null}, true)['RxNorm:v1'], 'until_rebuild')
})

test('every form system-version takes is matched', () => {
  const locks = systemVersion => lock({
    parameters: {'system-version': systemVersion}, evaluated_source_versions: [version('CIEL', 'v1'), version('LOINC', 'v1')],
  })
  for(const entry of ['/orgs/OCL/sources/CIEL/|v1', '/orgs/OCL/sources/CIEL|v1', '/orgs/OCL/sources/CIEL/v1/', '/orgs/OCL/sources/CIEL/v1'])
    assert.deepEqual(locks(entry), {'CIEL:v1': 'kept', 'LOINC:v1': null}, entry)
  assert.deepEqual(locks(['/orgs/OCL/sources/CIEL/|v1', '/orgs/OCL/sources/LOINC/v1/']), {'CIEL:v1': 'kept', 'LOINC:v1': 'kept'})
  assert.deepEqual(locks('/orgs/OCL/sources/CIEL/|v2'), {'CIEL:v1': null, 'LOINC:v1': null})
  assert.deepEqual(locks(undefined), {'CIEL:v1': null, 'LOINC:v1': null})
})

test('a canonical URL two listed repos share names neither, and system-version never names a collection', () => {
  const canonical_url = 'https://loinc.org'
  const items = getExpansionRepoVersions({
    parameters: {'system-version': 'https://loinc.org|v1'},
    evaluated_source_versions: ['A', 'B'].map(owner => ({...version('LOINC', 'v1', owner), canonical_url})),
    evaluated_collection_versions: [{...valueSet('VS', 'v1'), canonical_url}],
  })
  assert.deepEqual(items.map(item => item.lock), [null, null, null])
})

test('of two evaluated versions of a value set, a lock-built expansion keeps the newest', () => {
  assert.deepEqual(lock({built_with: 'lock', evaluated_collection_versions: [
    {...valueSet('VS', 'v1'), created_at: '2026-01-01T00:00:00Z'},
    {...valueSet('VS', 'v2'), created_at: '2026-02-01T00:00:00Z'},
  ]}), {'VS:v1': null, 'VS:v2': 'kept'})
})

test("a repo's lock is what system-version names, else the newest evaluated version", () => {
  const CIEL = {url: '/orgs/OCL/sources/CIEL/'}
  const expansion = {...HEAD_DEFAULT, evaluated_source_versions: [
    {...version('CIEL', 'v1'), created_at: '2026-01-01T00:00:00Z'},
    {...version('CIEL', 'v2'), created_at: '2026-02-01T00:00:00Z'},
  ]}
  const getVersion = (...args) => getLockedRepoVersion(...args)?.version.version
  assert.equal(getVersion(expansion, CIEL, true), 'v2')
  assert.equal(getVersion({...expansion, parameters: {'system-version': '/orgs/OCL/sources/CIEL/|v1'}}, CIEL, true), 'v1')
  assert.equal(getVersion(expansion, CIEL, false), undefined)
  assert.equal(getVersion(expansion, {url: '/orgs/OCL/sources/LOINC/'}, true), undefined)
  // a version only a pinned reference names is no lock
  assert.equal(getVersion({...HEAD_DEFAULT, explicit_source_versions: [version('CIEL', 'v1')]}, CIEL, true), undefined)
  assert.equal(getVersion(undefined, CIEL, true), undefined)
})

test('an expansion with no versions gives an empty list', () => {
  assert.deepEqual(getExpansionRepoVersions(null), [])
  assert.deepEqual(getExpansionRepoVersions({explicit_source_versions: [null]}), [])
})

test('groups explicit versions first, then evaluated, locked first in each', () => {
  const items = getExpansionRepoVersions({
    ...HEAD_DEFAULT,
    explicit_source_versions: [version('Alpha', 'v1'), version('Beta', 'v1')],
    evaluated_source_versions: [version('Beta', 'v1'), version('Gamma', 'v1')],
    evaluated_collection_versions: [valueSet('Delta', 'v1')],
  }, true)
  assert.deepEqual(items.map(item => [item.version.short_code, item.explicit, Boolean(item.lock)]), [
    ['Beta', true, true],
    ['Alpha', true, false],
    ['Delta', false, true],
    ['Gamma', false, true],
  ])
})

test('every repo version label is in each language', () => {
  for(const locale of ['en', 'es', 'pt-BR', 'zh']) {
    const { repo } = JSON.parse(readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url)).toString())
    for(const key of ['repo_versions', 'repo_version_explicit_tooltip', 'repo_version_evaluated_tooltip', 'repo_version_locked_tooltip', 'repo_version_lock_kept_tooltip'])
      assert.ok(repo[key], `${locale}: ${key}`)
  }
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

test("a repo version's kind: explicit when a reference names it, evaluated when unversioned references resolved to it", () => {
  const first = version('CIEL', 'v1')
  const items = getExpansionRepoVersions({explicit_source_versions: [first], evaluated_source_versions: [first, version('LOINC', '2.82')]})
  assert.deepEqual(items.map(getRepoVersionKind), ['both', 'evaluated'])
  assert.equal(getRepoVersionKind({explicit: true, evaluated: false}), 'explicit')
  assert.equal(getRepoVersionKind({explicit: false, evaluated: true}), 'evaluated')
})
