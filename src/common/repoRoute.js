const RESERVED_ROUTE_KEYWORDS = [
  'concepts', 'mappings', 'repos', 'members', 'versions', 'expansions', 'users', 'orgs',
  'references', 'about', 'summary'
]

export const REPO_TABS = ['concepts', 'mappings', 'versions', 'summary', 'about', 'references']

export const RESOURCE_TABS = ['concepts', 'mappings', 'references']

// A concept or mapping can be opened at an exact version of its own
const VERSIONED_RESOURCE_TABS = ['concepts', 'mappings']

const TAB_PATTERN = REPO_TABS.join('|')
const VERSIONED_RESOURCE = `:tab(${VERSIONED_RESOURCE_TABS.join('|')})/:resource/:resourceVersion`
const OWNER_PREFIX = '/:ownerType(users|orgs)/:owner/:repoType(sources|collections)/:repo'

export const REPO_ROUTE_PATHS = [
  OWNER_PREFIX,
  `${OWNER_PREFIX}/:repoVersion`,
  `${OWNER_PREFIX}/expansions/:expansion/:tab(${TAB_PATTERN})/:resource?`,
  `${OWNER_PREFIX}/:repoVersion/expansions/:expansion/:tab(${TAB_PATTERN})/:resource?`,
  `${OWNER_PREFIX}/:tab(${TAB_PATTERN})/:resource?`,
  `${OWNER_PREFIX}/:repoVersion/:tab(${TAB_PATTERN})/:resource?`,
  `${OWNER_PREFIX}/expansions/:expansion/${VERSIONED_RESOURCE}`,
  `${OWNER_PREFIX}/:repoVersion/expansions/:expansion/${VERSIONED_RESOURCE}`,
  `${OWNER_PREFIX}/${VERSIONED_RESOURCE}`,
  `${OWNER_PREFIX}/:repoVersion/${VERSIONED_RESOURCE}`,
]

const decode = value => {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

// pathname is the browser's own: the router's is decoded already, which makes the IDs "a b" and "a%20b" the same
export const parseRepoPath = pathname => {
  const segments = (pathname || '').split('/').filter(Boolean).map(decode)
  const [ownerType, owner, repoType, repo, ...rest] = segments
  const route = {
    ownerType: ownerType || '',
    owner: owner || '',
    repoType: repoType || '',
    repo: repo || '',
    version: '',
    expansion: '',
    tab: '',
    resource: '',
    resourceVersion: '',
  }

  let index = 0
  if(rest[index] && !RESERVED_ROUTE_KEYWORDS.includes(rest[index])) {
    route.version = rest[index]
    index += 1
  }
  if(rest[index] === 'expansions' && rest[index + 1]) {
    route.expansion = rest[index + 1]
    index += 2
  }
  if(rest[index] && REPO_TABS.includes(rest[index])) {
    route.tab = rest[index]
    index += 1
  }
  if(rest[index]) {
    route.resource = rest[index]
    if(rest[index + 1] && VERSIONED_RESOURCE_TABS.includes(route.tab))
      route.resourceVersion = rest[index + 1]
  }

  return route
}

export const buildRepoPath = (route, overrides = {}) => {
  // Another item, or none, isn't at the exact version the open one is at
  const merged = {...route, ...('resource' in overrides ? {resourceVersion: ''} : {}), ...overrides}
  const segments = [merged.ownerType, merged.owner, merged.repoType, merged.repo]
  if(merged.version)
    segments.push(merged.version)
  if(merged.expansion)
    segments.push('expansions', encodeURIComponent(merged.expansion))
  if(merged.tab)
    segments.push(merged.tab)
  if(merged.tab && merged.resource)
    segments.push(encodeURIComponent(merged.resource))
  if(merged.resource && merged.resourceVersion && VERSIONED_RESOURCE_TABS.includes(merged.tab))
    segments.push(encodeURIComponent(merged.resourceVersion))

  return '/' + segments.filter(Boolean).join('/')
}

export const toHeadPath = (path, overrides) =>
  buildRepoPath({...parseRepoPath(path), version: 'HEAD', expansion: '', resource: '', ...overrides})

export const toScopedItemPath = (url, route) => {
  if(route?.version !== 'HEAD' || !url)
    return url
  const parts = url.split('/')
  if(parts.length < 7 || parts[5] === 'HEAD')
    return url
  return [...parts.slice(0, 5), 'HEAD', ...parts.slice(5)].join('/')
}

// The router decodes a path given to it once, which would change an encoded % in an ID
export const toHistoryPath = pathname => pathname.replaceAll('%25', '%2525')

export const buildRepoApiUrl = route => {
  const segments = [route.ownerType, route.owner, route.repoType, route.repo]
  if(route.version)
    segments.push(route.version)

  return '/' + segments.filter(Boolean).join('/') + '/'
}

// A repository's identity, ignoring version/expansion/tab/resource -- e.g. /orgs/CIEL/sources/CIEL/
export const getRepoKey = pathname => buildRepoApiUrl({...parseRepoPath(pathname), version: ''})

export const isSameRepo = (prev, next) => Boolean(prev) && Boolean(next) &&
  prev.ownerType === next.ownerType &&
  prev.owner === next.owner &&
  prev.repoType === next.repoType &&
  prev.repo === next.repo

export const isSameRepoScope = (prev, next) => isSameRepo(prev, next) && prev.version === next.version

export const hasResourcePanel = route => Boolean(route?.resource) && RESOURCE_TABS.includes(route?.tab)

// The source of the open item, for an ID that several sources of a collection share
export const getSourceURI = search => new URLSearchParams(search || '').get('uri') || ''

export const withSourceURI = (search, uri) => {
  const params = (search || '').replace(/^\?/, '').split('&').filter(param => param && !param.startsWith('uri='))
  if(uri)
    params.push(`uri=${uri}`)
  return params.length ? `?${params.join('&')}` : ''
}
