import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const { findOnHead, hasEditableHead, toHeadPath } = loadModule('components/repos/switchToHead')

const SOURCE = '/orgs/WHO/sources/Labs/'
const find = async (tab, id, answer) => {
  const asked = []
  const path = await findOnHead(SOURCE, tab, id, url => {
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
  assert.deepEqual(await find('concepts', 'A/1', {status: 200}), {
    asked: ['/orgs/WHO/sources/Labs/concepts/A%252F1/'], path: '/orgs/WHO/sources/Labs/HEAD/concepts/A%2F1'
  })
})

test("only a source's version other than HEAD has a HEAD to edit its concepts and mappings on", () => {
  assert.equal(hasEditableHead({source_type: 'Dictionary', version: 'v1'}), true)
  assert.equal(hasEditableHead({source_type: null, version: 'v1'}), true)
  assert.equal(hasEditableHead({source_type: 'Dictionary', version: 'HEAD'}), false)
  assert.equal(hasEditableHead({collection_type: 'Value Set', version: 'v1'}), false)
  assert.equal(hasEditableHead({}), false)
  assert.equal(hasEditableHead(false), false)
})
