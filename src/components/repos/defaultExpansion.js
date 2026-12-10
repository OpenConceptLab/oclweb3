// A version's own default expansion: the one its expansion_url names. A version can have expansions and no default.
export const findDefaultExpansion = (version, expansions) =>
  (version?.expansion_url && expansions?.find(expansion => expansion.url === version.expansion_url)) || null

export const getDefaultExpansionLabel = (t, version, expansions) => {
  if(version?.expansion_url)
    return findDefaultExpansion(version, expansions)?.mnemonic || version.expansion_url.split('/').filter(Boolean).pop()
  // until the expansion it's to get is there
  return version?.autoexpand && !expansions?.length ? t('repo.autoexpand') : t('common.none')
}

// A version is released only once its default expansion is built, as the API releases it. That expansion is being
// built while it's processing (isDefaultProcessing: what its own read says), or, while the version names none, while
// the version expands itself and is processing: its seed makes the expansion.
const isDefaultExpansionBuilding = (version, isDefaultProcessing) => version?.expansion_url ?
  Boolean(isDefaultProcessing) :
  Boolean(version?.autoexpand && version?.is_processing)

// Why Release waits on this version, or null when it doesn't. Un-Release never waits. Once built, a default whose
// last build failed (isDefaultBuildFailed: its build_failed_at) waits for a rebuild.
export const getReleaseWait = (t, version, isDefaultProcessing, isDefaultBuildFailed = false) => {
  if(version?.released) return null
  if(isDefaultExpansionBuilding(version, isDefaultProcessing)) return t('repo.release_waits_for_expansion')
  return (version?.expansion_url && isDefaultBuildFailed) ? t('repo.release_waits_for_rebuild') : null
}

// What a refused release says: the API's reason (its body is the response here), or a generic error
export const getReleaseError = (t, response) => response?.detail || response?.data?.detail || t('common.generic_error')

// The expansions with the one at `url` given this build_failed_at; the same list when nothing changes
export const withBuildFailedAt = (expansions, url, buildFailedAt) => {
  const index = expansions?.findIndex(expansion => expansion.url === url) ?? -1
  if(index < 0 || (expansions[index].build_failed_at || null) === (buildFailedAt || null)) return expansions
  return expansions.map((expansion, i) => (i === index ? {...expansion, build_failed_at: buildFailedAt || null} : expansion))
}
