import { isOwnRepoRoute } from '../../common/ownAnswer.js'
import { isSameRepoScope } from '../../common/repoRoute.js'

// A panel asks once per URL, as soon as it's drawn: it waits for the route's own version (Back and Forward leave the
// previous one in state until then), and never opens on an address the page is about to refuse.
export const isPanelReady = ({route, repoRoute, versionPending, expansionRequired, expansionURL}) =>
  isOwnRepoRoute(route) && !versionPending && isSameRepoScope(repoRoute, route) && (!expansionRequired || Boolean(expansionURL))
