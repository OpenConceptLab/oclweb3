import { dropVersion } from '../../common/uri.js'
import { getHealthReasons } from './expansionHealth.js'
import { getExpansionRepoVersions } from './expansionRepoVersions.js'

// Why resolved-repo-updates lists a recorded repo version, in the order the panel shows them
export const UPDATE_CASES = ['head', 'retired', 'unreleased', 'newer']

const EXPLICIT_RELATIONS = ['explicit_source_versions', 'explicit_collection_versions']
const EVALUATED_RELATIONS = ['evaluated_source_versions', 'evaluated_collection_versions']

const byURL = (expansion, relations) => {
  const versions = {}
  relations.forEach(relation => (expansion?.[relation] || []).forEach(version => {
    if(version?.version_url) versions[version.version_url] = version
  }))
  return versions
}

// HEAD's URL has no version segment: /orgs/O/sources/S/
export const isHeadURL = url => Boolean(url) && (dropVersion(url) === url || url.replace(/\/$/, '').endsWith('/HEAD'))

// resolved-repo-updates gives the newest unretired release, else HEAD, so its target isn't always newer
const getCase = (oldURL, newURL, recorded) => {
  if(recorded?.version === 'HEAD' || isHeadURL(oldURL)) return 'head'
  if(recorded ? !recorded.released : isHeadURL(newURL)) return 'unreleased'
  if(recorded?.retired) return 'retired'
  return 'newer'
}

// [{oldURL, newURL, case}] from resolved-repo-updates, HEAD and retired first. The API lists only what a rebuild
// moves, leaving out versions a reference, system-version or a lock-built value set keeps
export const getReleaseUpdates = (expansion, repoUpdates) => {
  const recorded = byURL(expansion, [...EXPLICIT_RELATIONS, ...EVALUATED_RELATIONS])
  return Object.entries(repoUpdates || {})
    .map(([oldURL, newURL]) => ({oldURL, newURL, case: getCase(oldURL, newURL, recorded[oldURL])}))
    .sort((a, b) => UPDATE_CASES.indexOf(a.case) - UPDATE_CASES.indexOf(b.case))
}

// A resolved-repo-updates read (raw): its answer, {old URL: new URL} and empty when nothing moves, or null when the read
// failed (any other status than 200, or no answer), which says nothing about the releases
export const getRepoUpdatesAnswer = response => {
  const status = response?.status ?? response?.response?.status
  const data = response?.data
  return status === 200 && data && typeof data === 'object' && !Array.isArray(data) ? data : null
}

// The answers kept by expansion URL, after a read: a failed one isn't taken for no updates, so the last answer stays
// (or there's still none, and the releases count as not read)
export const withRepoUpdatesRead = (answers, url, response) => {
  const answer = getRepoUpdatesAnswer(response)
  return answer ? { ...answers, [url]: answer } : answers
}

// URL form: /<orgs|users>/<owner>/<sources|collections>/<short_code>/<version>/
export const getRepoName = url => (url || '').split('/').filter(Boolean)[3] || url

// The locked versions deleted since the expansion was built, from its stored health: a default expansion's only
export const getDeletedLocks = expansion => {
  // between a rebuild and the next health check, the reason may name a lock the rebuild cleared
  if(!expansion?.default || expansion?.health_is_current !== true) return null
  const reason = getHealthReasons(expansion?.health).find(item => item.code === 'locked_version_deleted')
  return reason ? {count: reason.count, urls: reason.urls, hiddenCount: reason.hiddenCount} : null
}

// A released collection version is better left as it is, with a fixed version made from HEAD
export const isReleasedCollectionVersion = version => Boolean(version?.released) && version?.version !== 'HEAD' && version?.id !== 'HEAD'

// What a rebuild does to the locks: 'all' works every one out again, 'some' keeps those the parameters fix, and null
// keeps them all. A deleted lock can't be kept, and a version made with Copy HEAD's parameters may hold others
export const getLocksRecalculated = expansion => {
  if(!expansion) return null
  const evaluated = getExpansionRepoVersions(expansion).filter(item => item.evaluated)
  const kept = evaluated.filter(item => item.lock === 'kept')
  const isMoving = evaluated.length ? kept.length < evaluated.length : expansion.built_with !== 'lock'
  if(!isMoving && !getDeletedLocks(expansion)) return null
  return kept.length ? 'some' : 'all'
}

// The compare page for two expansions of one collection version
export const getCompareExpansionsURL = (versionURL, expansion, other) => {
  if(!versionURL || !expansion?.url || !other?.url) return null
  const params = new URLSearchParams({
    version1: versionURL, version2: versionURL, expansion1: expansion.url, expansion2: other.url, metric: 'content',
  })
  return `${dropVersion(versionURL)}compare-versions?${params.toString()}`
}

// Which listed expansion the compare page opens on a side: its own URL parameter, then the other's, then the default
export const pickExpansion = (expansions, preferredURLs = [], defaultURL) => {
  for(const url of [...preferredURLs, defaultURL]) {
    const match = url ? (expansions || []).find(expansion => expansion?.url === url) : null
    if(match) return match
  }
  return false
}
