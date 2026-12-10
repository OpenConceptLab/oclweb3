/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement as h, Fragment } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = globalThis.window || {location: {origin: 'http://localhost', pathname: '/orgs/O/collections/C/versions'}}
const require = createRequire(import.meta.url)
// the build the components get, so they read this theme; a dialog renders in place, so its content is in the markup
const { ThemeProvider, createTheme } = require('@mui/material/styles')
const { MemoryRouter } = require('react-router-dom')
const i18n = loadModule('i18n/config').default
await i18n.changeLanguage('en')
const theme = createTheme({components: {MuiModal: {defaultProps: {disablePortal: true}}}})
const render = element => renderToStaticMarkup(h(ThemeProvider, {theme}, element)).replace(/<style[^>]*>.*?<\/style>/g, '')

const { MarkChip, ComparisonChip, RepoVersionTags, getComparisonWaitLine, getNewExpansionLabel } = loadModule('components/repos/ExpansionChips')
const { InfoTipWords } = loadModule('components/common/InfoTip')
const ExpansionsUnderVersions = loadComponent('components/repos/ExpansionsUnderVersions')
const RebuildExpansionDialog = loadComponent('components/repos/RebuildExpansionDialog')
const CollectionVersionsTab = loadComponent('components/repos/CollectionVersionsTab')
const { OperationsContext } = loadModule('components/app/LayoutContext')

const CIEL = '/orgs/CIEL/sources/CIEL/'
const CIEL_11 = `${CIEL}2026-11/`
const DEFAULT = {
  url: '/orgs/O/collections/C/HEAD/expansions/e/', mnemonic: 'e', default: true, health_is_current: true,
  health: {state: 'unhealthy', reasons: [{code: 'inconsistent_resolution', count: 1, repositories: [CIEL]}], members: {}},
  explicit_source_versions: [{url: '/orgs/O/sources/S/', short_code: 'S', version: 'v1', version_url: '/orgs/O/sources/S/v1/', type: 'Source Version'}],
  evaluated_source_versions: [{url: CIEL, short_code: 'CIEL', version: '2026-10', version_url: `${CIEL}2026-10/`, type: 'Source Version'}],
}
const release = phase => ({
  phase, news: {releases: [CIEL_11]}, expansion: {url: 'n/', mnemonic: 'CIEL-2026-11'}, outcome: 'different',
  changes: [{resource: 'concepts', added: 1, removed: 0, retired: 1, changed: 1}], releases: [CIEL_11],
  writeState: {lock: null, disabled: false, reason: null}, canCreate: true, create() {}, setDefault() {},
})

test('the action has one name wherever it appears', () => {
  const t = i18n.t.bind(i18n)
  assert.equal(getNewExpansionLabel(t, [CIEL_11]), 'New expansion with CIEL 2026-11')
  assert.equal(getNewExpansionLabel(t, [CIEL_11, '/orgs/RI/sources/LOINC/2.82/']), 'New expansion with the latest released versions')
  assert.equal(getNewExpansionLabel(t, []), 'New expansion with the latest released versions')
})

test("an expansion's line: its one mark, its repo versions by kind, and how a new expansion compares", () => {
  const html = render(h(Fragment, null,
    h(MarkChip, {expansion: DEFAULT, options: {isHead: true, canEdit: true}, actions: {}}),
    h(RepoVersionTags, {expansion: DEFAULT, release: release('offered')}),
    ...['running', 'failed', 'answered'].map(phase => h(ComparisonChip, {key: phase, release: release(phase)})),
  ))
  assert.match(html, /Mixed versions of a source/)
  // the explicit repo version has TBv3's explicit icon, the evaluated one the lock, with the news at its end
  assert.match(html, /data-kind="explicit"/)
  assert.match(html, /data-kind="evaluated"[^]*class="news"/)
  assert.deepEqual([...html.matchAll(/data-comparison="(\w+)"/g)].map(match => match[1]), ['running', 'failed', 'different'])
  assert.match(html, />Different codes</)
  assert.doesNotMatch(html, />(Check|Use it)</)
})

test('a comparison that waits for the default expansion to be rebuilt says so in one line', () => {
  const t = i18n.t.bind(i18n)
  assert.equal(getComparisonWaitLine(t, {...release('running'), compareWait: 'default_failed'}),
    'Compared once the default expansion is rebuilt: its last build failed.')
  assert.equal(getComparisonWaitLine(t, release('running')), null)
  const html = render(h(ComparisonChip, {release: {...release('running'), compareWait: 'default_failed'}}))
  assert.match(html, /data-comparison="running"/)
})

