import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const {
  COPY, COPY_FILLS_RESOLVED_VERSIONS, NONE, SHOWN_PARAMETERS, getCopiedSystemVersions, getCreatePayload, getPinnedRepoVersions, getPresetParameters, getSuggestedID, isHeadDefault,
  isReleaseCreate, isValidDate, isValidID,
} = loadModule('components/repos/newExpansionPresets')

const CIEL_10 = '/orgs/CIEL/sources/CIEL/2026-10/'
const BASE = {
  url: '/orgs/O/collections/C/HEAD/expansions/e/', mnemonic: 'e', default: true, collection_version: 'HEAD', canonical_url: 'http://x/vs',
  parameters: {activeOnly: true, filter: 'blood', 'system-version': CIEL_10, includeDesignations: true},
}

test('the parameters shown are FHIR $expand parameters, in its order, under their FHIR names', () => {
  assert.deepEqual(SHOWN_PARAMETERS, ['filter', 'date', 'activeOnly', 'exclude-system', 'system-version'])
})

test('none starts from no parameters; a copy fills them with the expansion\'s, nothing more', () => {
  assert.deepEqual(getPresetParameters(NONE, BASE), {fields: {filter: '', date: '', activeOnly: false, 'exclude-system': '', 'system-version': ''}, hidden: {}})
  assert.deepEqual(getPresetParameters(COPY, null).hidden, {})
  const copy = getPresetParameters(COPY, BASE)
  assert.deepEqual(copy.fields, {filter: 'blood', date: '', activeOnly: true, 'exclude-system': '', 'system-version': CIEL_10})
  // the stored parameters the screen doesn't show go as they are
  assert.deepEqual(copy.hidden, {includeDesignations: true})
})

test('a create sends the ID, the set parameters (lists comma-separated) and the hidden ones, never parameters_from', () => {
  const {fields, hidden} = getPresetParameters(COPY, BASE)
  const payload = getCreatePayload({mnemonic: ' e-2 ', canonicalURL: '', fields: {...fields, filter: ' '}, hidden})
  assert.deepEqual(payload, {mnemonic: 'e-2', parameters: {includeDesignations: true, 'system-version': CIEL_10, activeOnly: true}})
  assert.equal('parameters_from' in payload, false)
  assert.deepEqual(getCreatePayload({mnemonic: 'x', canonicalURL: 'http://x/vs', fields: getPresetParameters(NONE, null).fields}),
    {mnemonic: 'x', canonical_url: 'http://x/vs', parameters: {}})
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
  // the copy that fills the resolved versions names them too, so it isn't named for a release either
  assert.equal(getSuggestedID({preset: COPY, base: {...BASE, parameters: {}, evaluated_source_versions: [{version: '2026-10', version_url: CIEL_10}]}, releases: ['/orgs/CIEL/sources/CIEL/2026-11/'], expansions: [], today}), 'e')
  assert.equal(getSuggestedID({preset: COPY, base: {...BASE, parameters: {}, evaluated_source_versions: [{version: '2026-10', version_url: CIEL_10}]}, releases: ['/orgs/CIEL/sources/CIEL/2026-11/'], expansions: [], today, resolved: false}), 'CIEL-2026-11')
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

test("a copy also names, per repo, the repo versions the expansion resolved to: FHIR's canonical|version when it has one", () => {
  assert.equal(COPY_FILLS_RESOLVED_VERSIONS, true)
  const LOINC = '/orgs/RI/sources/LOINC/2.82/'
  const made = {...BASE, parameters: {excludeNested: false}, evaluated_source_versions: [
    {url: '/orgs/RI/sources/LOINC/', canonical_url: 'http://loinc.org', version: '2.82', version_url: LOINC},
    {url: '/orgs/CIEL/sources/CIEL/', version: 'HEAD', version_url: '/orgs/CIEL/sources/CIEL/'},
    {url: '/orgs/X/sources/X/', version: 'v3', version_url: '/orgs/X/sources/X/v3/'},
  ], evaluated_collection_versions: [{version: 'v1', version_url: '/orgs/O/collections/VS/v1/'}],
  // a repo version only a versioned reference names isn't evaluated, so it gets no entry
  explicit_source_versions: [{url: '/orgs/E/sources/E/', version: 'v9', version_url: '/orgs/E/sources/E/v9/'}]}
  // sources only: a canonical URL gives canonical|version; else the repo version's URL, a source at HEAD with /HEAD/
  assert.deepEqual(getCopiedSystemVersions(made, ''), ['http://loinc.org|2.82', '/orgs/CIEL/sources/CIEL/HEAD/', '/orgs/X/sources/X/v3/'])
  assert.equal(getPresetParameters(COPY, made).fields['system-version'], 'http://loinc.org|2.82\n/orgs/CIEL/sources/CIEL/HEAD/\n/orgs/X/sources/X/v3/')
  assert.deepEqual(getPresetParameters(COPY, made).hidden, {excludeNested: false})
  // an entry the expansion names for a repo is kept, by URL or canonical URL, and only the other repos are filled
  assert.deepEqual(getCopiedSystemVersions(made, `${CIEL_10}, http://loinc.org|2.81`), [CIEL_10, 'http://loinc.org|2.81', '/orgs/X/sources/X/v3/'])
  assert.equal(getPresetParameters(NONE, made).fields['system-version'], '')
  // opened to move to newer releases (the latest path), it fills nothing
  assert.equal(getPresetParameters(COPY, made, {resolved: false}).fields['system-version'], '')
  assert.equal(getPresetParameters(COPY, {...made, parameters: {'system-version': CIEL_10}}, {resolved: false}).fields['system-version'], CIEL_10)
})
