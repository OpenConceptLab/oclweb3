import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const i18next = (await import('i18next')).default
const {
  RELEASE_EXPANSION_EXTRAS, getOffer, getTargets, findReleaseExpansion, getReleaseExpansionExtras, getUniqueMnemonic,
  getMovedReleases, getOutcome, getChanges, getSetDefaultRefusal, getNewsItems, getShownRepoVersions, getReleaseName,
  getBuildFingerprint, getSetDefaultPath, isHeadChanged, isMadeFrom, isOneBeingBuilt, getPhase,
} = loadModule('components/repos/releaseExpansion')

const HEAD = '/orgs/O/collections/C/HEAD/'
const CIEL = '/orgs/CIEL/sources/CIEL/'
const CIEL_10 = `${CIEL}2026-10/`
const CIEL_11 = `${CIEL}2026-11/`
const LOINC_81 = '/orgs/RI/sources/LOINC/2.81/'
const LOINC_82 = '/orgs/RI/sources/LOINC/2.82/'
const DEFAULT = {
  url: `${HEAD}expansions/autoexpand-HEAD/`, mnemonic: 'autoexpand-HEAD', default: true, parameters: {activeOnly: true},
  evaluated_source_versions: [{url: CIEL, version_url: CIEL_10, version: '2026-10', released: true}],
}
const UPDATES = {[CIEL_10]: CIEL_11}
const HEAD_NOW = {updated_on: '2026-12-01T00:00:00Z', summary: {active_references: 6}}
const made = (overrides = {}, extras = {}) => ({
  url: `${HEAD}expansions/CIEL-2026-11/`, mnemonic: 'CIEL-2026-11', created_on: '2026-12-02T00:00:00Z',
  summary: {active_concepts: 10, retired_concepts: 0, active_mappings: 4, retired_mappings: 0},
  evaluated_source_versions: [{url: CIEL, version_url: CIEL_11, version: '2026-11', released: true}],
  extras: {[RELEASE_EXPANSION_EXTRAS]: {of: DEFAULT.url, releases: [CIEL_11], head_updated_on: HEAD_NOW.updated_on, head_references: 6, ...extras}},
  ...overrides,
})

test('a newer release is offered for the releases a rebuild would move to, never HEAD', () => {
  assert.deepEqual(getTargets(DEFAULT, UPDATES), [CIEL_11])
  assert.deepEqual(getOffer(DEFAULT, UPDATES), {releases: [CIEL_11]})
  // resolved-repo-updates can point at HEAD when a source has no release: nothing to offer
  assert.equal(getOffer(DEFAULT, {[CIEL_10]: CIEL}), null)
  assert.equal(getOffer(DEFAULT, {}), null)
  // a mark whose action asks for a new expansion offers one, its releases to be found out
  assert.deepEqual(getOffer(DEFAULT, {}, {markAsks: true}), {releases: []})
  // as does a deleted version the default was locked to
  const deleted = {...DEFAULT, health_is_current: true, health: {reasons: [{code: 'locked_version_deleted', count: 1, versions: [CIEL_10]}]}}
  assert.deepEqual(getOffer(deleted, {}), {releases: []})
})

test('the new expansion carries what it was made for in its extras, under one key', () => {
  assert.deepEqual(getReleaseExpansionExtras(DEFAULT, [CIEL_11], HEAD_NOW), {
    release_expansion: {of: DEFAULT.url, releases: [CIEL_11], head_updated_on: HEAD_NOW.updated_on, head_references: 6},
  })
})

