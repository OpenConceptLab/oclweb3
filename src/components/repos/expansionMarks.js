import { getDeletedLocks, getReleaseUpdates } from './releaseUpdates.js'

// Whether the expansion marks show: an expansion's health and its details, its repo versions as chips, and the panel of
// newer releases. The API's EXPANSION_MARKS_TOGGLE decides. Off, missing or not loaded yet, the Versions + Expansions tab
// is as it was before them. ExpansionRowListWithoutMarks goes with the toggle.
export const showsExpansionMarks = toggles => toggles?.EXPANSION_MARKS_TOGGLE === true

// What the icon on a version's line says about its default expansion: {icon, key, count}, or null for no icon.
// A locked version that was deleted is known only from the expansion's health, so only with the marks.
export const getVersionWarning = ({ showMarks, hasAccess, expansion, repoUpdates, isStale }) => {
  const hasUpdates = Boolean(hasAccess) && getReleaseUpdates(expansion, repoUpdates).length > 0
  if(!showMarks) {
    if(hasUpdates) return {icon: 'warning', key: 'repo.resolved_repo_updates_available_without_marks'}
    return isStale ? {icon: 'warning', key: 'repo.stale'} : null
  }
  const deletedLocks = hasAccess ? getDeletedLocks(expansion) : null
  if(deletedLocks)
    return {icon: 'warning', key: 'repo.expansion_health.reason_locked_version_deleted', count: deletedLocks.count}
  if(isStale) return {icon: 'warning', key: 'repo.stale'}
  return hasUpdates ? {icon: 'info', key: 'repo.resolved_repo_updates_available'} : null
}
