import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const { getAddToCollectionExpressions, getExpressionLabel } = loadModule('components/common/addToCollectionExpressions')

const SOURCE = '/orgs/MSF/sources/MSF/'
const MAPPING = {
  url: `${SOURCE}mappings/19748/`,
  from_concept_url: `${SOURCE}concepts/3724/`,
  to_concept_url: `${SOURCE}concepts/8725/`,
}

test('concepts are added by their URLs without a version', () => {
  assert.deepEqual(
    getAddToCollectionExpressions([{url: `${SOURCE}concepts/3724/123/`}, {url: `${SOURCE}concepts/8725/`}]),
    [`${SOURCE}concepts/3724/`, `${SOURCE}concepts/8725/`]
  )
})

test('a mapping is added alone unless its From or To concept is asked for', () => {
  assert.deepEqual(getAddToCollectionExpressions([MAPPING]), [MAPPING.url])
  assert.deepEqual(getAddToCollectionExpressions([MAPPING], {fromConcepts: true}), [MAPPING.url, MAPPING.from_concept_url])
  assert.deepEqual(getAddToCollectionExpressions([MAPPING], {toConcepts: true}), [MAPPING.url, MAPPING.to_concept_url])
})

test('concepts shared by several mappings are added once, and a target outside OCL adds nothing', () => {
  const other = {url: `${SOURCE}mappings/19749/`, from_concept_url: MAPPING.from_concept_url, to_concept_url: null}
  assert.deepEqual(
    getAddToCollectionExpressions([MAPPING, other], {fromConcepts: true, toConcepts: true}),
    [MAPPING.url, MAPPING.from_concept_url, MAPPING.to_concept_url, other.url]
  )
})

test('a result row is named by its concept or mapping ID', () => {
  assert.equal(getExpressionLabel(`${SOURCE}concepts/3724/`), '3724')
  assert.equal(getExpressionLabel(`${SOURCE}mappings/19748/`), '19748')
  assert.equal(getExpressionLabel(SOURCE), SOURCE)
})