test('the newest expansion made for the default is found, and is out of date once HEAD or the releases change', () => {
  const older = made({url: 'older/', created_on: '2026-12-01T00:00:00Z'})
  const expansion = made()
  const other = {url: 'other/', created_on: '2026-12-03T00:00:00Z', extras: {}}
  const find = (head = HEAD_NOW, releases = [CIEL_11], releasesRead = true) =>
    findReleaseExpansion(DEFAULT, [DEFAULT, older, expansion, other], {releases, releasesRead, head})
  assert.deepEqual(find(), {expansion, stale: false})
  // a reference added moves HEAD's updated_on; one removed changes its count
  assert.equal(find({...HEAD_NOW, updated_on: '2026-12-05T00:00:00Z'}).stale, true)
  assert.equal(find({...HEAD_NOW, summary: {active_references: 5}}).stale, true)
  // a newer release came out, or the one it used was withdrawn
  assert.equal(find(HEAD_NOW, [`${CIEL}2026-12/`]).stale, true)
  assert.equal(find(HEAD_NOW, []).stale, true)
  // until the default's releases are read, only HEAD decides
  assert.equal(find(HEAD_NOW, [], false).stale, false)
  // made for another default, or set as default since: not this default's
  assert.deepEqual(findReleaseExpansion(DEFAULT, [made({default: true})]), {expansion: null, stale: false})
  assert.deepEqual(findReleaseExpansion({url: 'another/'}, [expansion]), {expansion: null, stale: false})
  assert.equal(isHeadChanged(made({}, {head_updated_on: null, head_references: null}), HEAD_NOW), false)
})

test('its ID is the release, made unique among HEAD\'s expansions', () => {
  assert.equal(getReleaseName(CIEL_11), 'CIEL 2026-11')
  assert.equal(getUniqueMnemonic('CIEL 2026-11', []), 'CIEL-2026-11')
  assert.equal(getUniqueMnemonic('CIEL 2026-11', [{mnemonic: 'CIEL-2026-11'}, {mnemonic: 'CIEL-2026-11-2'}]), 'CIEL-2026-11-3')
  assert.deepEqual(getMovedReleases(DEFAULT, made()), [CIEL_11])
})

test('the releases it moved to are releases only: never HEAD or an unreleased repo version', () => {
  const expansion = made({evaluated_source_versions: [
    ...made().evaluated_source_versions,
    {url: '/orgs/O/sources/B/', version_url: '/orgs/O/sources/B/', version: 'HEAD', released: false},
    {url: '/orgs/O/sources/D/', version_url: '/orgs/O/sources/D/HEAD/', version: 'HEAD'},
    {url: '/orgs/O/sources/E/', version_url: '/orgs/O/sources/E/v2/', version: 'v2', released: false},
  ]})
  assert.deepEqual(getMovedReleases(DEFAULT, expansion), [CIEL_11])
})

test('Set as default goes through the checks for every expansion made for newer releases, from whichever default', () => {
  const current = made()
  const older = made({url: 'older/', created_on: '2026-12-01T00:00:00Z'})
  assert.equal(isMadeFrom(DEFAULT, current), true)
  assert.equal(isMadeFrom(DEFAULT, {url: 'other/', extras: {}}), false)
  assert.equal(isMadeFrom(null, current), false)
  // the one compared now; any other made from it, out of date or found out of date (no current one), or older
  assert.equal(getSetDefaultPath(DEFAULT, current, current), 'checked')
  assert.equal(getSetDefaultPath(DEFAULT, current, null), 'refused')
  assert.equal(getSetDefaultPath(DEFAULT, older, current), 'refused')
  // made from a default HEAD no longer has, once another is set as default, or when HEAD has none
  const newDefault = {url: `${HEAD}expansions/CIEL-2026-12/`, default: true}
  assert.equal(getSetDefaultPath(newDefault, current, null), 'refused')
  assert.equal(getSetDefaultPath({url: 'another/'}, current, null), 'refused')
  assert.equal(getSetDefaultPath(null, current, null), 'refused')
  // one made for newer releases that is now the default has no Set as default to go through
  assert.equal(getSetDefaultPath(current, current, null), 'plain')
  // not made for newer releases, an old default included: the plain Set as default
  assert.equal(getSetDefaultPath(DEFAULT, {url: 'other/'}, current), 'plain')
  assert.equal(getSetDefaultPath(newDefault, {...DEFAULT, default: false}, null), 'plain')
})

