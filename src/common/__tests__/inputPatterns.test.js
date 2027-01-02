import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from './loadComponent.js'

const { ID_INPUT_PATTERN, ID_REGEX } = loadModule('common/constants')
const { LOCALE_INPUT_PATTERNS } = loadModule('components/concepts/LocaleAutoComplete')

const compile = pattern => new RegExp(`^(?:${pattern})$`, 'v')

test('the ID pattern compiles as the browser compiles it', () => {
  assert.doesNotThrow(() => compile(ID_INPUT_PATTERN))
})

test('the ID pattern accepts the same IDs as ID_REGEX', () => {
  const pattern = compile(ID_INPUT_PATTERN)
  for(const id of ['HIV-Expansion', 'v1.0_a@b', 'eng', 'a b', 'a/b', 'a#b', '', 'é'])
    assert.equal(pattern.test(id), ID_REGEX.test(id), id)
})

test('the custom language code patterns compile as the browser compiles them', () => {
  const single = compile(LOCALE_INPUT_PATTERNS.single)
  const multiple = compile(LOCALE_INPUT_PATTERNS.multiple)
  assert.ok(single.test('en-GB'))
  assert.ok(!single.test('en GB'))
  assert.ok(!single.test('en1'))
  assert.ok(multiple.test('en-GB, fr eng'))
  assert.ok(!multiple.test('en;fr'))
})
