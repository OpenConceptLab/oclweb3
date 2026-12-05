import isEmpty from 'lodash/isEmpty.js'
import sumBy from 'lodash/sumBy.js'

/*
 * Whether a list has nothing in it at all, for a page that says what goes there instead (Search's emptyState).
 * A keyword, a filter, a sort or a changed Retired control means a search that found nothing, which isn't that: a sort
 * goes to the search index, which can be behind the plain list.
 * 'pending' until the counts come: a list can be empty because everything in it is retired. The list keeps its table
 * and controls when they count anything, when they couldn't be fetched, and when the list itself couldn't be.
 */
export const getEmptyListState = ({ total, loading, loadingCounts, input, filters, sorted, retiredChanged, listFailed, countedTotal }) => {
  if(loading || listFailed || input || !isEmpty(filters) || sorted || retiredChanged || total !== 0)
    return null
  if(loadingCounts)
    return 'pending'
  return countedTotal === 0 ? 'empty' : null
}

// Everything the filter counts cover, active and retired. The search index can be behind the list, so something just
// retired may still count as active.
export const getCountedTotal = facets => facets ? sumBy(facets.fields?.retired, 1) : undefined
