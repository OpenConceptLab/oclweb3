import test from 'node:test'
import assert from 'node:assert/strict'

const { tabsFit } = await import('../useTabsFit.js')

// Each tab's narrowest width that cuts off nothing: its longest word, or the tab's 90 px min-width.
// The English labels' longest words measure 62-76 px in a browser, so a collection's five tabs need 90 px each.
const COLLECTION = [90, 90, 90, 90, 90] // Concepts, Mappings, References, Versions + Expansions, About

test('the tabs share the strip while every share is wide enough for its tab', () => {
  // 760 px with the summary open: 90.8 px shares, "Expansions" spills into its tab's padding but shows whole
  assert.equal(tabsFit(454, COLLECTION), true)
  // a share exactly as wide as the widest tab still fits
  assert.equal(tabsFit(4 * 93, [90, 93, 90, 90]), true)
})

test('a share too narrow for its tab makes the strip scroll', () => {
  // 700 px with the summary open: 78.8 px shares would push the last tab out of the strip
  assert.equal(tabsFit(394, COLLECTION), false)
  // a word wider than its share, as a longer translation can be
  assert.equal(tabsFit(4 * 92, [90, 93, 90, 90]), false)
})
