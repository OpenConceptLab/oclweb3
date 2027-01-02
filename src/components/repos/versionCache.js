// The versions of a repo its page has read, by the route's version. No version in the route is HEAD.
export const versionCacheKey = version => version || 'HEAD'

// After a change to HEAD, such as its default expansion, the copy read earlier is behind, whichever version the page is on
export const dropCachedHead = cache => { delete cache[versionCacheKey('HEAD')] }
