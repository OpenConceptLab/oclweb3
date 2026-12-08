// The path a reference made in Add References starts from: the repository's, the pinned version's if one is pinned,
// then the resource type's. A reference that isn't pinned names no version, so the repository's versions don't change it
export const getReferenceBasePath = ({ seedUrl, pinVersion, version, resourceType }) => {
  if (!seedUrl) return ''
  const base = seedUrl.replace(/\/$/, '') + '/'
  return base + (pinVersion && version ? version + '/' : '') + resourceType + '/'
}

// What Expression mode puts in its field when its inputs change: the path, only if it isn't the one put there last, so an
// answer that leaves the path as it is (a repository's versions, while none is pinned) keeps what was typed. null: keep
export const getExpressionToSeed = (seededPath, path) => (path === seededPath ? null : path)
