/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

globalThis.window = {location: {origin: 'http://localhost:4002'}}
globalThis.localStorage = {}
const OrgBannerField = loadComponent('components/orgs/OrgBannerField')

const IMAGE = 'https://example.org/banner.png'
const lockedBy = {title: 'Example notice', still_works: 'Example of what still works', locks: ['set_banner']}
const show = props => renderToStaticMarkup(createElement(OrgBannerField, {onUpload: () => {}, onRemove: () => {}, ...props}))
const shows = html => ({
  image: html.includes(`url(${IMAGE})`),
  size: html.includes('org.banner_hint'),
  upload: html.includes('common.upload'),
  remove: html.includes('common.remove'),
  notice: html.includes(lockedBy.title),
})

test('with no banner, one can be uploaded', () => {
  assert.deepEqual(shows(show({})), {image: false, size: true, upload: true, remove: false, notice: false})
})

test('a banner is shown as the page shows it, and can be replaced or removed', () => {
  const html = show({image: IMAGE})
  assert.deepEqual(shows(html), {image: true, size: true, upload: true, remove: true, notice: false})
  assert.match(html, /width:100%;aspect-ratio:2400 \/ 400;background-size:cover;background-position:center/)
})

test('a locked banner can be removed but not replaced, and the notice says why', () => {
  assert.deepEqual(shows(show({image: IMAGE, lockedBy})), {image: true, size: false, upload: false, remove: true, notice: true})
})

test('once a locked banner is removed, nothing else can be uploaded', () => {
  assert.deepEqual(shows(show({lockedBy})), {image: false, size: false, upload: false, remove: false, notice: true})
})

test('while the form saves, the banner can be neither replaced nor removed', () => {
  const offButtons = html => html.match(/class="[^"]*MuiChip-root[^"]*Mui-disabled/g)?.length || 0
  assert.equal(offButtons(show({image: IMAGE, disabled: true})), 2)
  assert.equal(offButtons(show({image: IMAGE})), 0)
})
