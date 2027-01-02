/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

globalThis.window = {location: {origin: 'http://localhost:4002', pathname: '/users/someone/edit'}}
globalThis.localStorage = {}
const HeaderLogo = loadComponent('components/common/HeaderLogo')
const show = props => renderToStaticMarkup(createElement(HeaderLogo, {title: 'Example title', onUpload: () => {}, ...props})).replace(/<style.*?<\/style>/g, '')

test("the button that changes a logo is beside it, and not part of the picture that's pointed at", () => {
  for(const logoURL of [undefined, 'https://example.org/logo.png']) {
    const html = show({canEdit: true, logoURL})
    assert.match(html, /<div class="logo-container[^>]*>(<img[^>]*>)?<\/div><div [^>]*role="button" title="Example title"/)
    assert.match(html, /common\.upload/)
  }
})

test("there's no button for somebody who can't edit it", () => {
  assert.doesNotMatch(show({logoURL: 'https://example.org/logo.png'}), /role="button"/)
})
