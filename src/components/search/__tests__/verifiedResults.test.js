import test from 'node:test'
import assert from 'node:assert/strict'

const { getVerifiedFacetCount, getVerifiedFacetValues, getVerifiedVersion, getVerifiedReposURL, isVerifiedConceptVersion, isVerifiedResult } = await import('../verifiedResults.js')

test('the Verification filter offers only Verified', () => {
  assert.deepEqual(getVerifiedFacetValues([['false', 18, false], ['true', 1, false]]), [['true', 1, false]])
  assert.deepEqual(getVerifiedFacetValues([['false', 19, false]]), [])
  assert.deepEqual(getVerifiedFacetValues(undefined), [])
})

test('a verified repository result names its latest released version', () => {
  assert.equal(getVerifiedVersion({ url: '/orgs/WHO/sources/ICD-11-WHO/', latest_released_version: '2026-01', verified: true }), '2026-01')
  assert.equal(getVerifiedVersion({ url: '/orgs/WHO/sources/ATC/', latest_released_version: '2026', verified: 'true' }), '2026')
})

test('no mark without the flag, or without a released version to name', () => {
  assert.equal(getVerifiedVersion({ url: '/orgs/WHO/sources/ICD-11-WHO/', latest_released_version: '2026-01' }), null)
  assert.equal(getVerifiedVersion({ url: '/orgs/WHO/sources/ICD-11-WHO/', latest_released_version: '2026-01', verified: false }), null)
  assert.equal(getVerifiedVersion({ url: '/orgs/WHO/sources/ICD-11-WHO/', latest_released_version: null, verified: true }), null)
})

test("the summary's verified count opens the Repositories tab with the Verified filter on", () => {
  const url = getVerifiedReposURL('/orgs/WHO/')
  assert.equal(url.split('?')[0], '/orgs/WHO/repos')
  assert.deepEqual(JSON.parse(new URLSearchParams(url.split('?')[1]).get('filters')), { verified: 'true' })
})

test('a verified result is one the API flags, for a repository or a concept', () => {
  assert.equal(isVerifiedResult({ verified: true }), true)
  assert.equal(isVerifiedResult({ verified: false }), false)
  assert.equal(isVerifiedResult({}), false)
})

test('the verified count is the facet\'s Verified bucket, and unknown without the facet', () => {
  assert.equal(getVerifiedFacetCount({ verified: [['false', 18, false], ['true', 2, false]] }), 2)
  assert.equal(getVerifiedFacetCount({ verified: [['false', 19, false]] }), 0)
  assert.equal(getVerifiedFacetCount({ owner: [['WHO', 20, false]] }), null)
  assert.equal(getVerifiedFacetCount(undefined), null)
})

test('a concept row marks its version only when that version is the verified release', () => {
  assert.equal(isVerifiedConceptVersion({ verified: true, latest_source_version: 'v1', verified_source_version: 'v1' }), true)
  // in verified release v1 and in a newer version v2 that isn't released: the row shows v2
  assert.equal(isVerifiedConceptVersion({ verified: true, latest_source_version: 'v2', verified_source_version: 'v1' }), false)
  assert.equal(isVerifiedConceptVersion({ verified: true, latest_source_version: 'v1', verified_source_version: null }), false)
  assert.equal(isVerifiedConceptVersion({ verified: true, latest_source_version: 'v1' }), false)
  assert.equal(isVerifiedConceptVersion({}), false)
})
