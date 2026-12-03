import isEmpty from 'lodash/isEmpty.js'

/*
 * Whether a list has nothing in it at all, for a page that says what goes there instead (Search's emptyState).
 * A keyword, a filter or a changed Retired control means a search that found nothing, which isn't that.
 * 'pending' until the counts come: a list can be empty because everything in it is retired. When they couldn't be
 * fetched, nobody knows, so the list keeps its table and controls.
 */
export const getEmptyListState = ({ total, loading, loadingCounts, input, filters, retiredChanged, hasCounts, retiredCount }) => {
  if(loading || input || !isEmpty(filters) || retiredChanged || total !== 0)
    return null
  if(loadingCounts)
    return 'pending'
  return hasCounts && !retiredCount ? 'empty' : null
}
