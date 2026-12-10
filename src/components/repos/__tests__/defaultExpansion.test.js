import test from 'node:test'
import assert from 'node:assert/strict'

const { findDefaultExpansion, getDefaultExpansionLabel, getReleaseError, getReleaseWait, isDefaultBuildFailed, createBuildReadGuard } = await import('../defaultExpansion.js')

const t = key => key
const V1 = '/orgs/OCL/collections/Panel/v1/'
const FIRST = {url: `${V1}expansions/first/`, mnemonic: 'first'}
const SECOND = {url: `${V1}expansions/second/`, mnemonic: 'second'}
const NONE = {version: 'v1', version_url: V1, autoexpand: false, expansion_url: null}
const label = (version, expansions) => getDefaultExpansionLabel(t, version, expansions)

test('the default expansion is the one the version names, wherever it is in the list', () => {
  const version = {...NONE, expansion_url: SECOND.url}
  assert.equal(findDefaultExpansion(version, [FIRST, SECOND]), SECOND)
  assert.equal(label(version, [FIRST, SECOND]), 'second')
})

test('a version with expansions and no default says that it has none', () => {
  for(const expansion_url of [null, '', undefined]) {
    assert.equal(findDefaultExpansion({...NONE, expansion_url}, [FIRST, SECOND]), null)
    assert.equal(label({...NONE, expansion_url}, [FIRST, SECOND]), 'common.none')
  }
  // autoexpand only says what was asked for when the version was made
  assert.equal(label({...NONE, autoexpand: true}, [{...FIRST, auto: true}]), 'common.none')
  // a rebuild or an export gives it no default
  assert.equal(label({...NONE, autoexpand: true, is_processing: true}, [{...FIRST, is_processing: true}]), 'common.none')
})

test('the default is named by its URL until the expansions have loaded', () => {
  assert.equal(label({...NONE, expansion_url: SECOND.url}, undefined), 'second')
})

test('a version that will get its expansion says so until it has one', () => {
  const version = {...NONE, autoexpand: true}
  assert.equal(label(version, []), 'repo.autoexpand')
  assert.equal(label(version, undefined), 'repo.autoexpand')
})

test('a version without expansions or autoexpand has none', () => {
  assert.equal(label(NONE, []), 'common.none')
  assert.equal(label(NONE, undefined), 'common.none')
})

const WAIT = 'repo.release_waits_for_expansion'

test('Release waits while the default expansion is processing, and not once it is built', () => {
  const version = {...NONE, autoexpand: true, expansion_url: FIRST.url}
  assert.equal(getReleaseWait(t, version, true), WAIT)
  assert.equal(getReleaseWait(t, version, false), null)
  // the version itself processing (an export) isn't its default expansion being built
  assert.equal(getReleaseWait(t, {...version, is_processing: true}, false), null)
})

test('Release waits while a version that expands itself is processing with no default yet: its seed makes it', () => {
  const seeding = {...NONE, autoexpand: true, is_processing: true}
  assert.equal(getReleaseWait(t, seeding, false), WAIT)
  // seeded, it releases
  assert.equal(getReleaseWait(t, {...seeding, is_processing: false}, false), null)
})

test('a version with no expansion releases as before, processing or not', () => {
  for(const is_processing of [false, true])
    assert.equal(getReleaseWait(t, {...NONE, is_processing}, false), null)
})

test('Un-Release never waits, and no version is no wait', () => {
  assert.equal(getReleaseWait(t, {...NONE, autoexpand: true, expansion_url: FIRST.url, released: true}, true), null)
  assert.equal(getReleaseWait(t, null, true), null)
  assert.equal(getReleaseWait(t, undefined, false), null)
})

const REBUILD = 'repo.release_waits_for_rebuild'

test('Release waits for a rebuild while the default expansion failed its last build, and not once a rebuild succeeds', () => {
  const version = {...NONE, autoexpand: true, expansion_url: FIRST.url}
  assert.equal(getReleaseWait(t, version, false, true), REBUILD)
  assert.equal(getReleaseWait(t, version, false, false), null)
  // the rebuild itself is the build Release waits for
  assert.equal(getReleaseWait(t, version, true, true), WAIT)
})

test('a failed build never holds Un-Release, nor a version that names no default', () => {
  assert.equal(getReleaseWait(t, {...NONE, expansion_url: FIRST.url, released: true}, false, true), null)
  assert.equal(getReleaseWait(t, NONE, false, true), null)
})

test("a refused release says the API's reason, and a generic error only without one", () => {
  const reason = "This version's expansion failed to build. Rebuild it, then release the version."
  assert.equal(getReleaseError(t, {detail: reason}), reason)
  assert.equal(getReleaseError(t, {data: {detail: reason}}), reason)
  assert.equal(getReleaseError(t, 'Network Error'), 'common.generic_error')
})

test("the default expansion's own build read stands over the list's, even when the list doesn't have it", () => {
  const FAILED_AT = '2026-12-01T10:00:00Z'
  const version = {...NONE, expansion_url: SECOND.url}
  const listed = [FIRST, {...SECOND, build_failed_at: null}]
  assert.equal(isDefaultBuildFailed(version, listed, {}), false)
  assert.equal(isDefaultBuildFailed(version, [FIRST, {...SECOND, build_failed_at: FAILED_AT}], {}), true)
  // read since the list: failed elsewhere, or rebuilt elsewhere
  assert.equal(isDefaultBuildFailed(version, listed, {[SECOND.url]: {buildFailedAt: FAILED_AT}}), true)
  assert.equal(isDefaultBuildFailed(version, [{...SECOND, build_failed_at: FAILED_AT}], {[SECOND.url]: {buildFailedAt: null}}), false)
  // a list that failed to load, or hasn't loaded yet
  for(const expansions of [[], undefined])
    assert.equal(isDefaultBuildFailed(version, expansions, {[SECOND.url]: {buildFailedAt: FAILED_AT}}), true)
  // another expansion's read, or a version with no default, isn't this one's
  assert.equal(isDefaultBuildFailed(version, listed, {[FIRST.url]: {buildFailedAt: FAILED_AT}}), false)
  assert.equal(isDefaultBuildFailed(NONE, listed, {[SECOND.url]: {buildFailedAt: FAILED_AT}}), false)
})

test("an earlier menu's build read that lands late is dropped, as is one a build started or ended since", () => {
  const guard = createBuildReadGuard()
  // opened while the build had failed, then again after a rebuild elsewhere: the newer answer lands first
  const first = guard.start(SECOND.url)
  const second = guard.start(SECOND.url)
  assert.deepEqual([first(), second()], [false, true])
  // another expansion's reads are its own
  const other = guard.start(FIRST.url)
  assert.equal(second(), true)
  guard.invalidate(SECOND.url)
  assert.deepEqual([second(), other()], [false, true])
  guard.invalidate(`${V1}expansions/never-read/`)
})
