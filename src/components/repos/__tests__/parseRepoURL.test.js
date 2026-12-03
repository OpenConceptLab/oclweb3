/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = {location: {origin: 'https://app.openconceptlab.org'}, API_URL: 'https://api.openconceptlab.org'}
globalThis.localStorage = {getItem: () => null}
const { parseRepoURL } = loadModule('components/repos/utils')

test('an address on this server is not external, as a path or in full', () => {
  ['/orgs/CIEL/sources/CIEL/', 'https://app.openconceptlab.org/orgs/CIEL/sources/CIEL/', 'https://api.openconceptlab.org/orgs/CIEL/sources/CIEL/'].forEach(url => {
    const { isExternal, fetchURL } = parseRepoURL(url)
    assert.equal(isExternal, false, url)
    assert.equal(fetchURL, '/orgs/CIEL/sources/CIEL/', url)
  })
})

test('an address on another server is external, however it is written', () => {
  ['https://example.org/orgs/a/sources/b/', 'HTTPS://EXAMPLE.ORG/orgs/a/sources/b/', 'https://app.openconceptlab.org@example.org/orgs/a/sources/b/', 'https://app.openconceptlab.org.example.org/orgs/a/sources/b/', 'https://example.org/#/orgs/a/sources/b/'].forEach(url => {
    assert.equal(parseRepoURL(url).isExternal, true, url)
  })
})

test('an address without a scheme is a path on this server, and other schemes are refused', () => {
  assert.equal(parseRepoURL('//example.org/orgs/a/sources/b/'), false)
  assert.equal(parseRepoURL('ftp://example.org/orgs/a/sources/b/'), false)
})
