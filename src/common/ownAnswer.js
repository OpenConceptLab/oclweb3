import { buildRepoApiUrl } from './repoRoute.js'

// What the API answers after a repository's address in place of one of its versions
const REPO_API_PATHS = {
  sources: [
    'atom', 'client-configs', 'concepts', 'extras', 'filters', 'hierarchy', 'logo', 'mapped-sources', 'mappings',
    'properties', 'summary', 'versions'
  ],
  collections: ['client-configs', 'concepts', 'expansions', 'extras', 'logo', 'mappings', 'references', 'summary', 'versions'],
}

const RESOURCE_API_PATHS = [
  '$cascade', '$clone', 'cascade', 'children', 'collection-versions', 'descriptions', 'extras', 'mappings', 'names',
  'parents', 'reactivate', 'summary', 'versions'
]

const REPO_TYPES = {
  sources: ['Source', 'Source Version'],
  collections: ['Collection', 'Collection Version'],
}

// As the API decodes an address: an escape that can't be read stays, and doesn't keep the others from being read
const decode = value => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value.replace(/%([0-7][0-9a-f])/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
  }
}

const decodeFully = value => {
  const decoded = decode(value)
  return decoded === value ? value : decodeFully(decoded)
}

const toURLParts = url => url.split('/').map(part => decodeFully(part).toLowerCase())

// The API encodes a version's id in its address, once more than the page's own address does
const sameURL = (url, expected) => {
  if(typeof url !== 'string')
    return false
  const parts = toURLParts(url)
  const expectedParts = toURLParts(expected)
  return parts.length === expectedParts.length && parts.every((part, index) => part === expectedParts[index])
}

const isPathPart = part => Boolean(part) && !/[/\\]/.test(part) && part !== '.' && part !== '..'

const hasControlChar = value => [...value].some(char => char < ' ')

// An id goes into a request as it is: a ? or # would end the path there, and a browser drops a tab or a line break
export const isOnePathPart = id => {
  const part = `${id ?? ''}`
  return isPathPart(part) && isPathPart(decode(part)) && !/[?#]/.test(part) && !hasControlChar(part)
}

const isVersionPart = (repoType, part) => isOnePathPart(part) && !REPO_API_PATHS[repoType].includes(decode(part))

export const isOwnRepoRoute = route => Boolean(REPO_TYPES[route?.repoType]) &&
  ['owner', 'repo'].every(key => isOnePathPart(route[key])) &&
  (!route.version || isVersionPart(route.repoType, route.version)) &&
  ['expansion', 'resource', 'resourceVersion'].every(key => !route[key] || isPathPart(route[key])) &&
  !RESOURCE_API_PATHS.includes(route.resourceVersion)

const isRepoType = (route, data) => Boolean(REPO_TYPES[route?.repoType]?.includes(data?.type))

const isHEAD = version => !version || version === 'HEAD'

const isVersionURL = (route, url, version) => isPathPart(decodeFully(`${version}`)) && sameURL(url, buildRepoApiUrl({...route, version}))

export const isOwnRepo = (route, repo) => {
  if(!isOwnRepoRoute(route) || !isRepoType(route, repo) || !sameURL(repo.url, buildRepoApiUrl({...route, version: ''})))
    return false
  if(isHEAD(route.version))
    return isHEAD(repo.version)
  const version = route.version === 'latest' ? repo.version : route.version
  return !isHEAD(version) && isVersionURL(route, repo.version_url, version)
}

// A version is written to at the address the API gave it: its id as it's shown can lead to another version
export const getOwnRepoWriteURL = (route, target) => {
  if(!isOwnRepoRoute(route) || !isRepoType(route, target))
    return null
  if(isHEAD(target.version)) {
    const url = buildRepoApiUrl({...route, version: ''})
    const isOwnVersionURL = !target.version_url || [url, `${url}HEAD/`].some(own => sameURL(target.version_url, own))
    return sameURL(target.url, url) && isOwnVersionURL ? url : null
  }
  const part = `${target.version_url ?? ''}`.split('/')[5]
  if(!isVersionPart(route.repoType, part) || ['HEAD', 'latest'].includes(decode(part)))
    return null
  return isVersionURL(route, target.version_url, target.version) ? buildRepoApiUrl({...route, version: part}) : null
}

// The address a version's exports, expansions and indexes are under: HEAD's ends in HEAD/
export const getOwnVersionURL = (route, version) => {
  const url = getOwnRepoWriteURL(route, version)
  return url && isHEAD(version.version) ? `${url}HEAD/` : url
}

// The same for an expansion of one of the repository's versions
export const getOwnExpansionWriteURL = (route, version, expansion) => {
  const versionURL = getOwnVersionURL(route, version)
  const part = `${expansion?.url ?? ''}`.split('/')[7]
  if(!versionURL || !isOnePathPart(part) || decodeFully(part) !== decodeFully(`${expansion.mnemonic}`))
    return null
  const url = `${versionURL}expansions/${part}/`
  return sameURL(expansion.url, url) ? url : null
}

export const isOwnOrg = (id, org) => isOnePathPart(id) && org?.type === 'Organization' && sameURL(org.url, `/orgs/${id}/`)

export const isOwnUser = (id, user) => isOnePathPart(id) && user?.type === 'User' && sameURL(user.url, `/users/${id}/`)
