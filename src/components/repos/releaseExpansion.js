// A new expansion of HEAD made for newer releases. When an expansion is evaluated, its unversioned references resolve to
// repo versions (normally each source's latest released version), which stay as they are until it's evaluated again.
// When a source releases a newer version, the default expansion doesn't change: a new expansion of HEAD with the default's
// parameters resolves them to the latest released versions, is compared with the default, and can be set as default.
// It's an ordinary expansion, listed with HEAD's others; nothing deletes it by itself.
import isEqual from 'lodash/isEqual'
import { getDeletedLocks, getReleaseUpdates, isHeadURL } from './releaseUpdates.js'

const parts = url => (url || '').split('/').filter(Boolean)

// The key in the new expansion's extras: {of: the default expansion it was made from, releases: the releases it was
// made for, head_updated_on and head_references: HEAD when it was made}. It's how the page finds that expansion again,
// and knows when it's out of date.
export const RELEASE_EXPANSION_EXTRAS = 'release_expansion'

// A repo version's name as people read it: "CIEL 2026-11"
export const getReleaseName = url => `${parts(url)[3] || url} ${parts(url)[4] || 'HEAD'}`
// A repo version's repository: /orgs/CIEL/sources/CIEL/
export const getRepoURL = url => parts(url).length >= 4 ? `/${parts(url).slice(0, 4).join('/')}/` : url

// The releases a new expansion would resolve to: what resolved-repo-updates says a rebuild moves, releases only (never
// HEAD), one URL each, sorted
export const getTargets = (expansion, repoUpdates) => [...new Set(
  getReleaseUpdates(expansion, repoUpdates)
    .filter(update => update.newURL && !isHeadURL(update.newURL))
    .map(update => update.newURL)
)].sort()

// Whether a new expansion is offered for the default, and for which releases: {releases}, or null. A deleted version
// the default was locked to, or a mark whose action asks for one (markAsks), offers it too: its releases are then
// whatever the latest ones are, which only the new expansion finds out.
export const getOffer = (expansion, repoUpdates, { markAsks = false } = {}) => {
  const releases = getTargets(expansion, repoUpdates)
  if(!releases.length && !getDeletedLocks(expansion) && !markAsks) return null
  return { releases }
}

// HEAD as the new expansion saw it: when it last changed (a reference added), and how many references it had (one removed)
export const getHeadState = head => ({
  head_updated_on: head?.updated_on || null,
  head_references: head?.summary?.active_references ?? null,
})
export const isHeadChanged = (expansion, head) => {
  const made = expansion?.extras?.[RELEASE_EXPANSION_EXTRAS] || {}
  const now = getHeadState(head)
  const updated = Boolean(now.head_updated_on && made.head_updated_on) &&
    new Date(now.head_updated_on) > new Date(made.head_updated_on)
  const counted = now.head_references !== null && ![null, undefined].includes(made.head_references) &&
    now.head_references !== made.head_references
  return updated || counted
}

// What the new expansion carries in its extras
export const getReleaseExpansionExtras = (defaultExpansion, releases, head) => ({
  [RELEASE_EXPANSION_EXTRAS]: { of: defaultExpansion.url, releases, ...getHeadState(head) },
})

// Whether an expansion was made for newer releases from this default expansion (its extras name it)
export const isMadeFrom = (defaultExpansion, expansion) => Boolean(defaultExpansion?.url && expansion?.url) &&
  expansion.url !== defaultExpansion.url && !expansion.default &&
  expansion.extras?.[RELEASE_EXPANSION_EXTRAS]?.of === defaultExpansion.url

// Whether an expansion was made for newer releases, from whichever default (its extras say so)
export const isReleaseExpansion = expansion => Boolean(expansion?.extras?.[RELEASE_EXPANSION_EXTRAS])

// One at a time: whether any other expansion of HEAD made for newer releases is still being built, from whichever
// default and out of date or not; the default itself isn't one (isBuilding: what the page knows of each one's processing)
export const isOneBeingBuilt = (defaultExpansion, expansions = [], isBuilding = item => Boolean(item?.is_processing)) =>
  expansions.some(item => isReleaseExpansion(item) && !item.default && item.url !== defaultExpansion?.url && isBuilding(item))

// How Set as default goes for an expansion of HEAD: 'plain' (the tab's own) for one not made for newer releases, an old
// default included. One made for them, from whichever default, goes only through the checks: 'checked' for the new
// expansion made from HEAD's current default and compared now (current); 'refused' for any other (out of date, found out
// of date by Set as default, an older one, or one made from a default HEAD no longer has), with the same one line.
export const getSetDefaultPath = (defaultExpansion, expansion, current) => {
  if(!isReleaseExpansion(expansion) || expansion.default || expansion.url === defaultExpansion?.url) return 'plain'
  return isMadeFrom(defaultExpansion, expansion) && current?.url === expansion.url ? 'checked' : 'refused'
}

