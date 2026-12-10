/* eslint-disable spellcheck/spell-checker */
import test from 'node:test'
import assert from 'node:assert/strict'

import { filterSeedOptions } from '../seedOptions.js'

const CIEL = { id: 'CIEL', short_code: 'CIEL', name: 'CIEL', owner: 'CIEL', canonical_url: 'https://CIELterminology.org' }
const MEDX = { id: 'CIEL', short_code: 'CIEL', name: 'CIEL', owner: 'medx', canonical_url: null }
const LOINC = { id: 'LOINC', short_code: 'LOINC', name: 'LOINC', owner: 'Regenstrief', canonical_url: 'http://loinc.org' }
const filter = inputValue => filterSeedOptions([CIEL, MEDX, LOINC], { inputValue })

test('the canonical URL counts, so its host finds the repository', () => {
  assert.deepEqual(filter('CIELterminology'), [CIEL])
  assert.deepEqual(filter('loinc.org'), [LOINC])
})

test('name, id, short code and owner still count, ignoring case, in the order the search gave', () => {
  assert.deepEqual(filter('ciel'), [CIEL, MEDX])
  assert.deepEqual(filter('medx'), [MEDX])
  assert.deepEqual(filter('regenstrief'), [LOINC])
  assert.deepEqual(filter(''), [CIEL, MEDX, LOINC])
  assert.deepEqual(filter('snomed'), [])
})
