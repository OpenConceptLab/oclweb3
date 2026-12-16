/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { createRequire } from 'node:module'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

// The menu opens on a click, which a server render can't make, so what the header gives it is kept instead
let menuProps
const require = createRequire(import.meta.url)
const menu = require.resolve('../MappingManagementList')
require.cache[menu] = {id: menu, filename: menu, loaded: true, exports: {__esModule: true, default: props => { // eslint-disable-line spellcheck/spell-checker
  menuProps = props
  return null
}}}
let dialogProps
const dialog = require.resolve('../../common/AddToCollectionDialog')
require.cache[dialog] = {id: dialog, filename: dialog, loaded: true, exports: {__esModule: true, default: props => {
  dialogProps = props
  return null
}}}

globalThis.window = {location: {pathname: '/orgs/WHO/sources/Labs/', href: '/'}}
globalThis.localStorage = {token: 'a-token', user: JSON.stringify({username: 'owner', subscribed_orgs: [{id: 'WHO'}]})}
const i18n = loadModule('i18n/config').default
const MappingHeader = loadComponent('components/mappings/MappingHeader')
await i18n.changeLanguage('en')

const SOURCE = '/orgs/WHO/sources/Labs/'
const MAPPING = {id: '7', url: `${SOURCE}mappings/7/`}

// What the header shows someone who can edit the mapping's source: [whether it offers its Actions menu, and the way to
// HEAD it gives that menu, or undefined when it renders no menu]
let lastHTML
const actionsOf = (version, isExactVersion) => {
  const warn = console.error
  // the server render React's tests use can't run MUI's layout effects, and says so
  console.error = (message, ...rest) => String(message).includes('useLayoutEffect') || warn(message, ...rest)
  menuProps = undefined
  try {
    const html = renderToStaticMarkup(createElement(MappingHeader, {
      mapping: MAPPING, repo: {source_type: 'Dictionary', version, url: SOURCE}, isExactVersion, detailsLoaded: true
    }))
    lastHTML = html
    return [html.includes('id="mapping-actions"'), menuProps?.headOf]
  } finally {
    console.error = warn
  }
}

test('a version of a mapping opened from a release keeps the menu, for its way to HEAD', () => {
  assert.deepEqual(actionsOf('v1', true), [true, SOURCE])
  assert.deepEqual(actionsOf('v1', false), [true, SOURCE])
})

test('on HEAD, the menu is for the mapping itself, not for a version of it', () => {
  assert.deepEqual(actionsOf('HEAD', false), [true, false])
  assert.deepEqual(actionsOf('HEAD', true), [false, undefined])
})

test('a signed-in user can add the mapping to a collection, as from a concept', () => {
  actionsOf('HEAD', false)
  assert.ok(lastHTML.includes('Add to Collection'))
  assert.equal(dialogProps.mapping, MAPPING)
})
