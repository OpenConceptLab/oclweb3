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

const { getBuildFailedWords, showsBuildFailed, MarkChip, ComparisonChip, RepoVersionTags, getComparisonWaitLine, getNewExpansionLabel } = loadModule('components/repos/ExpansionChips')
const { InfoTipWords } = loadModule('components/common/InfoTip')
const ExpansionsUnderVersions = loadComponent('components/repos/ExpansionsUnderVersions')
const RebuildExpansionDialog = loadComponent('components/repos/RebuildExpansionDialog')
const CollectionVersionsTab = loadComponent('components/repos/CollectionVersionsTab')
const { OperationsContext } = loadModule('components/app/LayoutContext')

const CIEL = '/orgs/CIEL/sources/CIEL/'
const CIEL_11 = `${CIEL}2026-11/`
const DEFAULT = {
  url: '/orgs/O/collections/C/HEAD/expansions/e/', mnemonic: 'e', default: true, health_is_current: true,
  health: {state: 'unhealthy', reasons: [{code: 'unreleased_versions', count: 1}], members: {}},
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
  // never with a repo or a version in it: the New Expansion screen says the rest
  assert.equal(getNewExpansionLabel(t), 'New Expansion…')
})

test('a repo version a versioned reference names and unversioned ones resolved to has both badges', () => {
  const both = {url: CIEL, short_code: 'CIEL', version: '2026-10', version_url: `${CIEL}2026-10/`, type: 'Source Version'}
  const html = render(h(RepoVersionTags, {expansion: {...DEFAULT, explicit_source_versions: [both], evaluated_source_versions: [both]}}))
  assert.match(html, /data-kind="both"/)
  const badges = [...html.matchAll(/data-badge="(\w+)"/g)].map(match => match[1])
  assert.deepEqual([...new Set(badges)].sort(), ['evaluated', 'lock'])
})

test("an expansion's line: its one mark, its repo versions by kind, and how a new expansion compares", () => {
  const html = render(h(Fragment, null,
    h(MarkChip, {expansion: DEFAULT, options: {isHead: true, canEdit: true}, actions: {}}),
    h(RepoVersionTags, {expansion: DEFAULT, release: release('offered')}),
    ...['running', 'failed', 'answered'].map(phase => h(ComparisonChip, {key: phase, release: release(phase)})),
  ))
  assert.match(html, /Unreleased content/)
  // chip 2: the explicit repo version has the lock badge, the evaluated one the evaluated badge, with the news at its end
  // the repo's own icon on the chip, the kind as badges on its border (the lock, the evaluated icon), the news inside
  assert.match(html, /data-kind="explicit"[^>]*>[^]*?FolderOutlinedIcon[^]*?data-badge="lock"/)
  assert.match(html, /data-kind="evaluated"[^>]*>[^]*?FolderOutlinedIcon[^]*?class="news"[^]*?data-badge="evaluated"/)
  assert.doesNotMatch(html, /TouchAppOutlinedIcon/)
  assert.deepEqual([...html.matchAll(/data-comparison="(\w+)"/g)].map(match => match[1]), ['running', 'failed', 'different'])
  assert.match(html, />Different codes</)
  assert.doesNotMatch(html, />(Check|Use it)</)
})

test("Compare is in the comparison chip's tooltip, once it's compared, beside Set as default", () => {
  const words = render(h(InfoTipWords, {statement: 'S', action: {label: 'Set as default', onClick() {}},
    link: {label: 'Compare with the default expansion', href: '/compare/', always: true, newTab: true}}))
  assert.match(words, />Set as default<[^]*<a [^>]*href="\/compare\/"[^>]*target="_blank"[^>]*>Compare with the default expansion</)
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
  const html = renderToStaticMarkup(h(ThemeProvider, {theme: phone}, h(RepoVersionTags, {expansion: DEFAULT, release: release('offered'), onNewExpansion() {}})))
    .replace(/<style[^>]*>.*?<\/style>/g, '')
  // the news leads with the release, then what this expansion uses, and its action opens the New Expansion screen
  assert.match(html, />A new release of CIEL is now available\.<\/p><p[^>]*>This expansion uses 2026-10\. The latest released version is 2026-11\.</)
  assert.doesNotMatch(html, /New expansion with/)
  // the explicit one: its link is the sheet's only one; the evaluated one with news: its link under the news' action
  assert.match(html, /<a [^>]*href="\/orgs\/O\/sources\/S\/v1\/"[^>]*>Open S v1<\/a>/)
  assert.match(html, />New Expansion…<[^]*<a [^>]*href="\/orgs\/CIEL\/sources\/CIEL\/2026-10\/"[^>]*>Open CIEL 2026-10<\/a>/)
  // on a desktop the chip is the link, and its words name none
  assert.doesNotMatch(render(h(RepoVersionTags, {expansion: DEFAULT, release: release('offered')})), />Open /)
  // the words alone: the link with an action, and as the only one
  const words = render(h(InfoTipWords, {statement: 'S', action: {label: 'Act', onClick() {}}, link: {href: '/x/', label: 'Open x'}}))
  assert.match(words, />Act<[^]*href="\/x\/"[^>]*>Open x</)
  assert.doesNotMatch(render(h(InfoTipWords, {statement: 'S', link: {href: '/x/', label: 'Open x'}})), /<button/)
})

