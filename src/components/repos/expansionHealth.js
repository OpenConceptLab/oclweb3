// The health the API stores for a collection version's default expansion, read for display only

export const KNOWN_STATES = ['healthy', 'head_resolved', 'unhealthy', 'empty']

// true: current; false: out of date with a recheck queued; null: out of date with nothing queued
export const getFreshness = isCurrent => {
  if(isCurrent === true) return 'current'
  if(isCurrent === false) return 'pending'
  return 'not_current'
}

const toStatus = (state, isCurrent) => {
  if(!state) return isCurrent === false ? {state: null, freshness: 'pending'} : null
  return {state, freshness: getFreshness(isCurrent)}
}

// {state, freshness} of an expansion, or null when health was never computed for it
export const getExpansionHealthStatus = expansion =>
  expansion ? toStatus(expansion.health?.state, expansion.health_is_current) : null

// Health is kept only for a version's default expansion: another one's stored health is stale
export const getDefaultExpansionHealthStatus = expansion =>
  expansion?.default ? getExpansionHealthStatus(expansion) : null

// A version's health is its default expansion's; the version's own summary covers it until expansions load
export const getVersionHealthStatus = (version, defaultExpansion) => {
  if(defaultExpansion && defaultExpansion.url === version?.expansion_url)
    return getExpansionHealthStatus(defaultExpansion)
  const summary = version?.expansion_health
  return summary ? toStatus(summary.state, summary.is_current) : null
}

// Whether a version's health is still to come, given its own default expansion. One being built is left out: the page
// reads it again when the build ends, and waits for its health from then.
export const isCheckingHealth = (version, defaultExpansion) =>
  !defaultExpansion?.is_processing && getVersionHealthStatus(version, defaultExpansion)?.freshness === 'pending'

// OCL checks health a minute after a build or a change, and a check that got lost waits for the nightly one. So the page
// reads again this many times (ten minutes, at the interval a build is asked about), then leaves it.
export const HEALTH_POLL_READS = 20
export const pollHealth = (read, intervalMs) => {
  let reads = 0
  const timer = setInterval(() => {
    reads += 1
    if(reads === HEALTH_POLL_READS) clearInterval(timer)
    read()
  }, intervalMs)
  return () => clearInterval(timer)
}

export const FRESHNESS_KEYS = {
  pending: 'repo.expansion_health.freshness_pending',
  not_current: 'repo.expansion_health.freshness_not_current',
}

// reason code: [translation key, field holding the repository or version URLs it names]
export const REASONS = {
  inconsistent_resolution: ['repo.expansion_health.reason_inconsistent_resolution', 'repositories'],
  duplicate_repo_versions: ['repo.expansion_health.reason_duplicate_repo_versions', 'repositories'],
  locked_version_deleted: ['repo.expansion_health.reason_locked_version_deleted', 'versions'],
  resource_versioned_references: ['repo.expansion_health.reason_resource_versioned_references'],
  unresolved_references: ['repo.expansion_health.reason_unresolved_references'],
  filter_not_applied: ['repo.expansion_health.reason_filter_not_applied'],
  value_set_without_expansion: ['repo.expansion_health.reason_value_set_without_expansion'],
  system_version_unresolved: ['repo.expansion_health.reason_system_version_unresolved'],
  unreleased_versions: ['repo.expansion_health.reason_unreleased_versions'],
  interim_resource_versions: ['repo.expansion_health.reason_interim_resource_versions'],
  version_mismatches: ['repo.expansion_health.reason_version_mismatches'],
  ambiguous_members: ['repo.expansion_health.reason_ambiguous_members'],
  unattributed_members: ['repo.expansion_health.reason_unattributed_members'],
}
// facts the API lists among the reasons that don't make an expansion a problem
export const INFORMATION_REASONS = ['resource_versioned_references']
export const UNKNOWN_REASON_KEY = 'repo.expansion_health.reason_unknown'

// OCL's own error states, which the core team fixes (ocl_issues#3118: owners don't see them as marks until each fix
// ships): members without a reference, a version mismatch, members from references that use different versions, a
// version replaced before any release, a failed version check, and a source recorded twice (the back end records the
// same repo version once; explicit plus evaluated is as authored). Staff see them.
export const BACK_END_REASONS = [
  'unattributed_members', 'version_mismatches', 'duplicate_repo_versions', 'ambiguous_members', 'interim_resource_versions',
  'version_check_failed',
]
// Undecided (Jonathan's page, Dec 15): owners see them while HIDE_UNDECIDED is false. Flip it, or move a code to
// BACK_END_REASONS, to hide it from owners.
export const UNDECIDED_REASONS = ['inconsistent_resolution', 'unreleased_versions']
export const HIDE_UNDECIDED = false
export const OWNER_HIDDEN_REASONS = HIDE_UNDECIDED ? [...BACK_END_REASONS, ...UNDECIDED_REASONS] : BACK_END_REASONS
export const isShownTo = (code, isStaff = false) => isStaff || !OWNER_HIDDEN_REASONS.includes(code)

