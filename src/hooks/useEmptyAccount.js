import React from 'react'
import { getCurrentUser, refreshCurrentUserCache } from '../common/utils'
import { hasNoContent } from '../common/firstSteps'

// The signed-in person's account when it has no content, and null otherwise or for anyone else. It's fetched, because
// the cached one isn't updated when they create or delete a repository.
const useEmptyAccount = user => {
  const [account, setAccount] = React.useState(null)
  const isCurrentUser = Boolean(user?.username) && getCurrentUser()?.username === user.username

  React.useEffect(() => {
    if(isCurrentUser)
      refreshCurrentUserCache(response => setAccount(response.data))
  }, [isCurrentUser, user?.username])

  return isCurrentUser && hasNoContent(account) ? account : null
}

export default useEmptyAccount
