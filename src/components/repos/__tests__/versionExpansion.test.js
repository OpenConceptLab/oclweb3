import test from 'node:test'
import assert from 'node:assert/strict'

const {
  shouldAskForExpansion, shouldShowAutoexpand, getExpansionChoices, getDefaultExpansion, getExpansionPayload, getExpansionURLPayload, createWaitsForExpansion,
  waitsForToggles, getReferencesFromChoices, getReferencesFromPayload, collectAllPages, getPageItems } = await import('../versionExpansion.js')

const create = {edit: false, isCollection: true}
const head = '/orgs/MyOrg/collections/MyCollection/HEAD/expansions/autoexpand-HEAD/'

test('with the lock toggle off, creating a version keeps the autoexpand checkbox and asks nothing', () => {
  const args = {...create, lockToggle: false, headExpansionURL: head}
  assert.equal(shouldAskForExpansion(args), false)
  assert.equal(shouldShowAutoexpand(args), true)
  assert.deepEqual(getExpansionPayload(undefined), {})
})

test('with the lock toggle on and no HEAD expansion, the choices are latest and none, latest first', () => {
  const args = {...create, lockToggle: true, headExpansionURL: null}
  assert.equal(shouldAskForExpansion(args), true)
  assert.equal(shouldShowAutoexpand(args), false)
  assert.deepEqual(getExpansionChoices(args), ['latest', 'none'])
  assert.equal(getDefaultExpansion(args), 'latest')
})

test('with the lock toggle on and a HEAD expansion, lock is offered and is the default', () => {
  const args = {...create, lockToggle: true, headExpansionURL: head}
  assert.deepEqual(getExpansionChoices(args), ['lock', 'latest', 'none'])
  assert.equal(getDefaultExpansion(args), 'lock')
})

test('editing a version asks nothing and shows the checkbox, whatever the toggle', () => {
  for(const lockToggle of [true, false]) {
    const args = {edit: true, isCollection: true, lockToggle, headExpansionURL: head}
    assert.equal(shouldAskForExpansion(args), false)
    assert.equal(shouldShowAutoexpand(args), true)
  }
})

test('source versions get neither the popup nor the checkbox', () => {
  const args = {edit: false, isCollection: false, lockToggle: true, headExpansionURL: head}
  assert.equal(shouldAskForExpansion(args), false)
  assert.equal(shouldShowAutoexpand(args), false)
})

test('each choice maps to its expansion and autoexpand pair', () => {
  assert.deepEqual(getExpansionPayload('lock'), {expansion: 'lock', autoexpand: true})
  assert.deepEqual(getExpansionPayload('latest'), {expansion: 'latest', autoexpand: true})
  assert.deepEqual(getExpansionPayload('none'), {expansion: 'none', autoexpand: false})
})

test("an edit sends the default expansion only when it's changed, so one its seed made since the form opened is kept", () => {
  const V2 = '/orgs/OCL/collections/C/v2/'
  const SEEDED = `${V2}expansions/autoexpand-v2/`
  // opened while seeding: no default then, and none chosen in the form
  assert.equal(getExpansionURLPayload({edit: true, value: '', version: {expansion_url: null}}), undefined)
  assert.equal(getExpansionURLPayload({edit: true, value: SEEDED, version: {expansion_url: SEEDED}}), undefined)
  // changed in the form: another default, or none
  assert.equal(getExpansionURLPayload({edit: true, value: `${V2}expansions/other/`, version: {expansion_url: SEEDED}}), `${V2}expansions/other/`)
  assert.equal(getExpansionURLPayload({edit: true, value: '', version: {expansion_url: SEEDED}}), null)
  // a new version sends it as before
  assert.equal(getExpansionURLPayload({edit: false, value: '', version: {expansion_url: SEEDED}}), null)
})

