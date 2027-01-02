import { isOwnRepoRoute } from '../../common/ownAnswer.js'
import { isSameRepo, isSameRepoScope } from '../../common/repoRoute.js'

// What the page does for the route it's on: keep what's loaded, load, or refuse an address the API would read as another.
// Nothing is kept from a refused route, so a valid one after it loads the repository in full.
export const getRouteLoad = (prevRoute, route) => {
  if(!isOwnRepoRoute(route))
    return {refused: true}
  const wasOwn = isOwnRepoRoute(prevRoute)
  return {kept: wasOwn && isSameRepoScope(prevRoute, route), sameRepo: wasOwn && isSameRepo(prevRoute, route)}
}

// Follows the page from address to address: a load that failed or was refused is dropped, so the next address loads again
export const createRouteLoads = () => {
  let held = null // the address whose repository is loaded, or loading
  return {
    go: route => {
      const load = getRouteLoad(held, route)
      held = load.refused ? null : route
      return load
    },
    drop: () => {
      held = null
    },
  }
}
