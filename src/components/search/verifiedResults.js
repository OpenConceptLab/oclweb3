// Verified in search. Verified belongs to a repo version, so a result names the version it
// applies to (the repository's latest released version).

export const VERIFIED_FACET = 'verified'

const isTrue = value => value === true || value === 'true'

// The facet counts both 'true' and 'false'; the filter offers one choice, Verified
export const getVerifiedFacetValues = values => (Array.isArray(values) ? values.filter(value => isTrue(value?.[0])) : [])

// How many results the facet counts as verified; null when the API sent no verified facet (it doesn't know the filter)
export const getVerifiedFacetCount = facets => {
  if(!Array.isArray(facets?.[VERIFIED_FACET]))
    return null
  const count = Number(getVerifiedFacetValues(facets[VERIFIED_FACET])[0]?.[1])
  return Number.isFinite(count) ? count : 0
}

// An owner's Repositories tab with the Verified filter on, where its summary's verified count links
export const getVerifiedReposURL = ownerURL => `${ownerURL}repos?filters=${encodeURIComponent(JSON.stringify({[VERIFIED_FACET]: 'true'}))}`

// A result row whose repo version is verified: a repository's latest release, or the one a concept is in
export const isVerifiedResult = item => isTrue(item?.verified)

// The version a repository result is verified for; null when it isn't
export const getVerifiedVersion = item => (isVerifiedResult(item) && item.latest_released_version) || null

// A concept row shows one version, the latest holding the concept, and the API names the verified release it's in:
// the mark goes on the version only when they're the same one
export const isVerifiedConceptVersion = item => Boolean(item?.verified_source_version) && item.verified_source_version === item.latest_source_version
