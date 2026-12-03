// Why a repository, or the version its address names, isn't shown. A version that doesn't exist and one this person may not
// see are the same answer here, so the page gives neither away. Anything else (a server error, no connection) may pass.
export const UNAVAILABLE = 'unavailable'
export const FAILED = 'failed'

const getStatus = response => response?.status || response?.response?.status
const getRepo = response => (getStatus(response) === 200 && response.data?.url) ? response.data : null

export const getLoadProblem = status => [200, 401, 403, 404].includes(status) ? UNAVAILABLE : FAILED

// HEAD is the repository itself, so an address that names it asks for no version
export const asksForVersion = route => Boolean(route.version) && route.version !== 'HEAD'

// The version the address names, to show as text. An address can hold anything, so only what could be a version's id is.
export const getAskedVersion = route => {
  let name = ''
  try {
    name = decodeURIComponent(route.version)
  } catch {
    return ''
  }
  return /^[a-zA-Z0-9\-._@+]+$/.test(name) ? name : ''
}

// What to show for a version with a problem, from the answers for its repository and that repository's latest release:
// {status} when the repository itself is refused, which has its own page, or else {problem, repo, latestRelease}, where a
// repository with no latest release this person can open has null.
export const getVersionNotShown = ({ problem, repoResponse, latestResponse }) => {
  const repo = getRepo(repoResponse)
  const repoStatus = getStatus(repoResponse)
  if(!repo && getLoadProblem(repoStatus) === UNAVAILABLE)
    return {status: repoStatus === 200 ? 404 : repoStatus}
  const latest = getRepo(latestResponse)
  const offers = repo && problem === UNAVAILABLE && (latest || getLoadProblem(getStatus(latestResponse)) === UNAVAILABLE)
  return {problem: offers ? UNAVAILABLE : FAILED, repo, latestRelease: (offers && latest?.version) || null}
}
