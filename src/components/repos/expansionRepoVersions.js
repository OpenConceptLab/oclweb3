const EXPLICIT_RELATIONS = ['explicit_source_versions', 'explicit_collection_versions']
const EVALUATED_RELATIONS = ['evaluated_source_versions', 'evaluated_collection_versions']

const getKey = version => version?.version_url || version?.url || `${version?.owner}/${version?.short_code}/${version?.version}`

const isCollection = version => (version?.url || version?.version_url || '').includes('/collections/')

const isHeadExpansion = expansion => expansion?.collection_version === 'HEAD' || (expansion?.url || '').includes('/HEAD/expansions/')

const withoutSlash = url => url.replace(/\/+$/, '')

// The system-version parameter's entries, which a rebuild resolves to again
const getNamedSystemVersions = expansion => {
  const value = expansion?.parameters?.['system-version']
  const entries = Array.isArray(value) ? value : String(value || '').split(',')
  return new Set(entries.map(entry => withoutSlash(String(entry).trim())).filter(Boolean))
}

// Named as {repo URL|version}, as the version's URL, or as {canonical URL|version} when one listed repo has that URL
const isNamed = (version, named, items) => {
  if(isCollection(version)) return false
  const { url, canonical_url, version_url } = version
  if(version_url && named.has(withoutSlash(version_url))) return true
  if(url && (named.has(`${url}|${version.version}`) || named.has(`${withoutSlash(url)}|${version.version}`))) return true
  return Boolean(canonical_url) && named.has(`${canonical_url}|${version.version}`) &&
    items.every(item => item.version.canonical_url !== canonical_url || item.version.url === url)
}

// Only the newest evaluated version of a repo locks it, when the lists hold more than one
const getNewestByRepo = items => {
  const newest = {}
  items.filter(item => item.evaluated).forEach(item => {
    const current = newest[item.version.url]
    if(!current || new Date(item.version.created_at || 0) > new Date(current.version.created_at || 0))
      newest[item.version.url] = item
  })
  return newest
}

// 'kept' when a rebuild keeps the version, 'until_rebuild' when it's HEAD's lock, else null: a rebuild decides again,
// and only HEAD takes new references
const getLock = (item, items, expansion, named, newest, lockingOn) => {
  if(isNamed(item.version, named, items)) return 'kept'
  const isNewest = newest[item.version.url] === item
  if(expansion?.built_with === 'lock') return isNewest && isCollection(item.version) ? 'kept' : null
  const isHeadLock = lockingOn && expansion?.default && isHeadExpansion(expansion) && isNewest
  return isHeadLock ? 'until_rebuild' : null
}

// An expansion's repo versions in one list, each marked explicit, evaluated or both, with its lock. lockingOn is the
// server's EXPANSION_LOCKED_REPO_VERSION_TOGGLE
export const getExpansionRepoVersions = (expansion, lockingOn = false) => {
  const versions = new Map()
  const add = (relations, flag) => relations.forEach(relation => (expansion?.[relation] || []).forEach(version => {
    if(!version) return
    const key = getKey(version)
    const item = versions.get(key) || {key, version, explicit: false, evaluated: false}
    item[flag] = true
    versions.set(key, item)
  }))
  add(EXPLICIT_RELATIONS, 'explicit')
  add(EVALUATED_RELATIONS, 'evaluated')
  const items = [...versions.values()]
  const named = getNamedSystemVersions(expansion)
  const newest = getNewestByRepo(items)
  return items
    .map(item => ({...item, lock: getLock(item, items, expansion, named, newest, lockingOn)}))
    .sort((a, b) => (b.explicit - a.explicit) || (Boolean(b.lock) - Boolean(a.lock)) || compareNames(a.version, b.version))
}

// The {version, lock} a reference to the repo resolves to when it names no version, or undefined when the expansion
// holds no lock for it. What system-version names comes before what was evaluated
export const getLockedRepoVersion = (expansion, repo, lockingOn = false) => {
  const items = getExpansionRepoVersions(expansion, lockingOn).filter(item => item.lock && item.version.url === repo?.url)
  return items.find(item => item.lock === 'kept') || items[0]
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

// A repo version's kind, in OCL's words: 'explicit' (a reference names it), 'evaluated' (unversioned references resolved
// to it, and version locking keeps them there: the locked repo version), or 'both'
export const getRepoVersionKind = item => {
  if(item?.explicit && item?.evaluated) return 'both'
  return item?.explicit ? 'explicit' : 'evaluated'
}