test('layout C2: each version a group, its expansions in columns that line up, and cards with the same names on a phone', () => {
  const ctx = {
    keyOf: version => version.id, expansionsOf: () => [DEFAULT, {url: 'other/', mnemonic: 'other'}],
    versionTitle: version => version.id, status: () => 'Draft', versionKebab: () => null, versionNote: () => null,
    expansionIcon: () => null, expansionKebab: () => null,
    parts: (version, expansion) => ({contains: `${expansion.mnemonic} counts`, repoVersions: 'its repo versions', status: expansion.default ? ['a mark'] : []}),
  }
  const html = render(h(ExpansionsUnderVersions, {ctx, versions: [{id: 'HEAD'}]}))
  assert.match(html, />Expansion<[^]*>Contains<[^]*>Resolved repo versions<[^]*>Status</)
  // "Default" shows when a version has several; each part in its own column
  assert.match(html, />e<[^]*>Default<[^]*<td[^>]*>e counts<\/td><td[^>]*>its repo versions<\/td>[^]*a mark[^]*>other<[^]*other counts/)
  // a phone: a card per expansion, each value beside its column's name, and no Status where there's none
  const phone = createTheme({components: {MuiUseMediaQuery: {defaultProps: {defaultMatches: true}}}})
  const cards = renderToStaticMarkup(h(ThemeProvider, {theme: phone}, h(ExpansionsUnderVersions, {ctx, versions: [{id: 'HEAD'}]})))
    .replace(/<style[^>]*>.*?<\/style>/g, '')
  assert.doesNotMatch(cards, /<table/)
  assert.equal([...cards.matchAll(/data-expansion=/g)].length, 2)
  assert.match(cards, />Contains<[^]*e counts[^]*>Resolved repo versions<[^]*its repo versions[^]*>Status<[^]*a mark/)
  assert.equal([...cards.matchAll(/>Status</g)].length, 1)
  // a version's only auto-expansion is named too: the column holds nothing else
  const auto = render(h(ExpansionsUnderVersions, {ctx: {...ctx, expansionsOf: () => [{url: 'a/', mnemonic: 'autoexpand-v1'}]}, versions: [{id: 'v1'}]}))
  assert.match(auto, />autoexpand-v1</)
})

