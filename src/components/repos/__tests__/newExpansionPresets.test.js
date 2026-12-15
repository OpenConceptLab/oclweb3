import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const {
  HEAD, LATEST, MATCH, SAME, getCreatePayload, getPinnedRepoVersions, getPresetParameters, getPresets, getResolvedPins, getSuggestedID,
  isHeadDefault, isPresetUnchanged, isReleaseCreate, isValidDate, isValidID, supportsParametersFrom,
} = loadModule('components/repos/newExpansionPresets')

const CIEL_10 = '/orgs/CIEL/sources/CIEL/2026-10/'
const LOINC = '/orgs/RI/sources/LOINC/2.82/'
const BASE = {
  url: '/orgs/O/collections/C/HEAD/expansions/e/', mnemonic: 'e', default: true, canonical_url: 'http://x/vs',
  parameters: {activeOnly: true, filter: 'blood', 'system-version': `${CIEL_10}`, includeDesignations: true},
  evaluated_source_versions: [{version_url: CIEL_10}, {version_url: LOINC}],
  evaluated_collection_versions: [{version_url: '/orgs/O/collections/VS/v1/'}],
}

test('the presets: the latest released versions names no repo version; match names what it resolved to; same copies it', () => {
  const latest = getPresetParameters(LATEST, BASE)
  assert.deepEqual(latest.fields, {'system-version': '', activeOnly: true, filter: 'blood', date: '', 'exclude-system': ''})
  // match names each source version its unversioned references resolved to, one per line; never a value set
  assert.equal(getPresetParameters(MATCH, BASE).fields['system-version'], `${CIEL_10}\n${LOINC}`)
  assert.deepEqual(getResolvedPins(BASE), [CIEL_10, LOINC])
  assert.equal(getPresetParameters(SAME, BASE).fields['system-version'], CIEL_10)
  // what the screen doesn't show goes as the base has it
  assert.deepEqual(latest.hidden, {includeDesignations: true})
  // without a base: the latest released versions, from nothing
  assert.deepEqual(getPresets(null), [LATEST])
  assert.deepEqual(getPresets(BASE), [LATEST, MATCH, SAME])
  assert.deepEqual(getPresetParameters(SAME, null), {fields: getPresetParameters(LATEST, null).fields, hidden: {}})
})

test('a create sends the ID, the set parameters (lists comma-separated) and the hidden ones', () => {
  const {fields, hidden} = getPresetParameters(MATCH, BASE)
  assert.deepEqual(getCreatePayload({mnemonic: ' e-2 ', canonicalURL: '', fields: {...fields, filter: ' '}, hidden}), {
    mnemonic: 'e-2',
    parameters: {includeDesignations: true, 'system-version': `${CIEL_10},${LOINC}`, activeOnly: true},
  })
  assert.deepEqual(getCreatePayload({mnemonic: 'x', canonicalURL: 'http://x/vs', fields: getPresetParameters(LATEST, null).fields}),
    {mnemonic: 'x', canonical_url: 'http://x/vs', parameters: {}})
})

test('the screen knows when the parameters were changed from the preset', () => {
  const {fields} = getPresetParameters(MATCH, BASE)
  assert.equal(isPresetUnchanged(MATCH, BASE, fields), true)
  assert.equal(isPresetUnchanged(MATCH, BASE, {...fields, 'system-version': CIEL_10}), false)
  assert.equal(isPresetUnchanged(MATCH, BASE, {...fields, activeOnly: false}), false)
})

test('the ID it suggests is free in the version, from the release, the base or the day', () => {
  const today = new Date('2026-12-11T10:00:00Z')
  const expansions = [{mnemonic: 'CIEL-2026-11'}, {mnemonic: 'e'}]
  assert.equal(getSuggestedID({preset: LATEST, base: BASE, releases: ['/orgs/CIEL/sources/CIEL/2026-11/'], expansions, today}), 'CIEL-2026-11-2')
  assert.equal(getSuggestedID({preset: LATEST, base: BASE, releases: [], expansions, today}), 'latest-2026-12-11')
  assert.equal(getSuggestedID({preset: SAME, base: BASE, expansions, today}), 'e-2')
})

test('repo versions named are shown by repo and version', () => {
  assert.deepEqual(getPinnedRepoVersions(`${CIEL_10}\nhttp://loinc.org|2.82`), [
    {url: CIEL_10, repo: 'CIEL', version: '2026-10'}, {url: null, repo: 'http://loinc.org', version: '2.82'},
  ])
})

test("a new expansion of HEAD from its default, with the latest released versions and news, is the one for newer releases", () => {
  const release = {news: {releases: ['/orgs/CIEL/sources/CIEL/2026-11/']}}
  const args = {isHead: true, base: BASE, headDefault: BASE, preset: LATEST, release}
  assert.equal(isReleaseCreate(args), true)
  assert.equal(isReleaseCreate({...args, preset: MATCH}), false)
  assert.equal(isReleaseCreate({...args, isHead: false}), false)
  assert.equal(isReleaseCreate({...args, release: {news: null}}), false)
  assert.equal(isReleaseCreate({...args, base: {url: 'other/'}}), false)
})

test('a repo version named in Latest makes it a plain create, and the date takes only what OCL can apply', () => {
  const release = {news: {releases: ['/orgs/CIEL/sources/CIEL/2026-11/']}}
  assert.equal(isReleaseCreate({isHead: true, base: BASE, headDefault: BASE, preset: LATEST, pinned: true, release}), false)
  assert.equal(isValidDate(''), true)
  assert.equal(isValidDate('2026, 2026-11, 2026-11-25, 2026-11-25T10:00:00Z'), true)
  assert.equal(isValidDate('yesterday'), false)
  assert.equal(isValidDate('2026-13'), false)
})

