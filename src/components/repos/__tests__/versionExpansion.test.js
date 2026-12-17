import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const {
  opensNewExpansion, shouldShowAutoexpand, getAutoexpandLabelKey, getCollectionVersionPayload, getExpansionURLPayload, createWaitsForExpansion,
  waitsForToggles,
} = await import('../versionExpansion.js')
const { HEAD, COPY, CUSTOM, NONE, getCreatePayload, getPresetParameters } = loadModule('components/repos/newExpansionPresets')

const create = {edit: false, isCollection: true}
const HEAD_DEFAULT = {
  url: '/orgs/O/collections/C/HEAD/expansions/e/', mnemonic: 'e', default: true, collection_version: 'HEAD',
  parameters: {activeOnly: true, 'system-version': '/orgs/CIEL/sources/CIEL/2026-10/'},
}
const newVersion = expansion => getCollectionVersionPayload({edit: false, autoexpand: true, expansionURL: '', version: {}, expansion})

test('with the lock toggle off, creating a version keeps the Auto-expand checkbox and opens nothing', () => {
  const args = {...create, lockToggle: false, autoexpand: true}
  assert.equal(opensNewExpansion(args), false)
  assert.equal(shouldShowAutoexpand(args), true)
  assert.equal(getAutoexpandLabelKey(args), 'repo.autoexpand')
  assert.deepEqual(getCollectionVersionPayload({edit: false, autoexpand: true, expansionURL: '', version: {}}), {autoexpand: true, expansion_url: null})
})

test('with the lock toggle on, "Create an expansion" ticked opens the New Expansion screen; left off, it opens nothing', () => {
  const args = {...create, lockToggle: true}
  assert.equal(getAutoexpandLabelKey(args), 'repo.version.form.create_expansion')
  assert.equal(opensNewExpansion({...args, autoexpand: true}), true)
  assert.equal(opensNewExpansion({...args, autoexpand: false}), false)
})

test('editing a version opens nothing and shows the Auto-expand checkbox, whatever the toggle', () => {
  for(const lockToggle of [true, false]) {
    const args = {edit: true, isCollection: true, lockToggle, autoexpand: true}
    assert.equal(opensNewExpansion(args), false)
    assert.equal(shouldShowAutoexpand(args), true)
    assert.equal(getAutoexpandLabelKey(args), 'repo.autoexpand')
  }
})

test('source versions get neither the screen nor the checkbox', () => {
  const args = {edit: false, isCollection: false, lockToggle: true, autoexpand: true}
  assert.equal(opensNewExpansion(args), false)
  assert.equal(shouldShowAutoexpand(args), false)
})

test('a new version with no expansion sends autoexpand false and no expansion', () => {
  const payload = getCollectionVersionPayload({edit: false, autoexpand: false, expansionURL: '', version: {}})
  assert.deepEqual(payload, {autoexpand: false, expansion_url: null})
})

test('"Same as HEAD" sends parameters_from HEAD and no parameters', () => {
  const {fields, hidden} = getPresetParameters(HEAD, HEAD_DEFAULT)
  const expansion = getCreatePayload({mnemonic: ' e ', fields, hidden, preset: HEAD, base: HEAD_DEFAULT})
  assert.deepEqual(newVersion(expansion), {autoexpand: true, expansion_url: null, expansion: {mnemonic: 'e', parameters_from: 'HEAD'}})
})

test('"Same as HEAD" with activeOnly turned off sends parameters_from HEAD and that change alone', () => {
  const {fields, hidden} = getPresetParameters(HEAD, HEAD_DEFAULT)
  const expansion = getCreatePayload({mnemonic: 'e', fields: {...fields, activeOnly: false}, hidden, preset: HEAD, base: HEAD_DEFAULT})
  assert.deepEqual(newVersion(expansion).expansion, {mnemonic: 'e', parameters_from: 'HEAD', parameters: {activeOnly: false}})
})

test('a copy, custom and none send the parameters shown, never parameters_from', () => {
  const copy = getPresetParameters(COPY, HEAD_DEFAULT)
  assert.deepEqual(newVersion(getCreatePayload({mnemonic: 'e', ...copy, preset: COPY})).expansion, {
    mnemonic: 'e', parameters: {activeOnly: true, 'system-version': '/orgs/CIEL/sources/CIEL/2026-10/'},
  })
  const custom = getCreatePayload({mnemonic: 'x', fields: {...copy.fields, activeOnly: false, count: '10'}, preset: CUSTOM})
  assert.deepEqual(newVersion(custom).expansion, {mnemonic: 'x', parameters: {count: 10, 'system-version': '/orgs/CIEL/sources/CIEL/2026-10/'}})
  const none = getCreatePayload({mnemonic: 'x', ...getPresetParameters(NONE, null), preset: NONE})
  assert.deepEqual(newVersion(none), {autoexpand: true, expansion_url: null, expansion: {mnemonic: 'x', parameters: {}}})
})

test("an edit sends the default expansion only when it's changed, so one its seed made since the form opened is kept", () => {
  const V2 = '/orgs/OCL/collections/C/v2/'
  const SEEDED = `${V2}expansions/autoexpand-v2/`
  assert.equal(getExpansionURLPayload({edit: true, value: '', version: {expansion_url: null}}), undefined)
  assert.equal(getExpansionURLPayload({edit: true, value: SEEDED, version: {expansion_url: SEEDED}}), undefined)
  assert.equal(getExpansionURLPayload({edit: true, value: `${V2}expansions/other/`, version: {expansion_url: SEEDED}}), `${V2}expansions/other/`)
  assert.equal(getExpansionURLPayload({edit: true, value: '', version: {expansion_url: SEEDED}}), null)
  assert.equal(getExpansionURLPayload({edit: false, value: '', version: {expansion_url: SEEDED}}), null)
  assert.deepEqual(getCollectionVersionPayload({edit: true, autoexpand: true, expansionURL: SEEDED, version: {expansion_url: SEEDED}}), {autoexpand: true})
})

test('a new collection version that builds an expansion is released once that is built, not as it is made', () => {
  const waits = args => createWaitsForExpansion({edit: false, isCollection: true, autoexpand: true, ...args})
  assert.equal(waits({}), true)
  assert.equal(waits({autoexpand: false}), false)
  assert.equal(waits({edit: true}), false)
  assert.equal(waits({isCollection: false}), false)
})

test('a new collection version waits for the toggles while they load, and not once they have or failed', () => {
  assert.equal(waitsForToggles({...create, togglesLoaded: false}), true)
  assert.equal(waitsForToggles({...create, togglesLoaded: true}), false)
})

test('edits, source versions and a form with no toggles state never wait', () => {
  assert.equal(waitsForToggles({edit: true, isCollection: true, togglesLoaded: false}), false)
  assert.equal(waitsForToggles({edit: false, isCollection: false, togglesLoaded: false}), false)
  assert.equal(waitsForToggles({...create, togglesLoaded: undefined}), false)
})