test('the Rebuild dialog says one phrase and one line, and its Rebuild is ready once the notices are read', () => {
  const dialog = (version, pending, marks = true) => render(h(OperationsContext.Provider, {value: {toggles: {EXPANSION_MARKS_TOGGLE: marks}}}, h(RebuildExpansionDialog, {
    expansion: {...DEFAULT, __version: version}, pending, lock: null, rebuilding: false, onClose() {}, onRebuild() {}, onCreateSimilar() {},
  })))
  const head = dialog({version: 'HEAD', id: 'HEAD'}, false)
  assert.match(head, /A rebuild evaluates this expansion&#x27;s references again\./)
  assert.doesNotMatch(head.slice(0, head.indexOf('>Rebuild<')).split('<button').pop(), /Mui-disabled/)
  assert.match(dialog({version: 'v1', id: 'v1', released: true}, false), /Its version is released/)
  assert.match(dialog({version: 'HEAD', id: 'HEAD'}, true).split('>Rebuild<')[0].split('<button').pop(), /Mui-disabled/)
  // with the marks off it's main's dialog: title, two paragraphs, Create similar, Rebuild and Cancel
  const off = dialog({version: 'HEAD', id: 'HEAD'}, false, false)
  assert.match(off, /This will re-evaluate all references/)
  assert.doesNotMatch(off, /A rebuild evaluates/)
  assert.match(off, />Cancel</)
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

test('a released version whose expansion has Uses HEAD and deprecated references shows one mark, the same in its chip and its words', () => {
  const released = {
    ...DEFAULT, explicit_source_versions: [],
    health: {state: 'head_resolved', head_resolved_repositories: [CIEL], reasons: [{code: 'resource_versioned_references', count: 1}], members: {}},
  }
  const html = render(h(MarkChip, {expansion: released, options: {released: true, canEdit: true}, actions: {}}))
  // the words hide Uses HEAD on a release no reference names at HEAD; the chip says what they say, never the hidden one
  assert.doesNotMatch(html, /Uses HEAD/)
  assert.match(html, /data-mark="resource_versioned_references"/)
})

test('a failed build says one statement, one more line, and offers the existing Rebuild', () => {
  const t = i18n.t.bind(i18n)
  let rebuilt = 0
  const words = getBuildFailedWords(t, () => { rebuilt += 1 })
  assert.equal(words.action.label, 'Rebuild')
  const html = render(h(InfoTipWords, words))
  assert.match(html, />This expansion didn&#x27;t finish\.<\/p><p[^>]*>Its last build stopped before it was done\. Rebuild it to try again\.<\/p><button[^>]*>Rebuild<\/button>/)
  words.action.onClick()
  assert.equal(rebuilt, 1)
  // someone who can't edit gets the words without the action
  assert.doesNotMatch(render(h(InfoTipWords, getBuildFailedWords(t))), /<button/)
})

test('the marks-off list shows a failed build, except while it builds', () => {
  const ExpansionRowListWithoutMarks = loadComponent('components/repos/ExpansionRowListWithoutMarks')
  const failed = {...DEFAULT, build_failed_at: '2026-12-01T10:00:00Z', summary: {}}
  const list = state => render(h(ExpansionRowListWithoutMarks, {
    expansions: [failed], isStale: () => false, processingState: () => state, isRebuilding: () => false, onSelectExpansion() {},
    onOpenExpansionMenu() {}, onRebuild() {}, canRebuild: true,
  }))
  assert.match(list(null), /data-build-failed="true"/)
  assert.doesNotMatch(list('processing'), /data-build-failed/)
  // the Processed chip after a build that failed would only repeat it
  assert.match(list('processed'), /data-build-failed/)
  assert.doesNotMatch(list('processed'), /Processed/)
})

test("a row shows a failed build unless it's building, being rebuilt, or finished", () => {
  const failed = {...DEFAULT, build_failed_at: '2026-12-01T10:00:00Z'}
  assert.equal(showsBuildFailed(failed, {processingState: null}), true)
  assert.equal(showsBuildFailed(failed, {processingState: 'processed'}), true)
  assert.equal(showsBuildFailed(failed, {processingState: 'processing'}), false)
  assert.equal(showsBuildFailed(failed, {rebuilding: true}), false)
  assert.equal(showsBuildFailed(DEFAULT, {}), false)
})

const inBrowser = make => {
  globalThis.localStorage = {}
  globalThis.document = {visibilityState: 'visible', hasFocus: () => true, addEventListener() {}, removeEventListener() {}}
  try { return make() } finally {
    delete globalThis.document
    delete globalThis.localStorage
  }
}

test("a new collection version's New Expansion starts from Same as HEAD, its parameters shown, and creates the version", () => {
  const NewExpansion = loadComponent('components/repos/NewExpansion')
  const { getHeadCopyOptions, getNewVersionStart } = loadModule('components/repos/newExpansionPresets')
  const headDefault = {...DEFAULT, collection_version: 'HEAD', parameters: {activeOnly: true}}
  const t = i18n.t.bind(i18n)
  const screen = head => render(h(NewExpansion, {
    open: true, version: null, versionLabel: 'v2', line: t('repo.new_expansion_screen.line_new_version', {version: 'v2'}),
    copyFrom: getHeadCopyOptions(head ? [head] : [], head?.url), headDefault: head, start: getNewVersionStart(head), submitLabel: t('repo.create_version'),
    onClose() {}, onCreate() {},
  }))
  const [html, none] = inBrowser(() => [screen(headDefault), screen(null)])
  assert.deepEqual([...html.matchAll(/data-preset="(\w+)"/g)].map(match => match[1]), ['head', 'none', 'copy', 'custom'])
  assert.match(html, /Same as HEAD/)
  assert.match(html, /HEAD&#x27;s default expansion \(e\)/)
  assert.match(html, /checked="" value="head"/)
  assert.match(html, /data-testid="new-expansion-parameters"/)
  assert.match(html, /Built with the new version v2\./)
  assert.match(html, />Create Version</)
  assert.deepEqual([...none.matchAll(/data-preset="(\w+)"/g)].map(match => match[1]), ['none', 'custom'])
  assert.doesNotMatch(none, /data-testid="new-expansion-parameters"/)
})

test("New Expansion labels None 'None' under Same as HEAD, and 'None (default)' where None comes first", () => {
  const NewExpansion = loadComponent('components/repos/NewExpansion')
  const { getHeadCopyOptions, getNewVersionStart } = loadModule('components/repos/newExpansionPresets')
  const headDefault = {...DEFAULT, collection_version: 'HEAD', parameters: {activeOnly: true}}
  const noneLabel = html => html.match(/data-preset="none"[\s\S]*?<span[^>]*>([^<]+)</)[1]
  const newVersion = head => render(h(NewExpansion, {
    open: true, version: null, versionLabel: 'v2', copyFrom: getHeadCopyOptions(head ? [head] : [], head?.url),
    headDefault: head, start: getNewVersionStart(head), onClose() {}, onCreate() {},
  }))
  const versionsTab = () => render(h(NewExpansion, {
    open: true, version: {id: 'HEAD', version: 'HEAD', url: '/orgs/O/collections/C/HEAD/'}, versionLabel: 'HEAD',
    expansions: [headDefault], onClose() {},
  }))
  const [withHead, withoutHead, fromTab] = inBrowser(() => [newVersion(headDefault), newVersion(null), versionsTab()])
  assert.equal(noneLabel(withHead), 'None')
  assert.match(withHead, /checked="" value="head"/)
  assert.match(withHead, /Each unversioned reference resolves to the latest released version of its repo\./)
  assert.equal(noneLabel(withoutHead), 'None (default)')
  assert.equal(noneLabel(fromTab), 'None (default)')
  assert.match(fromTab, /checked="" value="none"/)
  for(const language of ['es', 'pt-BR', 'zh']) {
    const none = require(`../../../i18n/locales/${language}/translations.json`).repo.new_expansion_screen.presets.none
    assert.ok(none.label_after_head && none.label_after_head !== none.label, language)
  }
})

test('New Version asks to create an expansion with the lock toggle on, and keeps Auto-expand with it off', () => {
  const VersionForm = loadComponent('components/repos/VersionForm')
  const repo = {type: 'Collection', id: 'C', short_code: 'C', version: 'HEAD', url: '/orgs/O/collections/C/', expansion_url: DEFAULT.url}
  const form = toggles => render(h(OperationsContext.Provider, {value: {setAlert() {}, toggles, togglesLoaded: true}},
    h(VersionForm, {resource: 'collection', resourceType: 'collection', version: repo, onClose() {}})))
  const [on, off] = inBrowser(() => [form({EXPANSION_LOCKED_REPO_VERSION_TOGGLE: true}), form({})])
  assert.match(on, /Create an expansion/)
  assert.doesNotMatch(on, /Auto-expand/)
  assert.doesNotMatch(on, /data-testid="new-expansion"/)
  assert.match(off, /Auto-expand/)
  assert.doesNotMatch(off, /Create an expansion/)
})

test("New Version's screen waits for HEAD's expansions, and a failed read offers Try again, never the New Expansion screen", () => {
  const NewVersionExpansion = loadComponent('components/repos/NewVersionExpansion')
  const { HeadReadDialog } = loadModule('components/repos/NewVersionExpansion')
  const head = {type: 'Collection', id: 'C', version: 'HEAD', url: '/orgs/O/collections/C/', expansion_url: DEFAULT.url}
  const [loading, failed] = inBrowser(() => [
    render(h(NewVersionExpansion, {open: true, head, versionID: 'v2', onClose() {}, onCreate() {}})),
    render(h(HeadReadDialog, {open: true, read: {state: 'failed', expansions: null}, onRetry() {}, onClose() {}})),
  ])
  assert.match(loading, /Loading\.\.\./)
  assert.doesNotMatch(loading, /data-testid="new-expansion"/)
  assert.match(failed, /HEAD&#x27;s expansions couldn&#x27;t be loaded/)
  assert.match(failed, />Try again</)
  assert.doesNotMatch(failed, /data-testid="new-expansion"|Create Version/)
})
