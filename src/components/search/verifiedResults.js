// Verified in search. Verified belongs to a repo version, so a result names the version it
// applies to (the repository's latest released version).

export const VERIFIED_FACET = 'verified'

const isTrue = value => value === true || value === 'true'

// The facet counts both 'true' and 'false'; the filter offers one choice, Verified
export const getVerifiedFacetValues = values => (Array.isArray(values) ? values.filter(value => isTrue(value?.[0])) : [])

// An owner's Repositories tab with the Verified filter on, where its summary's verified count links
export const getVerifiedReposURL = ownerURL => `${ownerURL}repos?filters=${encodeURIComponent(JSON.stringify({[VERIFIED_FACET]: 'true'}))}`

// A result row whose repo version is verified: a repository's latest release, or the one a concept is in
export const isVerifiedResult = item => isTrue(item?.verified)

// The version a repository result is verified for; null when it isn't
export const getVerifiedVersion = item => (isVerifiedResult(item) && item.latest_released_version) || null
