import React from 'react'
import APIService from '../services/APIService'
import { getCurrentUser } from '../common/utils'
import { hasNoContent } from '../common/firstSteps'

// The signed-in person's account when it has no content, and null otherwise or for anyone else. It's fetched, because
// the cached one can be older than a repository they've just created or deleted. It's kept here and not written back to the
// cache, which another tab may have updated since this request went out.
const useEmptyAccount = user => {
  const [account, setAccount] = React.useState(null)
  const isCurrentUser = Boolean(user?.username) && getCurrentUser()?.username === user.username

  React.useEffect(() => {
    if(!isCurrentUser)
      return
    let active = true
    APIService.user().get(null, null, {includeSubscribedOrgs: true, includeFollowing: true}).then(response => {
      if(active && response?.status === 200)
        setAccount(response.data)
    })
    return () => { active = false }
  }, [isCurrentUser, user?.username])

  return isCurrentUser && hasNoContent(account) ? account : null
}

export default useEmptyAccount