test('one at a time: one made for newer releases still being built holds off another, from whichever default', () => {
  const building = made({url: 'older/', is_processing: true, extras: {release_expansion: {of: DEFAULT.url, releases: [CIEL_10]}}})
  assert.equal(isOneBeingBuilt(DEFAULT, [DEFAULT, building]), true)
  assert.equal(isOneBeingBuilt(DEFAULT, [DEFAULT, made()]), false)
  // another expansion being built doesn't
  assert.equal(isOneBeingBuilt(DEFAULT, [{...DEFAULT, is_processing: true}, {url: 'other/', is_processing: true}]), false)
  // one made from a default HEAD had before does: a finished expansion set as default since doesn't start another
  const newDefault = {url: `${HEAD}expansions/other/`, default: true}
  assert.equal(isOneBeingBuilt(newDefault, [{...DEFAULT, default: false}, newDefault, building]), true)
  // the default itself, made for newer releases and being built, isn't another (its processing holds HEAD off)
  const promoted = made({default: true, is_processing: true})
  assert.equal(isOneBeingBuilt(promoted, [promoted]), false)
  assert.equal(isOneBeingBuilt({...promoted, default: false}, [promoted]), false)
  // what the page knows of its processing counts too
  assert.equal(isOneBeingBuilt(DEFAULT, [made()], item => item.url === made().url), true)
})

test("where the new expansion is, and a default whose last build failed holding off its comparison", () => {
  const expansion = made()
  const counts = {concepts: {new: 1}, mappings: {}}
  assert.equal(getPhase({expansion: null}), 'offered')
  assert.equal(getPhase({creating: true, expansion: null}), 'creating')
  assert.equal(getPhase({expansion}), 'running')
  assert.equal(getPhase({expansion, counts}), 'answered')
  assert.equal(getPhase({expansion, buildFailed: true, counts}), 'failed')
  assert.equal(getPhase({expansion, compareFailed: true}), 'failed')
  // a default whose last build failed may be missing members: nothing is compared with it, an answer from before
  // included, so Set as default waits too
  assert.equal(getPhase({expansion, defaultBuildFailed: true}), 'running')
  assert.equal(getPhase({expansion, counts, defaultBuildFailed: true}), 'running')
  // the new expansion's own failure is still told
  assert.equal(getPhase({expansion, buildFailed: true, defaultBuildFailed: true}), 'failed')
})

test('a build is its repo versions and member counts', () => {
  const expansion = made()
  assert.equal(getBuildFingerprint(expansion), getBuildFingerprint({...made(), summary: {...expansion.summary}}))
  // a code added at a HEAD it uses, then rebuilt: another build
  assert.notEqual(getBuildFingerprint({...expansion, summary: {...expansion.summary, active_concepts: 11}}), getBuildFingerprint(expansion))
  assert.notEqual(getBuildFingerprint({...expansion, evaluated_source_versions: []}), getBuildFingerprint(expansion))
  // the order its summary is given in doesn't matter
  const reversed = Object.fromEntries(Object.entries(expansion.summary).reverse())
  assert.equal(getBuildFingerprint({...expansion, summary: reversed}), getBuildFingerprint(expansion))
})

test('the four answers, the first that applies', () => {
  const counts = (concepts = {}, mappings = {}) => ({concepts, mappings})
  assert.equal(getOutcome(counts({new: 1})), 'different')
  assert.equal(getOutcome(counts({removed: {total: 2}}, {changed_minor: 5})), 'different')
  assert.equal(getOutcome(counts({changed_retired: 1})), 'meaningful')
  assert.equal(getOutcome(counts({changed_major: 1})), 'meaningful')
  // a code that became active again is a change, never "no changes"
  assert.equal(getOutcome(counts({changed_unretired: 2})), 'meaningful')
  assert.deepEqual(getChanges({concepts: {changed_unretired: 2}}), [{resource: 'concepts', added: 0, removed: 0, retired: 0, changed: 2}])
  for(const key of ['new', 'removed', 'changed_retired', 'changed_unretired', 'changed_major'])
    assert.equal(getOutcome(counts({}, {[key]: 1})), 'meaningful', key)
  assert.equal(getOutcome(counts({changed_minor: 3})), 'minor')
  assert.equal(getOutcome(counts({}, {changed_minor: {total: 1}})), 'minor')
  assert.equal(getOutcome(counts({changed_minor: 0}, {})), 'none')
  assert.equal(getOutcome(counts()), 'none')
})

