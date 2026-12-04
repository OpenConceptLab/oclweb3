// True when the API has no such version, so the repository's plain address is shown instead. An address that needs an
// account stays as it is, for signing in to come back to: for a visitor that's a 401, and while a token that was turned
// down is being renewed there's no answer at all.
export const isVersionMissing = (route, response) => {
  if(!route.version || !response || response.response?.status === 401)
    return false
  return response.status !== 200 || !response.data?.url
}
