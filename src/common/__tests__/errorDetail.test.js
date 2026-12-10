/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from './loadComponent.js'

globalThis.window = {location: {origin: 'http://localhost:4002', pathname: '/'}}
const { getErrorBodyDetail, getErrorDetail } = loadModule('common/utils')

const MAP_SOURCE = '/orgs/CIEL/sources/CIEL/concepts/?map_source=RxNORM'
const MAP_SOURCE_REASON = "Filter property 'map_source' is not supported."

test('a body keyed by expression gives each refused expression with the reason the API gave', () => {
  assert.equal(
    getErrorBodyDetail({[MAP_SOURCE]: {filter: [MAP_SOURCE_REASON]}}),
    `${MAP_SOURCE}: ${MAP_SOURCE_REASON}`
  )
  assert.equal(
    getErrorBodyDetail({
      [MAP_SOURCE]: {filter: [MAP_SOURCE_REASON]},
      '/orgs/CIEL/sources/CIEL/concepts/?color=red': {filter: ["Filter property 'color' is not supported."]},
    }),
    `${MAP_SOURCE}: ${MAP_SOURCE_REASON}\n/orgs/CIEL/sources/CIEL/concepts/?color=red: Filter property 'color' is not supported.`
  )
})

test('a detail body gives its detail', () => {
  assert.equal(getErrorBodyDetail({detail: 'Not found.'}), 'Not found.')
  assert.equal(getErrorDetail({response: {data: {detail: 'Not found.'}}}), 'Not found.')
})

test('a body with no message gives none, so the dialog says something went wrong', () => {
  assert.equal(getErrorBodyDetail(undefined), undefined)
  assert.equal(getErrorBodyDetail('<h1>Server Error (500)</h1>'), undefined)
  assert.equal(getErrorBodyDetail({}), '')
})

test('field errors still read as their messages, without the field names', () => {
  assert.equal(getErrorBodyDetail({name: ['This field is required.'], id: ['Too long.']}), 'This field is required. Too long.')
  assert.equal(getErrorDetail({response: {data: {[MAP_SOURCE]: {filter: [MAP_SOURCE_REASON]}}}}), `${MAP_SOURCE}: ${MAP_SOURCE_REASON}`)
  assert.equal(getErrorDetail({message: 'Network Error'}), 'Network Error')
})
