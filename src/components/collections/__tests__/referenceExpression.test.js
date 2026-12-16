import test from 'node:test'
import assert from 'node:assert/strict'

import { getReferenceBasePath, getExpressionToSeed, isPinnedToRelease } from '../referenceExpression.js'

const B = '/orgs/OCL/sources/B/'
const path = (pinVersion, version, seedUrl = B) => getReferenceBasePath({ seedUrl, pinVersion, version, resourceType: 'concepts' })

test('an unpinned reference names no version, whichever the source has', () => {
  assert.equal(path(false, ''), `${B}concepts/`)
  assert.equal(path(false, 'v1'), `${B}concepts/`)
  assert.equal(path(true, 'v1'), `${B}v1/concepts/`)
  assert.equal(path(true, ''), `${B}concepts/`)
  assert.equal(path(false, 'v1', ''), '')
})

test('a source\'s versions arriving while none is pinned keep what was typed', () => {
  // switched to B: the field starts at B's path, the user types, then B's versions answer
  const seeded = getExpressionToSeed(`/orgs/OCL/sources/A/concepts/`, path(false, ''))
  assert.equal(seeded, `${B}concepts/`)
  assert.equal(getExpressionToSeed(seeded, path(false, 'v1')), null)
})

test('a change of the path starts the field again', () => {
  assert.equal(getExpressionToSeed(`${B}concepts/`, path(true, 'v1')), `${B}v1/concepts/`)
  assert.equal(getExpressionToSeed(`${B}v1/concepts/`, path(true, 'v2')), `${B}v2/concepts/`)
  assert.equal(getExpressionToSeed(`${B}concepts/`, path(false, '', '/orgs/OCL/sources/C/')), '/orgs/OCL/sources/C/concepts/')
  // leaving Expression mode forgets the path, so coming back starts the field again
  assert.equal(getExpressionToSeed(null, `${B}concepts/`), `${B}concepts/`)
})

test('an expression is pinned when it names a release of its source or collection, not HEAD', () => {
  assert.equal(isPinnedToRelease(`${B}v1/concepts/123/`), true)
  assert.equal(isPinnedToRelease(`${B}v1/mappings/`), true)
  assert.equal(isPinnedToRelease('/orgs/OCL/collections/C/2024-01/concepts/9/'), true)
  assert.equal(isPinnedToRelease('http://example.org/fhir/CodeSystem/x|1.0'), true)
  assert.equal(isPinnedToRelease(`${B}concepts/123/`), false)
  assert.equal(isPinnedToRelease(`${B}concepts/123/456/`), false)
  assert.equal(isPinnedToRelease(`${B}HEAD/concepts/123/`), false)
  assert.equal(isPinnedToRelease(`${B}`), false)
  assert.equal(isPinnedToRelease('http://example.org/fhir/CodeSystem/x|'), false)
  assert.equal(isPinnedToRelease(''), false)
})

test('the release is read by position after the owner, whatever the owner and repository are called', () => {
  assert.equal(isPinnedToRelease('/orgs/sources/sources/HEAD/v1/concepts/123/'), true)
  assert.equal(isPinnedToRelease('/orgs/sources/sources/B/concepts/123/'), false)
  assert.equal(isPinnedToRelease('/users/collections/collections/concepts/v2/concepts/1/'), true)
  assert.equal(isPinnedToRelease('https://api.openconceptlab.org/orgs/OCL/sources/B/v1/concepts/123/'), true)
})
