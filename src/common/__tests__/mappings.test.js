import test from 'node:test'
import assert from 'node:assert/strict'

const { conceptAt, getNameToCopy, withoutSource } = await import('../mappings.js')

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
  assert.equal(end('', '', '9'), '/concepts/9/')
})

test('a concept without its source is its code alone', () => {
  assert.equal(withoutSource('/orgs/CIEL/sources/CIEL/concepts/9/'), end('', '', '9'))
  assert.equal(withoutSource(end('', '', '9')), end('', '', '9'))
  assert.equal(withoutSource('/orgs/CIEL/'), '/orgs/CIEL/')
  assert.equal(withoutSource(''), '')
})
