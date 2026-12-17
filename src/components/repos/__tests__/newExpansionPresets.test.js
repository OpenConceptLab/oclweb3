import test from 'node:test'
import assert from 'node:assert/strict'
import omit from 'lodash/omit.js'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const {
  COPY, CUSTOM, HEAD, NONE, PARAMETERS, SHOWN_PARAMETERS, getCreatePayload, getHeadChanges, getInvalidParameters, removesHeadEntry, getHeadCopyOptions, getNewVersionScreen, getNewVersionStart, getPinnedRepoVersions,
  getPresetParameters, getSuggestedID, isHeadDefault, isReleaseCreate, isValidDate, isValidID, isValidWholeNumber,
} = loadModule('components/repos/newExpansionPresets')
const { getHeadExpansionsRead } = loadModule('components/repos/expansionReads')

const CIEL_10 = '/orgs/CIEL/sources/CIEL/2026-10/'
const BASE = {
  url: '/orgs/O/collections/C/HEAD/expansions/e/', mnemonic: 'e', default: true, collection_version: 'HEAD', canonical_url: 'http://x/vs',
  parameters: {activeOnly: true, filter: 'blood', 'system-version': CIEL_10, includeDesignations: true},
}

const BLANK = {
  filter: '', date: '', offset: '', count: '', includeDesignations: true, includeDefinition: false, activeOnly: false, excludeNested: true,
  excludeNotForUI: true, excludePostCoordinated: true, 'exclude-system': '', 'system-version': '', 'check-system-version': '', 'force-system-version': '',
}

test("custom shows every parameter OCL's API accepts, in FHIR's $expand order, under FHIR's names", () => {
  assert.deepEqual(SHOWN_PARAMETERS, [
    'filter', 'date', 'offset', 'count', 'includeDesignations', 'includeDefinition', 'activeOnly', 'excludeNested', 'excludeNotForUI',
    'excludePostCoordinated', 'exclude-system', 'system-version', 'check-system-version', 'force-system-version',
  ])
  assert.equal(PARAMETERS.length, 14)
  assert.equal(CUSTOM, 'custom')
})

test("none and custom start from no parameters; a copy fills them with the expansion's, nothing more", () => {
  assert.deepEqual(getPresetParameters(NONE, BASE), {fields: BLANK, hidden: {}})
  assert.deepEqual(getPresetParameters(CUSTOM, BASE), {fields: BLANK, hidden: {}})
  assert.deepEqual(getPresetParameters(COPY, null).hidden, {})
  const copy = getPresetParameters(COPY, BASE)
  assert.deepEqual(copy.fields, {...BLANK, filter: 'blood', activeOnly: true, 'system-version': CIEL_10})
  assert.deepEqual(copy.hidden, {})
})

test('a create sends the ID and the parameters that differ from what the API gives one left out, never parameters_from', () => {
  const {fields, hidden} = getPresetParameters(COPY, BASE)
  for(const preset of [undefined, NONE, COPY, CUSTOM]) {
    const payload = getCreatePayload({mnemonic: ' e-2 ', fields: {...fields, filter: ' '}, hidden, preset})
    assert.deepEqual(payload, {mnemonic: 'e-2', parameters: {'system-version': CIEL_10, activeOnly: true}})
    assert.equal('parameters_from' in payload, false)
  }
  // no canonical URL is asked for
  assert.deepEqual(getCreatePayload({mnemonic: 'x', fields: getPresetParameters(NONE, null).fields}), {mnemonic: 'x', parameters: {}})
  // a default that's turned off, and a number, go as the API takes them
  const custom = getCreatePayload({mnemonic: 'x', fields: {...BLANK, includeDesignations: false, count: '25', offset: '0', 'check-system-version': 'http://loinc.org|2.82'}})
  assert.deepEqual(custom.parameters, {includeDesignations: false, count: 25, 'check-system-version': 'http://loinc.org|2.82'})
})

