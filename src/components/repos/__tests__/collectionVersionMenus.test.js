/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = {location: {origin: 'http://localhost:4002', pathname: '/orgs/MyOrg/collections/Lab/versions'}}
const { currentUserHasAccess } = loadModule('common/utils')
const { getExpansionMenuItems, getVersionMenuItems } = loadModule('components/repos/collectionVersionMenus')

const signIn = user => { globalThis.localStorage = user ? {token: 'Example', user: JSON.stringify(user)} : {} }
const EDITOR = {username: 'editor', subscribed_orgs: [{id: 'MyOrg'}]}
const VIEWER = {username: 'viewer', subscribed_orgs: []}
const STAFF = {username: 'staff', is_staff: true}

const COLLECTION = '/orgs/MyOrg/collections/Lab/'
const VERSION = {type: 'Collection Version', version: 'v2', id: 'v2', version_url: `${COLLECTION}v2/`, previous_version_url: `${COLLECTION}v1/`}
const menu = {t: key => key, lockFor: () => null, on: {}}
const versionItems = props => getVersionMenuItems({...menu, version: VERSION, expansions: [{}], hasAccess: currentUserHasAccess(), ...props})
const expansionItems = expansion => getExpansionMenuItems({
  ...menu, expansion, processing: false, getReindexWip: () => null, hasAccess: currentUserHasAccess()
})
const keys = items => items.filter(item => item.key).map(item => item.key)
const off = items => keys(items.filter(item => item.disabled))

const READS = ['explore', 'attributes', 'copy', 'export', 'external-exports', 'compare', 'manage-expansions']

test('an editor has everything in the menu of a version', () => {
  signIn(EDITOR)
  assert.deepEqual(keys(versionItems()).sort(), [...READS, 'new-expansion', 'edit', 'release', 'recompute-summary', 'delete'].sort())
})

test('somebody who can only view the collection has what does not write, with the exports', () => {
  signIn(VIEWER)
  const items = versionItems()
  assert.deepEqual(keys(items), READS)
  assert.deepEqual(off(items), [])
  assert.equal(items.at(-1).divider, undefined)
})

test('a visitor has the same, with the exports off until signing in', () => {
  signIn(null)
  const items = versionItems()
  assert.deepEqual(keys(items), READS)
  assert.deepEqual(off(items), ['export', 'external-exports'])
})

test('HEAD is exported only by somebody who can edit it, and has no external exports', () => {
  const HEAD = {type: 'Collection', version: 'HEAD', id: 'HEAD', url: COLLECTION, version_url: COLLECTION}
  const offFor = user => {
    signIn(user)
    return off(versionItems({version: HEAD})).filter(key => READS.includes(key))
  }
  assert.deepEqual(offFor(EDITOR), ['external-exports', 'compare'])
  assert.deepEqual(offFor(VIEWER), ['export', 'external-exports', 'compare'])
  assert.deepEqual(offFor(null), ['export', 'external-exports', 'compare'])
})

test('an action gets its version', () => {
  signIn(VIEWER)
  const seen = []
  const items = versionItems({on: {exportVersion: version => seen.push(version)}})
  items.find(item => item.key === 'export').onClick()
  assert.deepEqual(seen, [VERSION])
})

test("only an editor has what writes in an expansion's menu", () => {
  signIn(EDITOR)
  assert.deepEqual(keys(expansionItems({})), ['set-default', 'create-similar', 'rebuild', 'details', 'delete'])
  assert.deepEqual(keys(expansionItems({default: true})), ['create-similar', 'rebuild', 'details', 'delete'])
  for(const user of [VIEWER, null]) {
    signIn(user)
    assert.deepEqual(keys(expansionItems({})), ['details'])
  }
  signIn(STAFF)
  assert.deepEqual(keys(expansionItems({})), ['set-default', 'create-similar', 'rebuild', 'details', 'reindex-concepts', 'reindex-mappings', 'delete'])
})

test("Release waits, saying why, while the version's expansion is built", () => {
  signIn(EDITOR)
  const release = releaseWait => versionItems({releaseWait}).find(item => item.key === 'release')
  assert.deepEqual([release('Example').disabled, release('Example').tooltip], [true, 'Example'])
  assert.deepEqual([release(null).disabled, release(null).tooltip], [false, undefined])
})
