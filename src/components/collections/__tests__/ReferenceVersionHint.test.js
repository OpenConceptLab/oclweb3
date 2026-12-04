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
const VALUE_SET = {url: '/orgs/OCL/collections/VS/'}
const locked = {
  default: true,
  collection_version: 'HEAD',
  evaluated_source_versions: [{...LOINC, version: '2.80', version_url: `${LOINC.url}2.80/`}],
  evaluated_collection_versions: [{...VALUE_SET, version: 'v1', version_url: `${VALUE_SET.url}v1/`}],
}
const LOCK = 'Locked: references added without a version resolve to this version until a rebuild'

const show = (props, toggles = {EXPANSION_LOCKED_REPO_VERSION_TOGGLE: true}) => {
  const html = renderToStaticMarkup(createElement(OperationsProvider, {value: {toggles}},
    createElement(ReferenceVersionHint, {repo: LOINC, releases: ['2.82', '2.81', '2.80'], expansion: locked, ...props})))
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
  assert.deepEqual(show({expansion: undefined}), ['Resolves to 2.82.', false])
  assert.deepEqual(show({repo: {url: '/orgs/CIEL/sources/CIEL/'}}), ['Resolves to 2.82.', false])
  assert.deepEqual(show({}, {EXPANSION_LOCKED_REPO_VERSION_TOGGLE: false}), ['Resolves to 2.82.', false])
})

test("without a lock or a release it's HEAD, but not before the releases are known or when they can't be read", () => {
  assert.deepEqual(show({expansion: undefined, releases: []}), ['Resolves to HEAD.', false])
  assert.deepEqual(show({expansion: undefined, releases: [], loading: true}), ['Resolves to ….', false])
  assert.deepEqual(show({expansion: undefined, releases: null}), ['Resolves to latest released.', false])
})
