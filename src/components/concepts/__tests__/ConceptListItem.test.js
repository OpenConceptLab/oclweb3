/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

const ConceptListItem = loadComponent('components/concepts/ConceptListItem')
globalThis.localStorage = {}

const show = search_highlight => renderToStaticMarkup(createElement(ConceptListItem, {concept: {id: '116128', display_name: 'Malaria', search_meta: {search_highlight}}}))

test('the matched synonym is shown before the name, with the matched parts in bold', () => {
  assert.match(show({synonyms: ['<em>Severe</em> form of <em>malaria</em>']}), /<b>Severe<\/b> form of <b>malaria<\/b><\/span><span[^>]*>→<\/span><\/span>Malaria/)
})

test('a synonym is shown as it was written', () => {
  assert.match(show({synonyms: ['<em>Glucose</em> <70 mg/dL & <i>fasting</i>']}), /<b>Glucose<\/b> &lt;70 mg\/dL &amp; &lt;i&gt;fasting&lt;\/i&gt;<\/span>/)
})

test('no synonym is shown when the name matched', () => {
  assert.doesNotMatch(show({name: ['<em>Malaria</em>'], synonyms: ['<em>Malaria</em> fever']}), /fever/)
})
