/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = {location: {pathname: '/orgs/WHO/sources/Labs/', href: '/'}}
globalThis.localStorage = {token: 'a-token', user: JSON.stringify({username: 'owner', subscribed_orgs: [{id: 'WHO'}]})}
const i18n = loadModule('i18n/config').default
const MappingHeader = loadComponent('components/mappings/MappingHeader')
await i18n.changeLanguage('en')

const SOURCE = '/orgs/WHO/sources/Labs/'
const MAPPING = {id: '7', url: `${SOURCE}mappings/7/`}

// Whether the header offers its Actions menu, to someone who can edit the mapping's source
const hasActions = (version, isExactVersion) => {
  const warn = console.error
  // the server render React's tests use can't run MUI's layout effects, and says so
  console.error = (message, ...rest) => String(message).includes('useLayoutEffect') || warn(message, ...rest)
  try {
    return renderToStaticMarkup(createElement(MappingHeader, {
      mapping: MAPPING, repo: {source_type: 'Dictionary', version, url: SOURCE}, isExactVersion, detailsLoaded: true
    })).includes('id="mapping-actions"')
  } finally {
    console.error = warn
  }
}

test('a version of a mapping opened from a release keeps the menu, for its way to HEAD', () => {
  assert.equal(hasActions('v1', true), true)
  assert.equal(hasActions('v1', false), true)
})

test('on HEAD, the menu is for the mapping itself, not for a version of it', () => {
  assert.equal(hasActions('HEAD', false), true)
  assert.equal(hasActions('HEAD', true), false)
})
