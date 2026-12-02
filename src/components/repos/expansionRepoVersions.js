const EXPLICIT_RELATIONS = ['explicit_source_versions', 'explicit_collection_versions']
const EVALUATED_RELATIONS = ['evaluated_source_versions', 'evaluated_collection_versions']

const getKey = version => version?.version_url || version?.url || `${version?.owner}/${version?.short_code}/${version?.version}`

// An expansion's repo versions in one list, each marked explicit, evaluated or both. The API locks a
// collection version's references to the versions its default expansion evaluated
export const getExpansionRepoVersions = expansion => {
  const versions = new Map()
  const add = (relations, flag) => relations.forEach(relation => (expansion?.[relation] || []).forEach(version => {
    if(!version) return
    const key = getKey(version)
    const item = versions.get(key) || {key, version, explicit: false, evaluated: false, locked: false}
    item[flag] = true
    versions.set(key, item)
  }))
  add(EXPLICIT_RELATIONS, 'explicit')
  add(EVALUATED_RELATIONS, 'evaluated')
  const isDefault = Boolean(expansion?.default)
  return [...versions.values()]
    .map(item => ({...item, locked: isDefault && item.evaluated}))
    .sort((a, b) => (b.explicit - a.explicit) || (b.locked - a.locked) || compareNames(a.version, b.version))
}

const compareNames = (a, b) =>
  String(a.short_code || a.id || '').localeCompare(String(b.short_code || b.id || '')) ||
  String(a.owner || '').localeCompare(String(b.owner || '')) ||
  String(a.version || '').localeCompare(String(b.version || ''))

const REPO_TYPES = {sources: 'Source', collections: 'Collection'}

// A chip-ready repo from its URL: /<orgs|users>/<owner>/<sources|collections>/<short_code>/[<version>/]
export const getRepoFromURL = (url, version) => {
  const parts = (url || '').split('/').filter(Boolean)
  const type = REPO_TYPES[parts[2]]
  if(parts.length < 4 || !type) return null
  const repoURL = `/${parts.slice(0, 4).join('/')}/`
  const repoVersion = parts[4] || version
  return {
    url: repoURL,
    owner: parts[1],
    owner_type: parts[0] === 'orgs' ? 'Organization' : 'User',
    short_code: parts[3],
    id: parts[3],
    ...(repoVersion ? {version: repoVersion, version_url: parts[4] ? url : repoURL, type: `${type} Version`} : {type}),
  }
}
