import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import lodash from 'lodash'

import * as facetFilterURL from '../facetFilterURL.js'

const source = readFileSync(new URL('../Search.jsx', import.meta.url), 'utf8') // eslint-disable-line spellcheck/spell-checker

// Search declares these inside the component; run the actual declarations without rendering it.
const declaration = name => {
  const start = source.indexOf(`  const ${name} = `)
  assert.notEqual(start, -1, `${name} is declared in Search`)
  const end = source.indexOf('\n  }\n', start)
  assert.notEqual(end, -1, `${name} has an end`)
  return source.slice(start, end + 4)
}

const readFilters = (filters, resource = 'concepts') => {
  const search = filters === undefined ? '?q=malaria' : '?filters=' + encodeURIComponent(filters)
  const window = {location: {search}}
  const context = {
    window, resource, URLSearchParams,
    forEach: lodash.forEach, isBoolean: lodash.isBoolean,
    EXCLUDE_FILTER_KEY: '__exclude__',
    ...facetFilterURL,
  }
  return runInNewContext(
    `${declaration('getAppliedFacetFromQueryParam')}
${declaration('getFiltersFromQueryParams')}
getFiltersFromQueryParams()`,
    context
  )
}
const plain = value => value && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value

test('Search ignores malformed filters query parameters', () => {
  for(const filters of ['{', 'not-json', '{"conceptClass":'])
    assert.deepEqual(plain(readFilters(filters)), {}, filters)
})

test('Search ignores filters query parameters that are not JSON objects', () => {
  for(const filters of ['"text"', '[1,2]', 'null', '42', 'false', '{"conceptClass":123}'])
    assert.deepEqual(plain(readFilters(filters)), {}, filters)
})

test('Search preserves missing, valid and reference filters', () => {
  assert.equal(readFilters(undefined), false)
  assert.equal(readFilters(''), false)
  assert.deepEqual(plain(readFilters(JSON.stringify({conceptClass: 'Diagnosis,Drug', locale: '!en'}))), {
    conceptClass: {Diagnosis: true, Drug: true},
    locale: {__exclude__: true, en: true},
  })
  assert.deepEqual(plain(readFilters('not-json', 'references')), {})
})
