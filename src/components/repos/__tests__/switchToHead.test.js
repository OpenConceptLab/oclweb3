/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = {location: {pathname: '/', href: '/'}}
globalThis.localStorage = {}
const signIn = user => {
  globalThis.localStorage = user ? {token: 'a-token', user: JSON.stringify(user)} : {}
}

const { toHeadPath } = loadModule('common/repoRoute')
const { findOnHead, getEditableHead } = loadModule('components/repos/utils')

const SOURCE = '/orgs/WHO/sources/Labs/'
const CONCEPT = {id: 'A1', url: SOURCE + 'concepts/A1/'}
const itemOf = (tab, id, storedId = id) => ({id, url: `${SOURCE}${tab}/${storedId}/`})
const find = async (tab, id, answer, storedId) => {
  const asked = []
  const path = await findOnHead(SOURCE, tab, itemOf(tab, id, storedId), url => {
    asked.push(url)
    return Promise.resolve(answer)
  })
  return {asked, path}
}

test('a repository opens on HEAD at the same tab, without what was open on the version', () => {
  assert.equal(toHeadPath('/orgs/WHO/sources/Labs/v1/mappings/7'), '/orgs/WHO/sources/Labs/HEAD/mappings')
  assert.equal(toHeadPath('/users/owner/collections/Set/v1/expansions/auto/concepts/A1'), '/users/owner/collections/Set/HEAD/concepts')
  assert.equal(toHeadPath('/orgs/WHO/sources/Labs/v1'), '/orgs/WHO/sources/Labs/HEAD')
  assert.equal(toHeadPath('/orgs/WHO/sources/Labs'), '/orgs/WHO/sources/Labs/HEAD')
})

test('a concept or mapping that HEAD has opens there', async () => {
  assert.deepEqual(await find('concepts', 'A1', {status: 200, data: {id: 'A1'}}), {
    asked: ['/orgs/WHO/sources/Labs/concepts/A1/'], path: '/orgs/WHO/sources/Labs/HEAD/concepts/A1'
  })
  assert.deepEqual(await find('mappings', '7', {status: 200, data: {id: '7'}}), {
    asked: ['/orgs/WHO/sources/Labs/mappings/7/'], path: '/orgs/WHO/sources/Labs/HEAD/mappings/7'
  })
})

test("one that HEAD doesn't have any more leads to HEAD's list", async () => {
  assert.equal((await find('concepts', 'A1', {response: {status: 404}})).path, '/orgs/WHO/sources/Labs/HEAD/concepts')
  assert.equal((await find('mappings', '7', {response: {status: 404}})).path, '/orgs/WHO/sources/Labs/HEAD/mappings')
})

test("when HEAD can't say, the concept opens there all the same", async () => {
  assert.equal((await find('concepts', 'A1', {response: {status: 500}})).path, '/orgs/WHO/sources/Labs/HEAD/concepts/A1')
  assert.equal((await find('concepts', 'A1', undefined)).path, '/orgs/WHO/sources/Labs/HEAD/concepts/A1')
})

test('an id with a slash stays one part of the address, and is asked for as the panel asks for it', async () => {
  assert.deepEqual(await find('concepts', 'A/1', {status: 200}, 'A%2F1'), {
    asked: ['/orgs/WHO/sources/Labs/concepts/A%252F1/'], path: '/orgs/WHO/sources/Labs/HEAD/concepts/A%252F1'
  })
})

test("the line is for a source's version other than HEAD", () => {
  signIn({username: 'owner', subscribed_orgs: [{id: 'WHO'}]})
  assert.equal(getEditableHead({source_type: 'Dictionary', version: 'v1', url: SOURCE}, CONCEPT), SOURCE)
  assert.equal(getEditableHead({source_type: null, version: 'v1', url: SOURCE}, CONCEPT), SOURCE)
  assert.equal(getEditableHead({source_type: 'Dictionary', version: 'HEAD', url: SOURCE}, CONCEPT), false)
  assert.equal(getEditableHead({collection_type: 'Value Set', version: 'v1', url: '/orgs/WHO/collections/Set/'}, CONCEPT), false)
  assert.equal(getEditableHead({}, CONCEPT), false)
  assert.equal(getEditableHead(false, CONCEPT), false)
})

test('the line is for who can edit the source, wherever its concept is shown', () => {
  const repo = {source_type: 'Dictionary', version: 'v1', url: SOURCE}
  window.location.pathname = '/search/'
  signIn({username: 'owner', subscribed_orgs: [{id: 'WHO'}]})
  assert.equal(getEditableHead(repo, CONCEPT), SOURCE)
  window.location.pathname = '/orgs/WHO/'
  signIn({username: 'reader', subscribed_orgs: []})
  assert.equal(getEditableHead(repo, CONCEPT), false)
  signIn(false)
  assert.equal(getEditableHead(repo, CONCEPT), false)
})

test("the line waits for the concept's own source while a search still holds the last one's", () => {
  signIn({username: 'owner', subscribed_orgs: [{id: 'WHO'}]})
  const repo = {source_type: 'Dictionary', version: 'v1', url: SOURCE}
  assert.equal(getEditableHead(repo, {id: 'A1', url: '/orgs/WHO/sources/Other/concepts/A1/'}), false)
  assert.equal(getEditableHead(repo, {id: '7', url: SOURCE + 'mappings/7/'}), SOURCE)
  assert.equal(getEditableHead(repo, {}), false)
})
