const isEmptyList = list => Array.isArray(list) && list.length === 0

// No repositories of their own, private ones included, and no organization
export const hasNoContent = account => Boolean(account?.username) &&
  !account.sources && !account.collections && isEmptyList(account.subscribed_orgs)

// Nothing in OCL yet, and nothing followed
export const isNewAccount = account => hasNoContent(account) && isEmptyList(account.following)

// What an empty home feed is waiting for: 'orgs', 'following' or 'all'. Null when the feed has something to come from
// and just has no updates, and for anyone who already has content.
// The home page's coach mark on the search box shows a new account once: closing it, or following it, is remembered in
// this browser for that account
const searchCoachMarkKey = username => `ocl.search_coach_mark_closed.${username}`
export const showsSearchCoachMark = (storage, account) => isNewAccount(account) && !storage.getItem(searchCoachMarkKey(account.username))
export const closeSearchCoachMark = (storage, username) => storage.setItem(searchCoachMarkKey(username), 'true')

const FEED_CHECKS = new Map([['orgs', hasNoContent], ['following', isNewAccount], ['all', isNewAccount]])
export const getEmptyFeedReason = (scope, account) => FEED_CHECKS.get(scope)?.(account) ? scope : null
