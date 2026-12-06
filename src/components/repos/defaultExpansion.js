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
export const isDefaultExpansionBuilding = (version, isDefaultProcessing) => version?.expansion_url ?
  Boolean(isDefaultProcessing) :
  Boolean(version?.autoexpand && version?.is_processing)

// Why Release waits on this version, or null when it doesn't. Un-Release never waits.
export const getReleaseWait = (t, version, isDefaultProcessing) =>
  (!version?.released && isDefaultExpansionBuilding(version, isDefaultProcessing)) ?
    t('repo.release_waits_for_expansion') :
    null
