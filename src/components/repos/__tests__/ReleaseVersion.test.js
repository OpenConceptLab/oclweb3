import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRequire } from 'node:module'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

// the build the components get, so they read this theme
const { ThemeProvider, createTheme } = createRequire(import.meta.url)('@mui/material/styles')
const i18n = loadModule('i18n/config').default
const ReleaseVersion = loadComponent('components/repos/ReleaseVersion')
await i18n.changeLanguage('en')

const WAIT = "Available once this version's expansion is built"
// the dialog renders in place, so its content is in the markup
const theme = createTheme({components: {MuiModal: {defaultProps: {disablePortal: true}}}})
const V2 = {type: 'Collection Version', short_code: 'Demo', version: 'v2', released: false}

// The confirmation's Submit: [whether it's disabled, the reason it gives on hover]
const getSubmit = releaseWait => {
  const html = renderToStaticMarkup(createElement(ThemeProvider, {theme},
    createElement(ReleaseVersion, {open: true, onClose: () => {}, onSubmit: () => {}, repo: V2, releaseWait})))
    .replace(/<style[^>]*>.*?<\/style>/g, '')
  const beforeLabel = html.slice(0, html.indexOf('>Submit<'))
  const chipAt = beforeLabel.lastIndexOf('<div')
  const tooltip = beforeLabel.slice(0, chipAt).match(/<span[^>]*aria-label="([^"]*)"[^>]*>$/)
  return [/Mui-disabled/.test(beforeLabel.slice(chipAt)), tooltip ? tooltip[1].replace(/&#x27;/g, "'") : null]
}

test("Submit waits, saying why, while the version's expansion is built", () => {
  assert.deepEqual(getSubmit(WAIT), [true, WAIT])
})

test('Submit is offered as before when nothing waits', () => {
  assert.deepEqual(getSubmit(null), [false, null])
})

const getCancel = releaseWait => {
  const html = renderToStaticMarkup(createElement(ThemeProvider, {theme},
    createElement(ReleaseVersion, {open: true, onClose: () => {}, onSubmit: () => {}, repo: V2, releaseWait})))
    .replace(/<style[^>]*>.*?<\/style>/g, '')
  const at = html.indexOf('>Cancel<')
  if (at === -1) return null
  const beforeLabel = html.slice(0, at)
  return {disabled: /Mui-disabled/.test(beforeLabel.slice(beforeLabel.lastIndexOf('<div'))), beforeSubmit: at < html.indexOf('>Submit<')}
}

test('Cancel sits beside Submit, and stays offered while Submit waits', () => {
  assert.deepEqual(getCancel(null), {disabled: false, beforeSubmit: true})
  assert.deepEqual(getCancel(WAIT), {disabled: false, beforeSubmit: true})
})
