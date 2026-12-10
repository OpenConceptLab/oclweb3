import { parseRepoPath } from './repoRoute.js'

/*eslint no-useless-escape: 0*/
const titles = siteTitle => ({
  "/users/([a-zA-Z0-9\-\.\_\@]+)": `$1 - ${siteTitle}`,
  "/users/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)": `$1 - $2 - ${siteTitle}`,
  "/orgs/([a-zA-Z0-9\-\.\_\@]+)": `$1 - ${siteTitle}`,
  "/users/([a-zA-Z0-9\-\.\_\@]+)/collections/([a-zA-Z0-9\-\.\_\@]+)": `$3 / $1 - ${siteTitle}`,
  "/orgs/([a-zA-Z0-9\-\.\_\@]+)/collections/([a-zA-Z0-9\-\.\_\@]+)": `$3 / $1 - ${siteTitle}`,
  "/users/([a-zA-Z0-9\-\.\_\@]+)/collections/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)": `$4 / $2 - ${siteTitle}`,
  "/orgs/([a-zA-Z0-9\-\.\_\@]+)/collections/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)" : `$4 / $2 - ${siteTitle}`,
  "/users/([a-zA-Z0-9\-\.\_\@]+)/sources/([a-zA-Z0-9\-\.\_\@]+)": `$3 / $1 - ${siteTitle}`,
  "/orgs/([a-zA-Z0-9\-\.\_\@]+)/sources/([a-zA-Z0-9\-\.\_\@]+)": `$3 / $1 - ${siteTitle}`,
  "/users/([a-zA-Z0-9\-\.\_\@]+)/sources/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)": `$1 - $4 / $2 - ${siteTitle}`,
  "/orgs/([a-zA-Z0-9\-\.\_\@]+)/sources/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)": `$1 - $4 / $2- ${siteTitle}`,
  "/orgs/([a-zA-Z0-9\-\.\_\@]+)/sources/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)": `$5 / $3 / $2 - ${siteTitle}`,
  "/users/([a-zA-Z0-9\-\.\_\@]+)/sources/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)":`$5 / $3 / $2 - ${siteTitle}`,
  "/orgs/([a-zA-Z0-9\-\.\_\@]+)/collections/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)" : `$5 / $3 / $2 - ${siteTitle}`,
  "/users/([a-zA-Z0-9\-\.\_\@]+)/collections/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)/([a-zA-Z0-9\-\.\_\@]+)" : `$5 / $3 / $2 - ${siteTitle}`,
  "/([a-zA-Z0-9\-\.\_\@]+)/compare": `Compare - $2 - ${siteTitle}`,
  "/imports": `Imports - ${siteTitle}`,
  "/search": `Search - ${siteTitle}`
})

const CAPITAL_WORDS = ['concepts', 'mappings', 'versions', 'details', 'history', 'sources', 'collections', 'orgs', 'references', 'about']

const capitalize = word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()

// A concept's or a mapping's own page: /:ownerType/:owner/:repoType/:repo[/:version][/expansions/:expansion]/:tab/:id[/:resourceVersion]
const getResourceTitle = (pathname, siteTitle) => {
  const route = parseRepoPath(pathname)
  if(!['users', 'orgs'].includes(route.ownerType) || !['sources', 'collections'].includes(route.repoType))
    return
  if(!['concepts', 'mappings'].includes(route.tab) || !route.resource)
    return
  const segments = (pathname || '').split('/').filter(Boolean)
  const expected = 6 + (route.version ? 1 : 0) + (route.expansion ? 2 : 0) + (route.resourceVersion ? 1 : 0)
  if(segments.length !== expected)
    return
  const repo = [route.owner, route.repo, route.version].filter(Boolean).join(' / ')
  return `${route.resource} - ${repo} - ${siteTitle}`
}

// The title of the page at pathname, or undefined when no address pattern names it.
// rawPathname is the browser's own, still encoded, which parseRepoPath decodes once.
export const getDocumentTitle = (pathname, siteTitle, rawPathname = pathname) => {
  const resourceTitle = getResourceTitle(rawPathname, siteTitle)
  if(resourceTitle)
    return resourceTitle

  // Every pattern is tried in turn and the last one that matches wins
  let documentTitle
  Object.entries(titles(siteTitle)).forEach(([routeName, title]) => {
    if(new RegExp(routeName).test(pathname)) {
      const keywords = pathname.split("/").filter(ele => ele).reverse()
      keywords.forEach((keyword, index) => {
        if(CAPITAL_WORDS.includes(keyword))
          keyword = capitalize(keyword)
        title = title.replace(`$${index+1}`, keyword)
      })
      documentTitle = title
    }
  })
  return documentTitle
}
