// A version's own default expansion: the one its expansion_url names. A version can have expansions and no default.
export const findDefaultExpansion = (version, expansions) =>
  (version?.expansion_url && expansions?.find(expansion => expansion.url === version.expansion_url)) || null

export const getDefaultExpansionLabel = (t, version, expansions) => {
  if(version?.expansion_url)
    return findDefaultExpansion(version, expansions)?.mnemonic || version.expansion_url.split('/').filter(Boolean).pop()
  // its expansion is still to come, or is there before the version is read again with it as the default
  const isComing = version?.autoexpand && (version.is_processing || !expansions?.length)
  return isComing ? t('repo.autoexpand') : t('common.none')
}
