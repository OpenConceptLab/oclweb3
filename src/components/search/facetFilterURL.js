import forEach from 'lodash/forEach.js'
import isBoolean from 'lodash/isBoolean.js'

import { EXCLUDE_FILTER_KEY } from './retiredControl.js'

// A Searchlight Class/Map Type chip is derived from the URL's `filters` (see SearchInput), so
// removing the chip has to take its filter out of the URL too, or the list stays filtered with no
// chip showing and a reload brings the chip back. Other filters (e.g. a repo's default filters)
// and the search term stay; paging starts over. Returns null when the URL has no such filter: an
// Organization/Repository/User chip, or a Class/Map Type picked with no value committed yet.
export const getURLWithoutFacetFilter = (pathname, search, facetField) => {
  if(!facetField)
    return null
  const queryParams = new URLSearchParams(search)
  let filters = {}
  try {
    filters = JSON.parse(queryParams.get('filters') || '{}')
  } catch(e) {
    return null
  }
  if(filters?.[facetField] === undefined)
    return null

  delete filters[facetField]
  if(Object.keys(filters).length)
    queryParams.set('filters', JSON.stringify(filters))
  else
    queryParams.delete('filters')
  queryParams.delete('page')
  const query = queryParams.toString()
  return query ? `${pathname}?${query}` : pathname
}

export const getAppliedFacetFromQueryParam = filters => {
  const applied = {}
  forEach(filters, (value, field) => {
    applied[field] = {}
    if(isBoolean(value)) {
      applied[field][value.toString()] = true
    } else {
      let _value = value
      if(typeof _value === 'string' && _value.startsWith('!')) {
        applied[field][EXCLUDE_FILTER_KEY] = true
        _value = _value.slice(1)
      }
      forEach(_value.split(','), val => applied[field][val] = true)
    }
  })
  return applied
}

// Parses the URL's `filters` query parameter into applied facets. Returns false when no `filters`
// parameter is present (so repository default filters still apply), and {} when the parameter is
// malformed JSON, not a plain object, or has values `getAppliedFacetFromQueryParam` cannot apply.
export const parseFiltersFromQuery = (search) => {
  const raw = new URLSearchParams(search || '').get('filters')
  if(!raw)
    return false
  try {
    const parsed = JSON.parse(raw)
    if(!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
      return {}
    return getAppliedFacetFromQueryParam(parsed)
  } catch {
    return {}
  }
}