test("on a phone, a repo version chip's sheet still leads to its repo version", () => {
  // a phone, with the closed sheet in the markup
  const phone = createTheme({components: {
    MuiModal: {defaultProps: {disablePortal: true}},
    MuiUseMediaQuery: {defaultProps: {defaultMatches: true}},
    MuiDrawer: {defaultProps: {ModalProps: {keepMounted: true}}},
  }})
  const html = renderToStaticMarkup(h(ThemeProvider, {theme: phone}, h(RepoVersionTags, {expansion: DEFAULT, release: release('offered')})))
    .replace(/<style[^>]*>.*?<\/style>/g, '')
  // the explicit one: its link is the sheet's only one; the evaluated one with news: its link under the news' action
  assert.match(html, /<a [^>]*href="\/orgs\/O\/sources\/S\/v1\/"[^>]*>Open S v1<\/a>/)
  assert.match(html, />New expansion with CIEL 2026-11<[^]*<a [^>]*href="\/orgs\/CIEL\/sources\/CIEL\/2026-10\/"[^>]*>Open CIEL 2026-10<\/a>/)
  // on a desktop the chip is the link, and its words name none
  assert.doesNotMatch(render(h(RepoVersionTags, {expansion: DEFAULT, release: release('offered')})), />Open /)
  // the words alone: the link with an action, and as the only one
  const words = render(h(InfoTipWords, {statement: 'S', action: {label: 'Act', onClick() {}}, link: {href: '/x/', label: 'Open x'}}))
  assert.match(words, />Act<[^]*href="\/x\/"[^>]*>Open x</)
  assert.doesNotMatch(render(h(InfoTipWords, {statement: 'S', link: {href: '/x/', label: 'Open x'}})), /<button/)
})

test('the layout lists each version, then its expansions, under one heading', () => {
  const ctx = {
    keyOf: version => version.id, expansionsOf: () => [DEFAULT, {url: 'other/', mnemonic: 'other'}], isAuto: () => false,
    versionTitle: version => version.id, status: () => 'Draft', versionKebab: () => null, versionNote: () => null,
    expansionIcon: () => null, facts: () => 'its facts', expansionKebab: () => null,
  }
  const html = render(h(ExpansionsUnderVersions, {ctx, versions: [{id: 'HEAD'}]}))
  assert.match(html, /Version, and its expansions/)
  // "Default" shows when a version has several
  assert.match(html, />e<[^]*>Default<[^]*its facts[^]*>other<[^]*its facts/)
})

test('the Rebuild dialog says one phrase and one line, and its Rebuild is ready once the notices are read', () => {
  const dialog = (version, pending) => render(h(RebuildExpansionDialog, {
    expansion: {...DEFAULT, __version: version}, pending, lock: null, rebuilding: false, onClose() {}, onRebuild() {}, onCreateSimilar() {},
  }))
  const head = dialog({version: 'HEAD', id: 'HEAD'}, false)
  assert.match(head, /A rebuild evaluates this expansion&#x27;s references again\./)
  assert.doesNotMatch(head.slice(0, head.indexOf('>Rebuild<')).split('<button').pop(), /Mui-disabled/)
  assert.match(dialog({version: 'v1', id: 'v1', released: true}, false), /Its version is released/)
  assert.match(dialog({version: 'HEAD', id: 'HEAD'}, true).split('>Rebuild<')[0].split('<button').pop(), /Mui-disabled/)
})

test('the tab renders with the marks on and off', () => {
  globalThis.localStorage = {}
  globalThis.document = {visibilityState: 'visible', hasFocus: () => true, addEventListener() {}, removeEventListener() {}}
  const repo = {type: 'Collection', id: 'C', version: 'HEAD', url: '/orgs/O/collections/C/', version_url: '/orgs/O/collections/C/'}
  for(const on of [true, false]) {
    const html = render(h(MemoryRouter, null, h(OperationsContext.Provider, {value: {setAlert() {}, toggles: {EXPANSION_MARKS_TOGGLE: on}}},
      h(CollectionVersionsTab, {repo, loading: false}))))
    assert.match(html, /MuiSkeleton/)
  }
  delete globalThis.document
  delete globalThis.localStorage
})
