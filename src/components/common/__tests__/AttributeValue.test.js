import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

const AttributeValue = loadComponent('components/common/AttributeValue')
const ConceptProperties = loadComponent('components/concepts/ConceptProperties')
const MappingProperties = loadComponent('components/mappings/MappingProperties')

// without the styles MUI puts before the first component that needs them
const render = (component, props) => renderToStaticMarkup(createElement(component, props)).replace(/<style[^>]*>.*?<\/style>/g, '')
const show = value => render(AttributeValue, {value})
const toText = html => html.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"')
const VARIANTS = [{locale: 'cs-CZ', SYSTEM: 'Serum'}, {locale: 'de-DE', SYSTEM: 'Plasma'}]

test('a list of plain values is text, without brackets and quotes', () => {
  assert.equal(toText(show(['Organic Chemical', 'Clinical Drug'])), 'Organic Chemical, Clinical Drug')
  assert.equal(toText(show([3, 1.5, true, null])), '3, 1.5, true, null')
  assert.equal(toText(show(['Tablet, oral', 'Capsule'])), 'Tablet, oral; Capsule')
})

test('a list of objects, or an object, starts closed, at two lines, with all of its text there', () => {
  [VARIANTS, VARIANTS[0], [['a'], ['b']]].forEach(value => {
    const html = show(value)
    assert.doesNotMatch(html, /MuiCollapse-entered/)
    assert.match(html, /min-height:41px/)
    assert.deepEqual(JSON.parse(toText(html)), value)
    // closed, its lines run on, or its two lines would be a bracket each
    assert.match(html, /<pre style="[^"]*white-space:normal/)
  })
})

test('an empty list or object says so, and other values show as before', () => {
  assert.deepEqual([[], {}].map(show), ['--', '--'])
  assert.deepEqual(['Ser/Plas', 3, 0, true, false].map(show), ['Ser/Plas', '3', '0', 'true', 'false'])
  assert.equal(show(undefined), '')
})

test('a concept\'s properties and custom attributes and a mapping\'s custom attributes show such values alike', () => {
  const concept = {property: [{code: 'variants', valueString: VARIANTS}], extras: {types: ['One', 'Two'], other: VARIANTS}}
  const inConcept = render(ConceptProperties, {concept})
  const inMapping = render(MappingProperties, {mapping: {extras: concept.extras}})
  assert.equal(inConcept.split(show(VARIANTS)).length, 3)
  assert.equal(inMapping.split(show(VARIANTS)).length, 2)
  ;[inConcept, inMapping].forEach(html => assert.ok(html.includes(show(['One', 'Two']))))
})
