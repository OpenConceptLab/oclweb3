/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseRepoPath } from '../../../common/repoRoute.js'
import { loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = {location: {origin: 'https://app.openconceptlab.org'}, API_URL: 'https://api.openconceptlab.org'}
globalThis.localStorage = {getItem: () => null}
const { isVersionMissing } = loadModule('components/repos/utils')

const version = parseRepoPath('/orgs/A/sources/B/v1/concepts/123/')
const plain = parseRepoPath('/orgs/A/sources/B/concepts/123/')
const refused = status => ({response: {status, data: {detail: 'Example'}}})

test('a version that the API does not have is left for the plain address', () => {
  for(const response of [refused(404), refused(403), refused(500), new Error('Network Error'), {status: 200, data: {}}])
    assert.equal(isVersionMissing(version, response), true)
})

test("the address stays for a visitor who has to sign in, and while somebody's token is renewed", () => {
  assert.equal(isVersionMissing(version, refused(401)), false)
  assert.equal(isVersionMissing(version, undefined), false)
})

test('the address stays when its version is there, and when it names none', () => {
  assert.equal(isVersionMissing(version, {status: 200, data: {url: '/orgs/A/sources/B/v1/'}}), false)
  for(const response of [refused(401), refused(404), undefined])
    assert.equal(isVersionMissing(plain, response), false)
})
