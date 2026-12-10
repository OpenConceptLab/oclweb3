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

// URL form: /<orgs|users>/<owner>/<sources|collections>/<short_code>/<version>/
export const getRepoName = url => (url || '').split('/').filter(Boolean)[3] || url

// What the panel says: newer releases grouped by repo, each other case on its own line, and versions a reference names
export const getReleaseNotice = (expansion, repoUpdates) => {
  const updates = getReleaseUpdates(expansion, repoUpdates)
  const newer = []
  updates.filter(update => update.case === 'newer').forEach(update => {
    const repoURL = dropVersion(update.oldURL)
    let group = newer.find(item => item.repoURL === repoURL)
    if(!group) newer.push(group = {repoURL, name: getRepoName(update.oldURL), updates: []})
    group.updates.push(update)
  })
  const listed = new Set(updates.map(update => update.oldURL))
  const explicit = Object.values(byURL(expansion, EXPLICIT_RELATIONS)).filter(version => !listed.has(version.version_url))
  const isRetired = version => version.retired && version.released
  return {
    newer,
    head: updates.filter(update => update.case === 'head'),
    unreleased: updates.filter(update => update.case === 'unreleased'),
    retired: [
      ...updates.filter(update => update.case === 'retired'),
      ...explicit.filter(isRetired).map(version => ({oldURL: version.version_url, newURL: null, case: 'retired'})),
    ],
    named: updates.length ? explicit.filter(version => !isRetired(version)).map(version => version.version_url) : [],
    count: updates.length,
  }
}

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

// The newest other expansion of the same version, made after this one: what a Create similar produced
export const getComparableExpansion = (expansion, expansions = []) => {
  const createdAt = new Date(expansion?.created_on || 0).getTime()
  return expansions
    // one still being built has nothing to compare yet
    .filter(other => other?.url && other.url !== expansion?.url && !other.is_processing && new Date(other.created_on || 0).getTime() >= createdAt)
    .sort((a, b) => new Date(b.created_on || 0) - new Date(a.created_on || 0))[0] || null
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
