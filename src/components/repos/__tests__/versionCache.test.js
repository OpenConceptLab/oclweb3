import test from 'node:test'
import assert from 'node:assert/strict'

import { versionCacheKey, dropCachedHead } from '../versionCache.js'

test("after a change to HEAD, HEAD is read again and the other versions' copies stay", () => {
  const latest = {version: 'v1'}
  const cache = {[versionCacheKey('HEAD')]: {version: 'HEAD', expansion_url: '/old/'}, [versionCacheKey('v1')]: latest}
  dropCachedHead(cache)
  assert.equal(cache[versionCacheKey('HEAD')], undefined)
  assert.equal(cache[versionCacheKey('v1')], latest)
})

test("a repo's address without a version is HEAD's copy", () => {
  assert.equal(versionCacheKey(''), 'HEAD')
  assert.equal(versionCacheKey(undefined), 'HEAD')
})