test('second review: stored keys as the API reads them, real days, and IDs the API takes', () => {
  const legacy = {...BASE, parameters: {'system - version': CIEL_10, unknownKey: 1, activeOnly: true}}
  // the key with spaces is system-version: Latest clears it rather than passing it on hidden; an unknown key isn't sent
  assert.deepEqual(getPresetParameters(LATEST, legacy).hidden, {})
  assert.equal(getPresetParameters(SAME, legacy).fields['system-version'], CIEL_10)
  assert.equal(isValidDate('2026-02-30'), false)
  assert.equal(isValidDate('2026-02-28T10:00:00Z'), true)
  assert.equal(isValidID('my expansion'), false)
  assert.equal(isValidID('CIEL-2026-11_v.2@x'), true)
})

test('same as HEAD: only from HEAD\'s default, only once the API takes parameters_from, and it sends only what changed', () => {
  const headBase = {...BASE, collection_version: 'HEAD'}
  const other = {...BASE, url: '/orgs/O/collections/C/v1/expansions/e/', collection_version: 'v1', default: true}
  assert.equal(isHeadDefault(headBase), true)
  assert.equal(isHeadDefault({...headBase, default: false}), false)
  assert.equal(isHeadDefault(other), false)
  // without the API's support the presets are as before; with it, same as HEAD takes match's place
  assert.deepEqual(getPresets(headBase), [LATEST, MATCH, SAME])
  assert.deepEqual(getPresets(headBase, {sameAsHead: true}), [LATEST, HEAD, SAME])
  assert.deepEqual(getPresets(other, {sameAsHead: true}), [LATEST, MATCH, SAME])
  assert.deepEqual(getPresets(null, {sameAsHead: true}), [LATEST])
  // it shows HEAD's default's parameters as stored; the API adds the pins, so nothing goes as hidden
  const {fields, hidden} = getPresetParameters(HEAD, headBase)
  assert.equal(fields['system-version'], CIEL_10)
  assert.deepEqual(hidden, {})
  // unchanged: parameters_from and no parameters of its own
  assert.deepEqual(getCreatePayload({mnemonic: 'x', fields, hidden, preset: HEAD, base: headBase}),
    {mnemonic: 'x', parameters_from: 'HEAD', parameters: {}})
  // changed: a parameter sent replaces HEAD's, a cleared one goes empty
  assert.deepEqual(getCreatePayload({mnemonic: 'x', canonicalURL: 'http://x/vs', fields: {...fields, filter: 'urine', activeOnly: false}, hidden, preset: HEAD, base: headBase}),
    {mnemonic: 'x', canonical_url: 'http://x/vs', parameters_from: 'HEAD', parameters: {filter: 'urine', activeOnly: false}})
  assert.equal(isPresetUnchanged(HEAD, headBase, fields), true)
  // any other preset never sends parameters_from
  assert.equal('parameters_from' in getCreatePayload({mnemonic: 'x', fields, hidden, preset: MATCH, base: headBase}), false)
})

test('nothing is sent as parameters_from until the deployment says the API takes it', () => {
  assert.equal(supportsParametersFrom({}), false)
  assert.equal(supportsParametersFrom(undefined), false)
  assert.equal(supportsParametersFrom({EXPANSION_PARAMETERS_FROM_HEAD: false}), false)
  assert.equal(supportsParametersFrom({EXPANSION_PARAMETERS_FROM_HEAD: true}), true)
})

test('copying an expansion keeps the pins the API added with parameters_from, and a filter is compared as one text', () => {
  const made = {...BASE, parameters: {'system-version': CIEL_10, 'default-valueset-version': '/orgs/O/collections/VS/v1/', 'wildcard-system-version': 'http://x|1', filter: 'A,B'}}
  const {hidden, fields} = getPresetParameters(SAME, made)
  assert.deepEqual(hidden, {'default-valueset-version': '/orgs/O/collections/VS/v1/', 'wildcard-system-version': 'http://x|1'})
  assert.equal(getCreatePayload({mnemonic: 'x', fields, hidden}).parameters['default-valueset-version'], '/orgs/O/collections/VS/v1/')
  const headBase = {...made, collection_version: 'HEAD'}
  const head = getPresetParameters(HEAD, headBase).fields
  assert.deepEqual(getCreatePayload({mnemonic: 'x', fields: {...head, filter: 'A, B'}, preset: HEAD, base: headBase}).parameters, {filter: 'A, B'})
})

test('the latest released versions leave out the pins an expansion made with parameters_from carries', () => {
  const made = {...BASE, parameters: {'default-valueset-version': '/orgs/O/collections/VS/v1/', 'force-system-version': 'x|1', versionsMatch: true}}
  assert.deepEqual(getPresetParameters(LATEST, made).hidden, {versionsMatch: true})
  assert.deepEqual(getPresetParameters(SAME, made).hidden, {'default-valueset-version': '/orgs/O/collections/VS/v1/', 'force-system-version': 'x|1', versionsMatch: true})
})

test('Same repo versions names a source evaluated at HEAD with /HEAD/, never by its bare URL', () => {
  const base = {...BASE, evaluated_source_versions: [
    {version: 'HEAD', version_url: '/orgs/RI/sources/LOINC/'}, {version: 'HEAD', version_url: '/orgs/CIEL/sources/CIEL/HEAD/'}, {version: '2.82', version_url: LOINC},
  ]}
  assert.deepEqual(getResolvedPins(base), ['/orgs/RI/sources/LOINC/HEAD/', '/orgs/CIEL/sources/CIEL/HEAD/', LOINC])
})
