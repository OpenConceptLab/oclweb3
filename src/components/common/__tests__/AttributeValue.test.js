import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

const AttributeValue = loadComponent('components/common/AttributeValue')
const ConceptProperties = loadComponent('components/concepts/ConceptProperties')
const MappingProperties = loadComponent('components/mappings/MappingProperties')
const ExtrasDiff = loadComponent('components/common/ExtrasDiff')

// without the styles MUI puts before the first component that needs them
const render = (component, props) => renderToStaticMarkup(createElement(component, props)).replace(/<style[^>]*>.*?<\/style>/g, '')
const show = value => render(AttributeValue, {value})
const toText = html => html.replace(/<[^>]*>/g, '').replace(/&quot;/g, '"')
const VARIANTS = [{locale: 'cs-CZ', SYSTEM: 'Serum'}, {locale: 'de-DE', SYSTEM: 'Plasma'}]

test('a list of plain values is text, without brackets and quotes', () => {
  assert.equal(toText(show(['Organic Chemical', 'Clinical Drug'])), 'Organic Chemical, Clinical Drug')
  assert.equal(toText(show([3, 1.5, true, null])), '3, 1.5, true, null')
  assert.equal(toText(show(['Tablet, oral', 'Capsule'])), 'Tablet, oral; Capsule')
  assert.equal(toText(show(['Calcium, Serum;Plasma', 'Whole blood'])), 'Calcium, Serum;Plasma; Whole blood')
  // a comma before any space, a non-breaking one too, would read as a separator
  assert.equal(toText(show(['Serum,\u00a0Plasma', 'Whole blood'])), 'Serum,\u00a0Plasma; Whole blood')
  // a zero-width no-break space isn't a space a reader sees
  assert.equal(toText(show(['Calcium, Serum;\ufeffPlasma', 'Whole blood'])), 'Calcium, Serum;\ufeffPlasma; Whole blood')
  assert.equal(toText(show(['Serum,\ufeff Plasma', 'Whole blood'])), 'Serum,\ufeff Plasma; Whole blood')
  // with the spaces in its values
  const spaced = show(['AB  12', 'CD  34'])
  assert.match(spaced, /white-space:pre-wrap/)
  assert.equal(toText(spaced), 'AB  12, CD  34')
})

test('a list of plain values that text can\'t show apart, or with a blank value, is JSON', () => {
  [['Calcium, Serum; Plasma', 'Whole blood'], [''], ['a', ' ']].forEach(value => {
    assert.deepEqual(JSON.parse(toText(show(value))), value)
  })
})

test('a list of objects, or an object, starts closed, at two lines, with all of its text there', () => {
  [VARIANTS, VARIANTS[0], [['a'], ['b']], {length: 0, unit: 'mm'}, {length: 2, unit: 'mm'}].forEach(value => {
    const html = show(value)
    assert.doesNotMatch(html, /MuiCollapse-entered/)
    assert.match(html, /min-height:41px/)
    assert.deepEqual(JSON.parse(toText(html)), value)
    // closed, it's on one line, or its two lines would be a bracket each
    assert.doesNotMatch(toText(html), /\n/)
  })
})

test('closed, a value keeps the spaces in its strings', () => {
  const html = show({localCode: 'AB  12'})
  assert.match(html, /<pre style="[^"]*white-space:pre-wrap/)
  assert.equal(toText(html), '{"localCode": "AB  12"}')
})

test('an empty list or object shows as such, and other values show as before', () => {
  assert.deepEqual([[], {}].map(show), ['[]', '{}'])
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

test('the comparison never shows two different values alike', () => {
  // each side's text, as the diff shows it. A row has the left side's marker and line, then the right side's.
  const sides = (lhs, rhs) => {
    const html = render(ExtrasDiff, {lhs: {value: lhs}, rhs: {value: rhs}})
    const rows = [...html.matchAll(/<tr[^>]*>(.*?)<\/tr>/g)].map(row => [...row[1].matchAll(/<pre[^>]*>(.*?)<\/pre>/g)].map(pre => toText(pre[1])))
    return [1, 3].map(column => rows.map(row => row[column]).join('\n').trim())
  }
  [
    [['Calcium, Serum', 'Plasma'], ['Calcium', 'Serum, Plasma']],
    [['a, b; c'], ['a, b', 'c']],
    ['3', 3],
    [['a', 'b '], ['a', 'b']],
    [['Serum', null], ['Serum', 'null ']],
  ].forEach(([lhs, rhs]) => {
    const [left, right] = sides(lhs, rhs)
    assert.ok(left && right, `${left} | ${right}`)
    assert.notEqual(left.replace(/\s+/g, ' '), right.replace(/\s+/g, ' '))
  })
  // a list of values of more than one kind is JSON, so a change of kind shows
  // and so is a list with a comma or semicolon in a value, or where one value ends could hide
  ;[
    [['AB', '1', false], ['AB', 1, true]],
    [['Calcium, Serum; Plasma', 'Whole blood', 'EDTA'], ['Calcium, Serum', 'Plasma; Whole blood', 'Heparin']],
    [['x', 'y, z', 'EDTA'], ['x; y', 'z', 'Heparin']],
  ].forEach(([lhs, rhs]) => assert.deepEqual(sides(lhs, rhs).map(side => JSON.parse(side)), [lhs, rhs]))
})
