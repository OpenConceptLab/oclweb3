const isJoinedOCL = event => event?.event_type?.toLowerCase() === 'joined' && !event.referenced_object

const isEmptyList = list => Array.isArray(list) && list.length === 0

// Someone with nothing in OCL yet: no repositories, no organization, and not following anything. Their cached account
// can be behind (it isn't fetched again when they create a repository), so their own activity has to agree.
export const isNewUser = (user, ownEvents) => Boolean(user?.username) &&
  !user.sources && !user.collections && isEmptyList(user.subscribed_orgs) && isEmptyList(user.following) &&
  Array.isArray(ownEvents) && ownEvents.every(isJoinedOCL)

// What an empty home feed is waiting for: 'orgs', 'following' or 'all', or null when the feed has something to come
// from and just has no updates.
export const getEmptyFeedReason = (scope, user) => {
  const noOrgs = isEmptyList(user?.subscribed_orgs)
  const noFollowing = isEmptyList(user?.following)
  if((scope === 'orgs' && noOrgs) || (scope === 'following' && noFollowing) || (scope === 'all' && noOrgs && noFollowing))
    return scope
  return null
}