// The newest expansion made for this default: {expansion, stale}. It's out of date when HEAD changed after it, or, once
// the default's releases have been read (releasesRead), when they aren't what it was made for: a newer release came
// out, or the one it used was withdrawn.
export const findReleaseExpansion = (defaultExpansion, expansions = [], { releases = [], releasesRead = false, head } = {}) => {
  const expansion = expansions
    .filter(item => isMadeFrom(defaultExpansion, item))
    .sort((a, b) => new Date(b.created_on || 0) - new Date(a.created_on || 0))[0] || null
  if(!expansion) return { expansion: null, stale: false }
  const madeFor = [...(expansion.extras[RELEASE_EXPANSION_EXTRAS].releases || [])].sort()
  return { expansion, stale: isHeadChanged(expansion, head) || (releasesRead && !isEqual(madeFor, [...releases].sort())) }
}

// An ID none of HEAD's expansions has: "CIEL-2026-11", then "-2" and on
export const getUniqueMnemonic = (text, expansions = []) => {
  const base = String(text).replace(/[^A-Za-z0-9.-]+/g, '-')
  const taken = new Set(expansions.map(item => item?.mnemonic))
  let mnemonic = base
  for(let n = 2; taken.has(mnemonic); n++) mnemonic = `${base}-${n}`
  return mnemonic
}

// The releases the new expansion uses that the default doesn't: released repo versions only, never HEAD or an
// unreleased one, which have no latest release to read
export const getMovedReleases = (defaultExpansion, expansion) => {
  const used = new Set((defaultExpansion?.evaluated_source_versions || []).map(version => version.version_url))
  return (expansion?.evaluated_source_versions || [])
    .filter(version => version.released && version.version !== 'HEAD' && !isHeadURL(version.version_url))
    .map(version => version.version_url).filter(url => !used.has(url))
}

// Every repo version an expansion uses, as one string to compare
export const getUsedVersions = expansion => [
  'evaluated_source_versions', 'evaluated_collection_versions', 'explicit_source_versions', 'explicit_collection_versions',
].flatMap(relation => (expansion?.[relation] || []).map(version => version.version_url)).sort().join()

// One build of an expansion, as its JSON tells it: the repo versions it used and its member counts (its summary). A
// comparison answers for one build: a rebuild that changes either is compared again. The API gives an expansion no
// build stamp, so a rebuild that changes neither is told only when the page sees it being built.
export const getBuildFingerprint = expansion => JSON.stringify([
  getUsedVersions(expansion),
  Object.entries(expansion?.summary || {}).sort(([a], [b]) => a.localeCompare(b)),
])

// Where the new expansion is: 'offered' before it's made, 'creating', 'running' (built, then compared), 'answered' once
// the comparison's counts are in, or 'failed' when its build or comparison didn't finish. A default expansion whose last
// build failed may be missing members, so nothing is compared with it: the comparison waits until it's rebuilt, and Set
// as default with it.
export const getPhase = ({ creating, expansion, buildFailed, compareFailed, counts, defaultBuildFailed }) => {
  if(creating) return 'creating'
  if(!expansion) return 'offered'
  if(buildFailed || compareFailed) return 'failed'
  return defaultBuildFailed || !counts ? 'running' : 'answered'
}

// The four answers, the first that applies, from POST /collections/expansions/$compare/ (the default first, the new
// expansion second). Same codes means the expansion's codes don't change; a concept's details come from its source.
export const OUTCOMES = ['none', 'minor', 'meaningful', 'different']
const total = value => typeof value === 'object' && value !== null ? (Number(value.total) || 0) : (Number(value) || 0)
const MAPPING_MEANINGFUL = ['new', 'removed', 'changed_retired', 'changed_unretired', 'changed_major']
export const getOutcome = ({ concepts = {}, mappings = {} } = {}) => {
  if(total(concepts.new) || total(concepts.removed)) return 'different'
  if(total(concepts.changed_retired) || total(concepts.changed_unretired) || total(concepts.changed_major) || MAPPING_MEANINGFUL.some(key => total(mappings[key])))
    return 'meaningful'
  if(total(concepts.changed_minor) || total(mappings.changed_minor)) return 'minor'
  return 'none'
}