test('a new collection version that builds an expansion is released once that is built, not as it is made', () => {
  const waits = args => createWaitsForExpansion({edit: false, isCollection: true, lockToggle: false, autoexpand: true, ...args})
  assert.equal(waits({}), true)
  assert.equal(waits({autoexpand: false}), false)
  // with the lock toggle, the expansion is chosen after Submit, and only "none" builds none
  for(const expansion of [null, 'lock', 'latest'])
    assert.equal(waits({lockToggle: true, autoexpand: false, expansion}), true)
  assert.equal(waits({lockToggle: true, expansion: 'none'}), false)
  // an edit (the page says when it waits), and a source version, don't wait here
  assert.equal(waits({edit: true}), false)
  assert.equal(waits({isCollection: false}), false)
})

test('copying an older version\'s references offers lock when that version has an expansion, whatever HEAD has', () => {
  const v1 = {id: 'v1', expansion_url: '/orgs/MyOrg/collections/MyCollection/v1/expansions/autoexpand-v1/'}
  assert.deepEqual(getExpansionChoices({...create, lockToggle: true, headExpansionURL: null, referencesFrom: v1}), ['lock', 'latest', 'none'])
  assert.deepEqual(getExpansionChoices({...create, lockToggle: true, headExpansionURL: head, referencesFrom: {id: 'v0', expansion_url: null}}), ['latest', 'none'])
  assert.deepEqual(getExpansionChoices({...create, lockToggle: false, headExpansionURL: head, referencesFrom: v1}), ['latest', 'none'])
  assert.equal(getDefaultExpansion({...create, lockToggle: true, headExpansionURL: null, referencesFrom: v1}), 'lock')
})

test('the versions to copy references from leave out HEAD, inactive versions and those still being built, newest first', () => {
  const versions = [
    {id: 'HEAD', created_at: '2026-12-01'},
    {id: 'v1', created_at: '2026-01-01'},
    {id: 'v2', created_at: '2026-06-01'},
    {id: 'v3', created_at: '2026-07-01', is_processing: true},
    {id: 'v4', created_at: '2026-08-01', is_active: false},
  ]
  assert.deepEqual(getReferencesFromChoices(versions).map(version => version.id), ['v2', 'v1'])
  assert.deepEqual(getReferencesFromChoices(undefined), [])
})

test('the references choice is sent only for an older version', () => {
  assert.deepEqual(getReferencesFromPayload(null), {})
  assert.deepEqual(getReferencesFromPayload({id: 'v1'}), {references_from: 'v1'})
})

test('the versions to copy references from come from every page, so one on page two can be chosen', async () => {
  const pages = {1: [{id: 'v3', created_at: '2026-03-01'}, {id: 'v2', created_at: '2026-02-01'}], 2: [{id: 'v1', created_at: '2026-01-01'}]}
  const asked = []
  const versions = await collectAllPages(async page => { asked.push(page); return pages[page] }, 2)
  assert.deepEqual(asked, [1, 2])
  assert.deepEqual(getReferencesFromChoices(versions).map(version => version.id), ['v3', 'v2', 'v1'])
})

test('a version the verbose list reports as still being built is not offered', () => {
  const versions = [{id: 'v2', created_at: '2026-02-01', is_processing: true}, {id: 'v1', created_at: '2026-01-01', is_processing: false}]
  assert.deepEqual(getReferencesFromChoices(versions).map(version => version.id), ['v1'])
})

test('a failed page is an error, not the last page, whether HTTP or network', async () => {
  assert.deepEqual(getPageItems({status: 200, data: [{id: 'v1'}]}), [{id: 'v1'}])
  assert.throws(() => getPageItems({status: 500, detail: 'Server error'}), /Server error/)
  assert.throws(() => getPageItems({message: 'Network Error'}), /Network Error/)
  assert.throws(() => getPageItems(undefined))

  const responses = {1: {status: 200, data: [{id: 'v3'}, {id: 'v2'}]}, 2: {status: 502, detail: 'Bad gateway'}}
  await assert.rejects(collectAllPages(async page => getPageItems(responses[page]), 2), /Bad gateway/)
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