test('the comparison line counts concepts, and mappings when no concept changed or they decide the answer', () => {
  assert.deepEqual(getChanges({concepts: {new: 1, changed_retired: 1, changed_major: 1}, mappings: {changed_minor: 2}}), [
    {resource: 'concepts', added: 1, removed: 0, retired: 1, changed: 1},
  ])
  assert.deepEqual(getChanges({concepts: {}, mappings: {removed: 1}}), [{resource: 'mappings', added: 0, removed: 1, retired: 0, changed: 0}])
  // a removed mapping makes a minor concept change meaningful
  assert.deepEqual(getChanges({concepts: {changed_minor: 1}, mappings: {removed: 1}}).map(item => item.resource), ['concepts', 'mappings'])
  assert.deepEqual(getChanges({concepts: {}, mappings: {}}), [])
})

test('the news is inside the evaluated repo version of each released source, and always shown', () => {
  const item = (url, flags) => ({key: url, version: {version_url: url}, ...flags})
  const explicitCIEL = item(`${CIEL}2025-01/`, {explicit: true})
  const evaluatedCIEL = item(CIEL_10, {evaluated: true})
  const secondSource = item(LOINC_81, {evaluated: true})
  const others = [1, 2, 3].map(n => item(`/orgs/O/sources/S${n}/v1/`, {evaluated: true}))
  const items = [explicitCIEL, ...others, evaluatedCIEL, secondSource]
  const news = getNewsItems(items, [CIEL_11, LOINC_82])
  assert.deepEqual([...news.entries()], [[evaluatedCIEL, CIEL_11], [secondSource, LOINC_82]])
  // only an explicit one of that source: it carries it
  assert.deepEqual([...getNewsItems([explicitCIEL], [CIEL_11]).keys()], [explicitCIEL])
  assert.equal(getNewsItems(items, ['/orgs/O/sources/Other/v2/']).size, 0)
  // three show, those with news among them; the rest are counted
  const { shown, rest } = getShownRepoVersions(items, news, 3)
  assert.deepEqual(shown, [explicitCIEL, evaluatedCIEL, secondSource])
  assert.deepEqual(rest, others)
  assert.deepEqual(getShownRepoVersions(items, new Map(), 3).shown, [explicitCIEL, ...others.slice(0, 2)])
})