// "Uses HEAD" on a release is OCL's build, not the owner's choice, unless a reference names HEAD: owners don't see it then
export const namesHead = expansion => ['explicit_source_versions', 'explicit_collection_versions']
  .some(relation => (expansion?.[relation] || []).some(version => version?.version === 'HEAD'))

// Each reason as {code, count, key, problem, urls, hiddenCount, headConcepts, headMappings}, in the API's order
export const getHealthReasons = health => (health?.reasons || []).filter(reason => reason?.code).map(reason => {
  const [key, urlField] = REASONS[reason.code] || [UNKNOWN_REASON_KEY]
  const count = Number(reason.count) || 0
  const urls = urlField && Array.isArray(reason[urlField]) ? reason[urlField] : []
  return {
    code: reason.code,
    count,
    key,
    problem: !INFORMATION_REASONS.includes(reason.code),
    urls,
    // a deleted lock on another owner's private version is counted but not named
    hiddenCount: reason.code === 'locked_version_deleted' ? Math.max(count - urls.length, 0) : 0,
    headConcepts: Number(reason.head_concept) || 0,
    headMappings: Number(reason.head_mapping) || 0,
  }
})

export const getHeadResolvedRepositories = health => health?.head_resolved_repositories || []
export const getMultipleNamedVersions = health => health?.multiple_named_versions || []

// Members by resource type and class, as health.py stores them, keeping only classes and types with members
export const getMemberClassCounts = health => {
  const byType = {}
  Object.entries(health?.members || {}).forEach(([resourceType, counts]) => {
    const classes = Object.fromEntries(Object.entries(counts || {}).filter(([, count]) => count))
    if(Object.keys(classes).length) byType[resourceType] = classes
  })
  return byType
}

export const CHECKING_CHIP_KEY = 'repo.expansion_health.chip_checking'
export const HEAD_RESOLVED_CHIP_KEY = 'repo.expansion_health.chip_head_resolved'
export const NO_MEMBERS_CHIP_KEY = 'repo.expansion_health.chip_no_members'
export const getReasonChipKey = code => REASONS[code] ? `repo.expansion_health.chip_${code}` : UNKNOWN_REASON_KEY

// One chip per named problem, then the neutral facts; none when the expansion checks out
export const getHealthChips = (status, health) => {
  if(!status) return []
  const reasons = status.state ? getHealthReasons(health) : []
  const chips = [...reasons.filter(reason => reason.problem), ...reasons.filter(reason => !reason.problem)].map(reason => ({
    id: reason.code, key: getReasonChipKey(reason.code), count: reason.count, code: reason.code, problem: reason.problem,
  }))
  if(status.state && (status.state === 'head_resolved' || getHeadResolvedRepositories(health).length))
    chips.push({id: 'head_resolved', key: HEAD_RESOLVED_CHIP_KEY})
  if(status.state === 'empty') chips.push({id: 'no_members', key: NO_MEMBERS_CHIP_KEY})
  if(status.state && !chips.length && !KNOWN_STATES.includes(status.state))
    chips.push({id: status.state, label: status.state})
  if(!chips.length && status.freshness === 'pending') chips.push({id: 'checking', key: CHECKING_CHIP_KEY, checking: true})
  return chips
}

export const UNKNOWN_STATE_DESCRIPTION_KEY = 'repo.expansion_health.description_unknown'
const STATE_DESCRIPTIONS = {
  healthy: 'repo.expansion_health.description_healthy',
  head_resolved: 'repo.expansion_health.description_head_resolved',
  empty: 'repo.expansion_health.description_empty',
}
// Health stored before a reason became information still says unhealthy: without a problem left, HEAD decides
export const getHealthDescriptionKey = (status, reasons = [], usesHead = false) => {
  if(!status?.state) return 'repo.expansion_health.description_checking'
  if(reasons.some(reason => reason.problem)) return 'repo.expansion_health.description_problems'
  if(status.state === 'unhealthy' && reasons.length) return STATE_DESCRIPTIONS[usesHead ? 'head_resolved' : 'healthy']
  return STATE_DESCRIPTIONS[status.state] || UNKNOWN_STATE_DESCRIPTION_KEY
}

// The order in which an expansion's one mark is picked
const MARK_ORDER = [
  'unresolved_references', 'filter_not_applied', 'value_set_without_expansion', 'system_version_unresolved',
  'unattributed_members', 'inconsistent_resolution', 'duplicate_repo_versions', 'locked_version_deleted',
  'version_mismatches', 'ambiguous_members', 'interim_resource_versions', 'unreleased_versions', 'head_resolved',
  'resource_versioned_references', 'no_members',
]
const rank = id => MARK_ORDER.includes(id) ? MARK_ORDER.indexOf(id) : MARK_ORDER.length

// An expansion has one mark: its first problem, else its first fact, as [chip] or []; the back end's only for staff.
// Its details say the rest.
export const getMark = (status, health, isStaff = false, hiddenIds = []) => getHealthChips(status, health)
  .filter(chip => isShownTo(chip.id, isStaff) && !hiddenIds.includes(chip.id))
  .sort((a, b) => Boolean(b.problem) - Boolean(a.problem) || rank(a.id) - rank(b.id))
  .slice(0, 1)
