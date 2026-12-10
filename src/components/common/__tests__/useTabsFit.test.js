import test from 'node:test'
import assert from 'node:assert/strict'

const { tabsFit } = await import('../useTabsFit.js')

// Each tab's narrowest width that cuts off nothing, measured in a browser: a word plus 32 px of padding, or 90 px
const COLLECTION = [94.45, 96.98, 105.94, 107.69] // Concepts, Mappings, References, Versions + Expansions
const COLLECTION_WITH_ABOUT = [...COLLECTION, 90]

test('the tabs share the strip while every share is wide enough for its tab', () => {
  // 1024 px with the summary open: "Versions + Expansions" wraps onto two lines, but nothing is cut off
  assert.equal(tabsFit(718, COLLECTION_WITH_ABOUT), true)
  // 760 px with the summary open
  assert.equal(tabsFit(454, COLLECTION), true)
  // a share exactly as wide as the widest tab still fits
  assert.equal(tabsFit(4 * 107.69, COLLECTION), true)
})

test('one share too narrow for its tab makes the strip scroll', () => {
  // 800 px with the summary open: 98.8 px shares cut off "References"
  assert.equal(tabsFit(494, COLLECTION_WITH_ABOUT), false)
  // 760 px with the summary open: 90.8 px shares cut off every label but About
  assert.equal(tabsFit(454, COLLECTION_WITH_ABOUT), false)
  // a share under a tab's 90 px min-width
  assert.equal(tabsFit(344, [90, 90, 90, 90]), false)
})