test('stored keys as the API reads them; pins the API added are kept in a copy', () => {
  const made = {...BASE, parameters: {'system - version': CIEL_10, unknownKey: 1, 'default-valueset-version': '/orgs/O/collections/VS/v1/', versionsMatch: true}}
  const {fields, hidden} = getPresetParameters(COPY, made)
  assert.equal(fields['system-version'], CIEL_10)
  assert.deepEqual(hidden, {'default-valueset-version': '/orgs/O/collections/VS/v1/', versionsMatch: true})
})

test("HEAD's default is the one with HEAD's URL that is the default", () => {
  assert.equal(isHeadDefault(BASE), true)
  assert.equal(isHeadDefault({...BASE, default: false}), false)
  assert.equal(isHeadDefault({...BASE, url: '/orgs/O/collections/C/v1/expansions/e/', collection_version: 'v1'}), false)
})

test('the ID it suggests is free in the version, from the release, the copy or the day', () => {
  const today = new Date('2026-12-11T10:00:00Z')
  const expansions = [{mnemonic: 'CIEL-2026-11'}, {mnemonic: 'e'}]
  assert.equal(getSuggestedID({preset: COPY, base: {...BASE, parameters: {}}, releases: ['/orgs/CIEL/sources/CIEL/2026-11/'], expansions, today}), 'CIEL-2026-11-2')
  assert.equal(getSuggestedID({preset: COPY, base: BASE, releases: [], expansions, today}), 'e-2')
  // a copy that names a repo version doesn't move to the release, so isn't named for it
  assert.equal(getSuggestedID({preset: COPY, base: BASE, releases: ['/orgs/CIEL/sources/CIEL/2026-11/'], expansions: [], today}), 'e')
  // its parameters alone: what it resolved to isn't copied, so a copy with none named is named for the release
  assert.equal(getSuggestedID({preset: COPY, base: {...BASE, parameters: {}, evaluated_source_versions: [{version: '2026-10', version_url: CIEL_10}]}, releases: ['/orgs/CIEL/sources/CIEL/2026-11/'], expansions: [], today}), 'CIEL-2026-11')
  assert.equal(getSuggestedID({preset: NONE, base: null, expansions, today}), 'expansion-2026-12-11')
})

test('repo versions named are shown by repo and version', () => {
  assert.deepEqual(getPinnedRepoVersions(`${CIEL_10}\nhttp://loinc.org|2.82`), [
    {url: CIEL_10, repo: 'CIEL', version: '2026-10'}, {url: null, repo: 'http://loinc.org', version: '2.82'},
  ])
})

test("a copy of HEAD's default on HEAD with news and no repo version named is the one for newer releases", () => {
  const release = {news: {releases: ['/orgs/CIEL/sources/CIEL/2026-11/']}}
  const args = {isHead: true, base: BASE, headDefault: BASE, preset: COPY, release}
  assert.equal(isReleaseCreate(args), true)
  assert.equal(isReleaseCreate({...args, preset: NONE}), false)
  assert.equal(isReleaseCreate({...args, pinned: true}), false)
  assert.equal(isReleaseCreate({...args, isHead: false}), false)
  assert.equal(isReleaseCreate({...args, release: {news: null}}), false)
  assert.equal(isReleaseCreate({...args, base: {url: 'other/'}}), false)
})

test('the date takes only what OCL can apply, a real day, and IDs the API takes', () => {
  assert.equal(isValidDate(''), true)
  assert.equal(isValidDate('2026, 2026-11, 2026-11-25, 2026-11-25T10:00:00Z'), true)
  assert.equal(isValidDate('yesterday'), false)
  assert.equal(isValidDate('2026-13'), false)
  assert.equal(isValidDate('2026-02-30'), false)
  assert.equal(isValidID('my expansion'), false)
  assert.equal(isValidID('CIEL-2026-11_v.2@x'), true)
})

