import test from 'node:test'
import assert from 'node:assert/strict'

import { getURLWithoutFacetFilter, parseFiltersFromQuery } from '../facetFilterURL.js'

const PATH = '/orgs/CIEL/sources/CIEL/v2026-10-23/concepts/'
const search = params => '?' + new URLSearchParams(params).toString()
const filtersOf = url => JSON.parse(new URL(url, 'https://x').searchParams.get('filters'))

test("removing the chip's filter keeps the other filters and the search term, from the first page", () => {
  const url = getURLWithoutFacetFilter(PATH, search({q: 'malaria', filters: JSON.stringify({conceptClass: 'Diagnosis', locale: ['en']}), page: '3'}), 'conceptClass')
  const params = new URL(url, 'https://x').searchParams
  assert.ok(url.startsWith(PATH + '?'))
  assert.equal(params.get('q'), 'malaria')
  assert.deepEqual(filtersOf(url), {locale: ['en']})
  assert.equal(params.has('page'), false)
})

test('the filters param goes when it held only that filter', () => {
  assert.equal(getURLWithoutFacetFilter(PATH, search({filters: JSON.stringify({mapType: 'SAME-AS'})}), 'mapType'), PATH)
  assert.equal(getURLWithoutFacetFilter('/search/', search({type: 'concepts', filters: JSON.stringify({conceptClass: 'Drug'})}), 'conceptClass'), '/search/?type=concepts')
})

test('nothing to change when the URL has no such filter', () => {
  // A Class picked in Searchlight with no value committed yet
  assert.equal(getURLWithoutFacetFilter(PATH, search({filters: JSON.stringify({locale: ['en']})}), 'conceptClass'), null)
  assert.equal(getURLWithoutFacetFilter(PATH, '', 'conceptClass'), null)
  // An Organization, Repository or User chip isn't a URL filter
  assert.equal(getURLWithoutFacetFilter(PATH, search({filters: JSON.stringify({conceptClass: 'Drug'})}), undefined), null)
  assert.equal(getURLWithoutFacetFilter(PATH, '?filters=not-json', 'conceptClass'), null)
})

test('parseFiltersFromQuery returns false when no filters param is present', () => {
  assert.equal(parseFiltersFromQuery('', v => v), false)
  assert.equal(parseFiltersFromQuery('?q=malaria', v => v), false)
})

test('parseFiltersFromQuery parses valid JSON object filters', () => {
  const applied = parseFiltersFromQuery(
    search({filters: JSON.stringify({conceptClass: 'Diagnosis'})}),
    filters => ({...filters, applied: true})
  )
  assert.deepEqual(applied, {conceptClass: 'Diagnosis', applied: true})
})

test('parseFiltersFromQuery returns {} instead of throwing on malformed or non-object filters', () => {
  assert.deepEqual(parseFiltersFromQuery('?filters=%7B', v => v), {})
  assert.deepEqual(parseFiltersFromQuery('?filters=not-json', v => v), {})
  assert.deepEqual(parseFiltersFromQuery('?filters="text"', v => v), {})
  assert.deepEqual(parseFiltersFromQuery('?filters=[1,2]', v => v), {})
  assert.deepEqual(parseFiltersFromQuery('?filters=null', v => v), {})
  assert.deepEqual(
    parseFiltersFromQuery(search({filters: JSON.stringify({conceptClass: 123})}), () => { throw new TypeError('bad value') }),
    {}
  )
})
