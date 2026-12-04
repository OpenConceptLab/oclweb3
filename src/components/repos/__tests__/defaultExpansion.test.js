import test from 'node:test'
import assert from 'node:assert/strict'

const { findDefaultExpansion, getDefaultExpansionLabel } = await import('../defaultExpansion.js')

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
})

test('the default is named by its URL until the expansions have loaded', () => {
  assert.equal(label({...NONE, expansion_url: SECOND.url}, undefined), 'second')
})

test('a version that will get its expansion says so until it has one', () => {
  const version = {...NONE, autoexpand: true}
  assert.equal(label(version, []), 'repo.autoexpand')
  assert.equal(label(version, undefined), 'repo.autoexpand')
  // the expansions can load before a version being built is read again with its default
  assert.equal(label({...version, is_processing: true}, [FIRST]), 'repo.autoexpand')
})

test('a version without expansions or autoexpand has none', () => {
  assert.equal(label(NONE, []), 'common.none')
  assert.equal(label(NONE, undefined), 'common.none')
})
