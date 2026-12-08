/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

// the build the components get, so they read this theme
const { ThemeProvider, createTheme } = createRequire(import.meta.url)('@mui/material/styles')
// a version's menu leads from the page it's on to HEAD
globalThis.window = {location: {pathname: '/orgs/OCL/collections/C/v1/', href: '/'}}
const i18n = loadModule('i18n/config').default
const { NoticeLocksProvider } = loadModule('components/common/NoticeLocks')
const RepoManagementList = loadComponent('components/repos/RepoManagementList')
const { getReleaseWait } = loadModule('components/repos/defaultExpansion')
await i18n.changeLanguage('en')

const WAIT = "Available once this version's expansion is built"
// the menu renders in place, so its items are in the markup
const theme = createTheme({components: {MuiModal: {defaultProps: {disablePortal: true}}}})
const V1 = {version_url: '/orgs/OCL/collections/C/v1/', released: false}

// The version page's Release item, in the span of each tooltip it has, the outer one first
const getReleaseMarkup = (props, notices) => {
  const menu = createElement(RepoManagementList, {
    open: true, anchorEl: null, onClose: () => {}, onClick: () => {}, isVersion: true, hasAccess: true, repo: V1, ...props
  })
  const html = renderToStaticMarkup(createElement(ThemeProvider, {theme},
    notices ? createElement(NoticeLocksProvider, {notices, shownNotices: notices}, menu) : menu))
    .replace(/<style[^>]*>.*?<\/style>/g, '')
  const items = html.split(/(?<!<span[^>]*>)(?=(?:<span[^>]*>)*<li[^>]*role="menuitem")/)
  return items.find(part => part.replace(/<[^>]*>/g, '').includes('Release Version'))
}

// The version page's Release item: [its label, whether it's disabled, the reason it gives on hover, its description,
// which a screen reader reads when the keyboard gives it the focus]
const getReleaseItem = (props, notices) => {
  const item = getReleaseMarkup(props, notices)
  const label = item.replace(/<[^>]*>/g, '').match(/(Un-)?Release Version/)[0]
  const disabled = /^(<span[^>]*>)*<li[^>]*aria-disabled="true"/.test(item)
  const unescape = text => text ? text.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&') : null
  const reason = (item.match(/^<span[^>]*aria-label="([^"]*)"/) || [])[1]
  const description = (item.match(/<li[^>]*aria-description="([^"]*)"/) || [])[1]
  return [label, disabled, unescape(reason), unescape(description)]
}

test("Release is disabled, saying why, while the version's expansion is built", () => {
  assert.deepEqual(getReleaseItem({releaseWait: WAIT}), ['Release Version', true, WAIT, WAIT])
})

test('Release is offered as before when nothing waits', () => {
  assert.deepEqual(getReleaseItem({releaseWait: null}), ['Release Version', false, null, null])
  assert.deepEqual(getReleaseItem({repo: {...V1, released: true}}), ['Un-Release Version', false, null, null])
})

test("a repository notice's lock says why first", () => {
  const notice = {locks: ['edit'], tooltip: 'This repository is read-only'}
  assert.deepEqual(getReleaseItem({releaseWait: WAIT}, [notice]), ['Release Version', true, 'This repository is read-only', 'This repository is read-only'])
})

// The wait can end while the menu is open, and an item that became another element would lose the focus. One tooltip
// says why, so a touch on it starts one.
test('Release is the same element, in one tooltip, waiting or not', () => {
  const elementsOf = releaseWait => getReleaseMarkup({releaseWait}).replace(/<svg.*?<\/svg>/g, '').match(/<\w+/g)
  assert.deepEqual(elementsOf(WAIT), elementsOf(null))
  assert.equal(getReleaseMarkup({releaseWait: WAIT}).split('<li')[0].match(/<span/g).length, 1)
})

test("Release is disabled, with the API's reason, while the version's expansion failed its last build", () => {
  const version = {...V1, expansion_url: `${V1.version_url}expansions/e1/`}
  const REBUILD = "This version's expansion failed to build. Rebuild it, then release the version."
  assert.deepEqual(getReleaseItem({repo: version, releaseWait: getReleaseWait(i18n.t, version, false, true)}), ['Release Version', true, REBUILD, REBUILD])
  assert.deepEqual(getReleaseItem({repo: version, releaseWait: getReleaseWait(i18n.t, version, false, false)}), ['Release Version', false, null, null])
})
