import React from 'react'
import { getCurrentUser, refreshCurrentUserCache } from '../common/utils'
import { hasNoContent } from '../common/firstSteps'

// The signed-in person's account as the server has it, when their cached one has no content, and null until then.
// The cached one can be behind: it isn't fetched again when they create a repository.
const useEmptyAccount = user => {
  const [account, setAccount] = React.useState(null)
  const looksEmpty = hasNoContent(user) && getCurrentUser()?.username === user.username

  React.useEffect(() => {
    if(looksEmpty)
      refreshCurrentUserCache(response => setAccount(response.data))
  }, [looksEmpty, user?.username])

  return looksEmpty ? account : null
}

export default useEmptyAccount