test('Set as default refuses when a read fails or anything changed since the comparison', () => {
  const expansion = made()
  const ok = data => ({status: 200, data})
  const answeredWith = {url: expansion.url, build: getBuildFingerprint(expansion), defaultBuild: getBuildFingerprint(DEFAULT)}
  const head = ok({...HEAD_NOW, expansion_url: DEFAULT.url})
  const reads = (overrides = {}) => ({
    defaultExpansion: DEFAULT, expansion, answeredWith,
    fresh: ok(expansion), freshDefault: ok(DEFAULT), head, repoUpdates: ok(UPDATES),
    latest: [{url: CIEL_11, response: ok({version_url: CIEL_11, retired: false})}],
    ...overrides,
  })
  assert.equal(getSetDefaultRefusal(reads()), null)
  // a read that failed
  assert.equal(getSetDefaultRefusal(reads({head: {response: {status: 500}}})), 'unconfirmed')
  assert.equal(getSetDefaultRefusal(reads({freshDefault: {response: {status: 500}}})), 'unconfirmed')
  assert.equal(getSetDefaultRefusal(reads({latest: [{url: CIEL_11, response: {status: 404}}]})), 'unconfirmed')
  // the new expansion rebuilt, being built, failed, or never compared
  assert.equal(getSetDefaultRefusal(reads({fresh: ok({...expansion, is_processing: true})})), 'changed')
  assert.equal(getSetDefaultRefusal(reads({fresh: ok({...expansion, build_failed_at: '2026-12-03'})})), 'changed')
  assert.equal(getSetDefaultRefusal(reads({fresh: ok({...expansion, evaluated_source_versions: []})})), 'changed')
  assert.equal(getSetDefaultRefusal(reads({answeredWith: null})), 'changed')
  // rebuilt since it was compared, with the same repo versions but a member more
  assert.equal(getSetDefaultRefusal(reads({fresh: ok({...expansion, summary: {...expansion.summary, active_concepts: 11}})})), 'changed')
  // HEAD changed
  assert.equal(getSetDefaultRefusal(reads({head: ok({...head.data, summary: {active_references: 7}})})), 'changed')
  // HEAD's default is no longer the one it was made from, or HEAD has none
  assert.equal(getSetDefaultRefusal(reads({head: ok({...head.data, expansion_url: `${HEAD}expansions/other/`})})), 'changed')
  assert.equal(getSetDefaultRefusal(reads({head: ok({...head.data, expansion_url: null})})), 'changed')
  // the releases to move to aren't the ones it was made for
  assert.equal(getSetDefaultRefusal(reads({repoUpdates: ok({[CIEL_10]: `${CIEL}2026-12/`})})), 'changed')
  // a newer release came out, or the one it uses was retired; a retired newer one isn't news
  assert.equal(getSetDefaultRefusal(reads({latest: [{url: CIEL_11, response: ok({version_url: `${CIEL}2026-12/`})}]})), 'changed')
  assert.equal(getSetDefaultRefusal(reads({latest: [{url: CIEL_11, response: ok({version_url: CIEL_11, retired: true})}]})), 'changed')
  assert.equal(getSetDefaultRefusal(reads({latest: [{url: CIEL_11, response: ok({version_url: `${CIEL}2026-12/`, retired: true})}]})), null)
  // the default expansion is being built, its last build failed, or it was rebuilt since the comparison
  assert.equal(getSetDefaultRefusal(reads({freshDefault: ok({...DEFAULT, is_processing: true})})), 'default')
  assert.equal(getSetDefaultRefusal(reads({freshDefault: ok({...DEFAULT, build_failed_at: '2026-12-03'})})), 'default')
  assert.equal(getSetDefaultRefusal(reads({freshDefault: ok({...DEFAULT, summary: {active_concepts: 9}})})), 'default')
  // something about the new expansion itself goes first: it isn't offered any more
  assert.equal(getSetDefaultRefusal(reads({freshDefault: ok({...DEFAULT, is_processing: true}), answeredWith: null})), 'changed')
})

test('every string about a new expansion for newer releases is in each language', async () => {
  const en = JSON.parse(readFileSync(new URL('../../../i18n/locales/en/translations.json', import.meta.url)).toString())
  const names = key => Object.keys(en.repo[key]).map(name => `repo.${key}.${name.replace(/_(one|other)$/, '')}`)
  const keys = [...new Set([...names('release_expansion'), ...names('repo_version_kind'), ...names('rebuild_dialog'), ...names('expansion_details')])]
  for(const locale of ['en', 'es', 'pt-BR', 'zh']) {
    const translation = JSON.parse(readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url)).toString())
    const i18n = i18next.createInstance()
    await i18n.init({lng: locale, resources: {[locale]: {translation}}})
    for(const key of keys)
      for(const count of [1, 2, 1000000]) {
        const text = i18n.t(key, {count, release: 'r', version: 'v', repo: 'p', mnemonic: 'm', changes: 'c'})
        assert.notEqual(text, key, `${locale}: ${key} (${count})`)
        assert.ok(!text.includes('{{'), `${locale}: ${key} left a placeholder`)
        // the glossary's words only
        assert.ok(!/\b(row|pin|hold|stale|check it|use it)\b/i.test(locale === 'en' ? text : ''), `${locale}: ${key}`)
      }
  }
})
