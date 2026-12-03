import test from 'node:test'
import assert from 'node:assert/strict'

const { getSelectedOption } = await import('../selectedOption.js')

const ordered = [{id: 'Diagnosis', name: 'Diagnosis', resultType: 'Ordered'}, {id: 'Drug', name: 'Drug', resultType: 'Ordered'}]
const regrouped = [{id: 'Drug', name: 'Drug', resultType: 'Suggested'}, {id: 'Diagnosis', name: 'Diagnosis', resultType: 'Suggested'}]

test('regrouping the options keeps the same selected object, so the text being typed is not reset', () => {
  for(const freeSolo of [true, false]) {
    const selected = getSelectedOption(ordered, 'Diagnosis', freeSolo)
    assert.equal(getSelectedOption(regrouped, 'Diagnosis', freeSolo, selected), selected)
  }
})

test('nothing selected stays the same object too', () => {
  const selected = getSelectedOption(ordered, '', true)
  assert.equal(getSelectedOption(regrouped, '', true, selected), selected)
  assert.equal(getSelectedOption(ordered, '', false), '')
})

test('a new value gives a new selected object', () => {
  const selected = getSelectedOption(ordered, 'Diagnosis', true)
  assert.deepEqual(getSelectedOption(ordered, 'Drug', true, selected), {id: 'Drug', name: 'Drug'})
})

test('an option shows its name, and a typed value that is no option shows itself', () => {
  assert.deepEqual(getSelectedOption([{id: 'en', name: 'English'}], 'en', false), {id: 'en', name: 'English'})
  assert.deepEqual(getSelectedOption(ordered, 'Mine', true), {id: 'Mine', name: 'Mine'})
  assert.equal(getSelectedOption(ordered, 'Mine', false), '')
})
