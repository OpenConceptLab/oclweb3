import test from 'node:test'
import assert from 'node:assert/strict'

const { conceptAt, getNameToCopy, hasSource, isSameConcept } = await import('../mappings.js')

test('a mapping copies the name of a concept only if it is public', () => {
  assert.equal(getNameToCopy({display_name: 'Malaria', public_can_view: true}), 'Malaria')
  assert.equal(getNameToCopy({display_name: 'Malaria', public_can_view: false}), '')
  assert.equal(getNameToCopy({display_name: 'Malaria'}), '')
  assert.equal(getNameToCopy({public_can_view: true}), '')
  assert.equal(getNameToCopy(undefined), '')
})

const end = (url, source = '', code = '') => (
  conceptAt({to_concept_url: {value: url}, to_source_url: {value: source}, to_concept_code: {value: code}}, 'to'))

test('an end of a mapping is its concept URL, or else its source and code', () => {
  const url = '/orgs/CIEL/sources/CIEL/concepts/A%2F1/'
  assert.equal(end(url.slice(0, -1)), url)
  assert.equal(end(url, '/orgs/WHO/sources/Labs/', 'B'), url)
  assert.equal(end('', '/orgs/CIEL/sources/CIEL', 'A/1'), url)
  assert.equal(end('', '/orgs/CIEL/sources/CIEL/'), '')
  assert.deepEqual([url, end('', '', '9'), ''].map(hasSource), [true, false, false])
})

test('a code without a source is the same concept as that code in any source', () => {
  const [labs, other] = ['/orgs/WHO/sources/Labs/', '/orgs/CIEL/sources/CIEL/'].map(source => end('', source, '9'))
  assert.equal(isSameConcept(labs, end('', '', '9')), true)
  assert.equal(isSameConcept(end('', '', '9'), other), true)
  assert.equal(isSameConcept(labs, other), false)
  assert.equal(isSameConcept(labs, end('', '', '19')), false)
  assert.equal(isSameConcept(labs, ''), false)
})