test('a filter is one text, and a parameter cleared is left out', () => {
  const {fields, hidden} = getPresetParameters(COPY, {...BASE, parameters: {filter: 'A,B'}})
  assert.equal(getCreatePayload({mnemonic: 'x', fields: {...fields, filter: 'A, B'}, hidden}).parameters.filter, 'A, B')
  assert.deepEqual(getCreatePayload({mnemonic: 'x', fields: {...fields, filter: ''}, hidden}).parameters, {})
})

test("a copy copies the parameters only: what the expansion resolved to isn't filled in", () => {
  const made = {...BASE, parameters: {excludeNested: false}, evaluated_source_versions: [
    {url: '/orgs/RI/sources/LOINC/', canonical_url: 'http://loinc.org', version: '2.82', version_url: '/orgs/RI/sources/LOINC/2.82/'},
  ]}
  const copy = getPresetParameters(COPY, made)
  assert.equal(copy.fields['system-version'], '')
  assert.equal(copy.fields.excludeNested, false)
  assert.deepEqual(getCreatePayload({mnemonic: 'x', ...copy}).parameters, {excludeNested: false})
})

test('a text parameter of 0 is copied as it is; a number at 0 is left blank', () => {
  const copy = getPresetParameters(COPY, {...BASE, parameters: {filter: '0', offset: 0, count: 10}})
  assert.equal(copy.fields.filter, '0')
  assert.equal(copy.fields.offset, '')
  assert.equal(copy.fields.count, '10')
})

test("choosing an expansion to copy fills every field Custom shows from that expansion's stored parameters", () => {
  const stored = {
    filter: 'blood', date: '2026-11', offset: 5, count: 50, includeDesignations: false, includeDefinition: true, activeOnly: true,
    excludeNested: false, excludeNotForUI: false, excludePostCoordinated: false, 'exclude-system': 'http://snomed.info/sct',
    'system-version': `${CIEL_10},http://loinc.org|2.82`, 'check-system-version': 'http://loinc.org|2.81', 'force-system-version': 'http://loinc.org|2.82',
    'default-valueset-version': '/orgs/O/collections/VS/v1/',
  }
  const {fields, hidden} = getPresetParameters(COPY, {...BASE, parameters: stored})
  assert.deepEqual(fields, {
    filter: 'blood', date: '2026-11', offset: '5', count: '50', includeDesignations: false, includeDefinition: true, activeOnly: true,
    excludeNested: false, excludeNotForUI: false, excludePostCoordinated: false, 'exclude-system': 'http://snomed.info/sct',
    'system-version': `${CIEL_10},http://loinc.org|2.82`, 'check-system-version': 'http://loinc.org|2.81', 'force-system-version': 'http://loinc.org|2.82',
  })
  // every field Custom shows is one of these; the keys it doesn't show are hidden: a copy sends them, Custom drops them
  assert.deepEqual(Object.keys(fields), SHOWN_PARAMETERS)
  assert.deepEqual(hidden, {'default-valueset-version': '/orgs/O/collections/VS/v1/'})
  // and what a create sends is what was copied
  assert.deepEqual(getCreatePayload({mnemonic: 'x', fields, hidden}).parameters, {...stored, offset: 5, count: 50})
})

test('a copy of an auto-expansion is named for the day, not autoexpand-…', () => {
  const today = new Date('2026-12-11T10:00:00Z')
  const auto = {...BASE, mnemonic: 'autoexpand-HEAD', default: false, parameters: {}}
  assert.equal(getSuggestedID({preset: COPY, base: auto, expansions: [{mnemonic: 'autoexpand-HEAD'}], today}), 'expansion-2026-12-11')
  assert.equal(getSuggestedID({preset: COPY, base: BASE, expansions: [], today}), 'e')
})

