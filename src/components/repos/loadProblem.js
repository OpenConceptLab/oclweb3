// Why a repository, or the version its address names, isn't shown. A version that doesn't exist and one this person may not
// see are the same answer here, so the page gives neither away. Anything else (a server error, no connection) may pass.
export const UNAVAILABLE = 'unavailable'
export const FAILED = 'failed'

const getStatus = response => response?.status || response?.response?.status
const getRepo = response => (getStatus(response) === 200 && response.data?.url) ? response.data : null

export const getLoadProblem = status => [200, 401, 403, 404].includes(status) ? UNAVAILABLE : FAILED

// HEAD is the repository itself, so an address that names it asks for no version
export const asksForVersion = route => Boolean(route.version) && route.version !== 'HEAD'

// An address can hold anything, so only what could be an id is shown as one
const toId = segment => {
  let id = ''
  try {
    id = decodeURIComponent(segment)
  } catch {
    return ''
  }
  return /^[a-zA-Z0-9\-._@+]+$/.test(id) ? id : ''
}

export const getAskedVersion = route => toId(route.version)

// What the address asks for, as a version is written elsewhere: the repository's id with it ("LOINC 2.82")
export const getAskedName = route => {
  const ids = asksForVersion(route) ? [toId(route.repo), getAskedVersion(route)] : [toId(route.repo)]
  return ids.every(Boolean) ? ids.join(' ') : ''
}

// What to show for a version with a problem, from the answer for its repository. A repository that this person can open also
// opens without a version. One they can't (null) decides the problem: nothing in it opens, whatever the version's own answer.
export const getVersionNotShown = ({ problem, repoResponse }) => {
  const repo = getRepo(repoResponse)
  return {repo, problem: repo ? problem : getLoadProblem(getStatus(repoResponse))}
}
