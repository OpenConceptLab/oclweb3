import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

const i18n = loadModule('i18n/config').default
const { OperationsProvider } = loadModule('components/app/LayoutContext')
const ReferenceVersionHint = loadComponent('components/collections/ReferenceVersionHint')
await i18n.changeLanguage('en')

const LOINC = {url: '/orgs/OCL/sources/LOINC/'}
const CONCEPTS = `${LOINC.url}concepts/`
const VALUE_SET = {url: '/orgs/OCL/collections/VS/'}
const locked = {
  default: true,
  collection_version: 'HEAD',
  evaluated_source_versions: [{...LOINC, version: '2.80', version_url: `${LOINC.url}2.80/`}],
  evaluated_collection_versions: [{...VALUE_SET, version: 'v1', version_url: `${VALUE_SET.url}v1/`}],
}
const LOCK = 'References added without a version resolve to this version until a rebuild'

const show = (props, toggles = {EXPANSION_LOCKED_REPO_VERSION_TOGGLE: true}) => {
  const html = renderToStaticMarkup(createElement(OperationsProvider, {value: {toggles}},
    createElement(ReferenceVersionHint, {repo: LOINC, releases: ['2.82', '2.81', '2.80'], releasesFor: LOINC.url, expansion: locked, expressions: [], ...props})))
  return [html.replace(/<style[^>]*>.*?<\/style>/g, '').replace(/<[^>]*>/g, ''), html.includes(`aria-label="${LOCK}"`)]
}

test('a reference without a version resolves to the version the collection is locked to, not the latest release', () => {
  assert.deepEqual(show(), ['Resolves to 2.80.', true])
  assert.deepEqual(show({repo: VALUE_SET, releases: ['v2', 'v1']}), ['Resolves to v1.', true])
})

test('a reference pinned to a version resolves to that version', () => {
  assert.deepEqual(show({pinned: '2.81'}), ['Resolves to 2.81.', false])
})

test("without a lock it's the latest release, as before", () => {
  assert.deepEqual(show({expansion: {}}), ['Resolves to 2.82.', false])
  assert.deepEqual(show({repo: {url: '/orgs/CIEL/sources/CIEL/'}, releasesFor: '/orgs/CIEL/sources/CIEL/'}), ['Resolves to 2.82.', false])
  assert.deepEqual(show({}, {EXPANSION_LOCKED_REPO_VERSION_TOGGLE: false}), ['Resolves to 2.82.', false])
})

test("without a lock or a release it's HEAD", () => {
  assert.deepEqual(show({expansion: {}, releases: []}), ['Resolves to HEAD.', false])
  assert.deepEqual(show({expansion: {}, releases: null}), ['Resolves to latest released.', false]) // they couldn't be read
})

test("right after a pick, before its versions have started loading, it doesn't say HEAD", () => {
  assert.deepEqual(show({expansion: {}, releases: [], releasesFor: null, loading: false}), ['Resolves to ….', false])
  assert.deepEqual(show({expansion: {}, releases: [], releasesFor: LOINC.url}), ['Resolves to HEAD.', false])
})

test("with the pin on, a lock isn't the answer until the pick's versions are known; with it off it is", () => {
  assert.deepEqual(show({pinning: true, loading: true}), ['Resolves to ….', false])
  assert.deepEqual(show({pinning: true, releasesFor: null}), ['Resolves to ….', false])
  assert.deepEqual(show({pinning: true}), ['Resolves to 2.80.', true])
  assert.deepEqual(show({pinning: true, pinned: '2.81', loading: true}), ['Resolves to 2.81.', false])
  assert.deepEqual(show({pinning: false, loading: true}), ['Resolves to 2.80.', true])
})

test("it doesn't guess before the lock and the releases are known, or when the lock can't be read or is changing", () => {
  assert.deepEqual(show({expansion: undefined}), ['Resolves to ….', false])
  assert.deepEqual(show({expansion: {}, releases: [], loading: true}), ['Resolves to ….', false])
  assert.deepEqual(show({expansion: null}), ['', false])
  assert.deepEqual(show({expansion: {...locked, is_processing: true}}), ['', false])
  assert.deepEqual(show({expansion: null, pinned: '2.81'}), ['Resolves to 2.81.', false])
})

test('it only speaks for concepts and mappings of the repo picked', () => {
  const says = (...expressions) => show({expressions})[0]
  for(const own of [CONCEPTS, `${CONCEPTS}718-7/`, `${CONCEPTS}4548-4`, `${CONCEPTS}?q=a/b&conceptClass=Lab`, `${LOINC.url}mappings/1/`])
    assert.equal(says(`${CONCEPTS}718-7/`, own), 'Resolves to 2.80.', own)
  // another repo, a version of this one, or a concept's own version, which the API looks for in other releases too
  for(const other of ['/orgs/CIEL/sources/CIEL/concepts/1/', `${LOINC.url}2.82/concepts/718-7/`, `${CONCEPTS}718-7/12/`])
    assert.equal(says(`${CONCEPTS}4548-4/`, other), '', other)
  // a pinned reference names its version, whatever concept version it names
  assert.equal(show({pinned: '2.81', expressions: [`${LOINC.url}2.81/concepts/718-7/12/`]})[0], 'Resolves to 2.81.')
  assert.equal(show({pinned: '2.81', expressions: [`${CONCEPTS}718-7/`]})[0], '')
})