test('count and offset take a whole number of 0 or more, or nothing', () => {
  for(const ok of ['', '0', '25', ' 7 ', undefined]) assert.equal(isValidWholeNumber(ok), true, String(ok))
  for(const bad of ['-1', '1.5', 'ten', '1e3']) assert.equal(isValidWholeNumber(bad), false, bad)
})

test('a boolean stored as the text true fills as checked', () => {
  const {fields} = getPresetParameters(COPY, {...BASE, parameters: {activeOnly: 'true', excludeNested: 'false', includeDefinition: true}})
  assert.deepEqual([fields.activeOnly, fields.excludeNested, fields.includeDefinition], [true, false, true])
})

test("a new collection version's Same as HEAD shows HEAD's default's parameters and sends parameters_from HEAD only", () => {
  const {fields, hidden} = getPresetParameters(HEAD, BASE)
  assert.deepEqual({fields, hidden}, getPresetParameters(COPY, BASE))
  assert.deepEqual(getCreatePayload({mnemonic: ' e ', fields, hidden, preset: HEAD, base: BASE}), {mnemonic: 'e', parameters_from: 'HEAD'})
  assert.equal(getSuggestedID({preset: HEAD, base: BASE, expansions: []}), 'e')
})

test("a new collection version copies HEAD's expansions, its default first, and starts from Same as HEAD when HEAD has one", () => {
  const listed = omit(BASE, 'default')
  const other = {...listed, url: '/orgs/O/collections/C/HEAD/expansions/f/', mnemonic: 'f'}
  assert.deepEqual(getHeadCopyOptions([other, listed], BASE.url), [{version: 'HEAD', expansion: BASE}, {version: 'HEAD', expansion: {...other, default: false}}])
  assert.equal(getHeadCopyOptions([other, listed], null).some(option => isHeadDefault(option.expansion)), false)
  assert.deepEqual(getHeadCopyOptions(null, BASE.url), [])
  assert.deepEqual(getNewVersionStart(BASE), {base: BASE, preset: HEAD})
  assert.deepEqual(getNewVersionStart(null), {base: null, preset: NONE})
})

test("with HEAD's default known, a failed read of HEAD's expansions never starts New Version on None, and a retry starts on Same as HEAD", () => {
  const listed = omit(BASE, 'default')
  for(const failed of [null, 'timeout of 0ms exceeded', {detail: 'Server error'}, {status: 503, data: [listed]}]) {
    assert.equal(getNewVersionScreen(getHeadExpansionsRead(failed), BASE.url), null)
  }
  assert.equal(getNewVersionScreen({state: 'loading', expansions: null}, BASE.url), null)
  const retried = getNewVersionScreen(getHeadExpansionsRead({status: 200, data: [listed]}), BASE.url)
  assert.deepEqual(retried.start, {base: BASE, preset: HEAD})
  assert.equal(retried.headDefault, retried.start.base)
  const {fields, hidden} = getPresetParameters(retried.start.preset, retried.start.base)
  assert.deepEqual(getCreatePayload({mnemonic: 'e', fields, hidden, preset: retried.start.preset, base: retried.start.base}), {mnemonic: 'e', parameters_from: 'HEAD'})
  // a list read that's empty is HEAD with no expansions, so None
  assert.deepEqual(getNewVersionScreen(getHeadExpansionsRead({status: 200, data: []}), BASE.url).start, {base: null, preset: NONE})
})

const HEAD_BASE = {...BASE, parameters: {
  activeOnly: true, filter: 'blood', date: '2026-1-2', 'exclude-system': 'http://snomed.info/sct',
  'system-version': `${CIEL_10},http://loinc.org|2.82`, 'force-system-version': 'http://loinc.org|2.82', 'default-valueset-version': '/orgs/O/collections/VS/v1/',
}}
const edit = (changes, base = HEAD_BASE) => ({...getPresetParameters(HEAD, base).fields, ...changes})
const send = fields => getCreatePayload({mnemonic: 'e', fields, hidden: getPresetParameters(HEAD, HEAD_BASE).hidden, preset: HEAD, base: HEAD_BASE})