// What the comparison's line counts: concepts, or mappings when no concept changed, and mappings too when they're what
// makes the answer what it is. [{resource, added, removed, retired, changed}], with only the resources it names.
const NO_CHANGES = { new: 0, removed: 0, changed_retired: 0, changed_unretired: 0, changed_major: 0, changed_minor: 0 }
const getResourceChanges = (counts, resource) => {
  const item = counts?.[resource] || {}
  const changes = {
    resource,
    added: total(item.new),
    removed: total(item.removed),
    retired: total(item.changed_retired),
    changed: total(item.changed_major) + total(item.changed_minor) + total(item.changed_unretired),
  }
  return changes.added || changes.removed || changes.retired || changes.changed ? changes : null
}
export const getChanges = counts => {
  const concepts = getResourceChanges(counts, 'concepts')
  const mappings = getResourceChanges(counts, 'mappings')
  const mappingsDecide = OUTCOMES.indexOf(getOutcome(counts)) > OUTCOMES.indexOf(getOutcome({ ...counts, mappings: NO_CHANGES }))
  if(concepts && mappings && mappingsDecide) return [concepts, mappings]
  return [concepts || mappings].filter(Boolean)
}

// Why Set as default refuses the new expansion, or null. Before it sets it, the page reads again the new expansion
// (`fresh`, with its summary), the default expansion (`freshDefault`, the same way), HEAD, the default's
// resolved-repo-updates and the latest release of each source the new expansion moved to (`latest`: [{url: the release
// it moved to, response}]). The first that applies:
// - 'unconfirmed' when a read failed;
// - 'changed' when HEAD's default isn't the one the new expansion was made from, the new expansion isn't the finished
//   build that was compared (answeredWith: {url, build}, its getBuildFingerprint), HEAD changed, the releases to move
//   to aren't the ones it was made for, or a newer release came out (or the one it uses was retired) since;
// - 'default' when the default expansion is being built, its last build failed, or it isn't the build that was compared
//   (answeredWith.defaultBuild): the new expansion may still be right once the default is built and compared again.
const statusOf = response => response?.status ?? response?.response?.status
const isBuildUnfinished = expansion => Boolean(expansion?.is_processing || expansion?.build_failed_at)
export const getSetDefaultRefusal = ({ defaultExpansion, expansion, answeredWith, fresh, freshDefault, head, repoUpdates, latest = [] }) => {
  if([fresh, freshDefault, head, repoUpdates, ...latest.map(item => item.response)].some(response => statusOf(response) !== 200))
    return 'unconfirmed'
  const current = fresh.data
  const rebuilt = isBuildUnfinished(current) ||
    answeredWith?.url !== expansion?.url || getBuildFingerprint(current) !== answeredWith?.build
  const madeFor = [...(expansion?.extras?.[RELEASE_EXPANSION_EXTRAS]?.releases || [])].sort()
  // the resolver skips a retired release, so a retired latest one isn't news
  const released = latest.some(({ url, response }) => response.data?.version_url === url ?
    Boolean(response.data?.retired) : !response.data?.retired)
  const otherDefault = !head.data?.expansion_url || head.data.expansion_url !== expansion?.extras?.[RELEASE_EXPANSION_EXTRAS]?.of
  const changed = otherDefault || rebuilt || isHeadChanged(expansion, head.data) ||
    !isEqual(getTargets(defaultExpansion, repoUpdates.data), madeFor) || released
  if(changed) return 'changed'
  const defaultRebuilt = isBuildUnfinished(freshDefault.data) ||
    getBuildFingerprint(freshDefault.data) !== answeredWith?.defaultBuild
  return defaultRebuilt ? 'default' : null
}

// Which of the default's repo versions carries the news of each release: the evaluated repo version of that release's
// repository, else any of its repo versions. A Map of item to the release URL.
export const getNewsItems = (items = [], releases = []) => {
  const news = new Map()
  releases.forEach(release => {
    const repoURL = getRepoURL(release)
    const ofRepo = items.filter(item => getRepoURL(item.version?.version_url) === repoURL)
    const item = ofRepo.find(candidate => candidate.evaluated) || ofRepo[0]
    if(item && !news.has(item)) news.set(item, release)
  })
  return news
}

// At most `max` repo versions show, those with news always among them; the rest are counted
export const getShownRepoVersions = (items = [], newsItems = new Map(), max = 3) => {
  const withNews = items.filter(item => newsItems.has(item))
  const others = items.filter(item => !newsItems.has(item))
  const kept = new Set([...withNews, ...others.slice(0, Math.max(max - withNews.length, 0))])
  return { shown: items.filter(item => kept.has(item)), rest: items.filter(item => !kept.has(item)) }
}
