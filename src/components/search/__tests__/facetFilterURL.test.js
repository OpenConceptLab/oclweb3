import test from 'node:test'
import assert from 'node:assert/strict'

import { getAppliedFacetFromQueryParam, getURLWithoutFacetFilter, parseFiltersFromQuery } from '../facetFilterURL.js'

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
  assert.equal(parseFiltersFromQuery(''), false)
  assert.equal(parseFiltersFromQuery('?q=malaria'), false)
  assert.equal(parseFiltersFromQuery(search({filters: ''})), false)
})

test('parseFiltersFromQuery parses valid JSON object filters', () => {
  const applied = parseFiltersFromQuery(
    search({filters: JSON.stringify({conceptClass: 'Diagnosis,Drug', locale: '!en'})})
  )
  assert.deepEqual(applied, {
    conceptClass: {Diagnosis: true, Drug: true},
    locale: {__exclude__: true, en: true},
  })
  assert.deepEqual(parseFiltersFromQuery(search({filters: JSON.stringify({includeRetired: true})})), {
    includeRetired: {true: true},
  })
})

test('parseFiltersFromQuery returns {} instead of throwing on malformed or non-object filters', () => {
  const badValues = ['{', 'not-json', '{"conceptClass":', '"text"', '[1,2]', 'null', '42', 'false', '{"conceptClass":123}']
  for(const filters of badValues)
    assert.deepEqual(parseFiltersFromQuery(search({filters})), {}, filters)
})

test('parseFiltersFromQuery ignores filters cut off in the middle of a percent escape', () => {
  assert.deepEqual(parseFiltersFromQuery('?q=malaria&filters=%7B%22conceptClass%2'), {})
  assert.deepEqual(parseFiltersFromQuery('?filters=%7B%22a%2'), {})
})

test('getAppliedFacetFromQueryParam converts filter values into applied facets', () => {
  assert.deepEqual(getAppliedFacetFromQueryParam({conceptClass: 'Diagnosis,Drug', locale: '!en', includeRetired: false}), {
    conceptClass: {Diagnosis: true, Drug: true},
    locale: {__exclude__: true, en: true},
    includeRetired: {false: true},
  })
})