test('Same as HEAD sends parameters_from HEAD and only what changed; a parameter put back drops out', () => {
  assert.deepEqual(send(edit({})), {mnemonic: 'e', parameters_from: 'HEAD'})
  assert.deepEqual(send(edit({includeDefinition: true, count: '25'})), {mnemonic: 'e', parameters_from: 'HEAD', parameters: {count: 25, includeDefinition: true}})
  assert.deepEqual(send(edit({includeDefinition: false, filter: 'blood'})), {mnemonic: 'e', parameters_from: 'HEAD'})
  // the stored pins the screen doesn't show are HEAD's for the API to give, never sent
  assert.equal('default-valueset-version' in (send(edit({count: '1'})).parameters), false)
})

test('Same as HEAD sends a boolean turned off, even at the value the API gives it', () => {
  assert.deepEqual(send(edit({activeOnly: false})).parameters, {activeOnly: false})
  const designations = {...BASE, parameters: {includeDesignations: false}}
  assert.deepEqual(getHeadChanges(edit({includeDesignations: true}, designations), designations), {includeDesignations: true})
})

test('Same as HEAD sends a cleared text or number, a replaced list, and a changed version of a repo, as changes', () => {
  assert.deepEqual(send(edit({filter: '', date: '', 'exclude-system': ''})).parameters, {filter: '', date: '', 'exclude-system': ''})
  const countBase = {...BASE, parameters: {count: 10}}
  assert.deepEqual(getHeadChanges(edit({count: ''}, countBase), countBase), {count: ''})
  const nextCIEL = edit({'system-version': '/orgs/CIEL/sources/CIEL/2026-11/,http://loinc.org|2.82'})
  assert.equal(removesHeadEntry(nextCIEL, HEAD_BASE), false)
  assert.deepEqual(send(nextCIEL).parameters, {'system-version': '/orgs/CIEL/sources/CIEL/2026-11/,http://loinc.org|2.82'})
  assert.equal(removesHeadEntry(edit({'system-version': `${CIEL_10},http://loinc.org|2.82,http://snomed.info/sct|20250101`}), HEAD_BASE), false)
})

test('Same as HEAD that takes an entry out of system-version or force-system-version is a copy: the merge cannot take one away', () => {
  assert.equal(removesHeadEntry(edit({'system-version': CIEL_10}), HEAD_BASE), true)
  assert.equal(removesHeadEntry(edit({'system-version': ''}), HEAD_BASE), true)
  assert.equal(removesHeadEntry(edit({'force-system-version': ''}), HEAD_BASE), true)
  assert.equal(removesHeadEntry(edit({'exclude-system': ''}), HEAD_BASE), false)
  assert.equal(removesHeadEntry(edit({filter: ''}), HEAD_BASE), false)
})

test('Same as HEAD checks only the parameters changed; the other presets check them all', () => {
  assert.deepEqual(getInvalidParameters({fields: edit({}), preset: HEAD, base: HEAD_BASE}), {})
  assert.deepEqual(getInvalidParameters({fields: edit({count: '-1'}), preset: HEAD, base: HEAD_BASE}), {count: 'number_invalid'})
  assert.deepEqual(getInvalidParameters({fields: edit({date: 'yesterday'}), preset: HEAD, base: HEAD_BASE}), {date: 'date_invalid'})
  assert.deepEqual(getInvalidParameters({fields: edit({}), preset: COPY, base: HEAD_BASE}), {date: 'date_invalid'})
})

test('the versions tab never sends parameters_from, whatever was changed', () => {
  for(const preset of [NONE, COPY, CUSTOM]) {
    const payload = getCreatePayload({mnemonic: 'e', fields: edit({activeOnly: false}), preset, base: HEAD_BASE})
    assert.equal('parameters_from' in payload, false, preset)
  }
})
