import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const require = createRequire(import.meta.url)
const { StaticRouter } = require('react-router-dom')
const { TooltipTitle } = loadModule('components/repos/RepoTooltip')

const summary = {active_concepts: 12, active_mappings: 8}
const render = repo => renderToStaticMarkup(createElement(StaticRouter, {}, createElement(TooltipTitle, {repo})))

test('a released version shows its version, though the header calls it a Source', () => {
  const html = render({type: 'Source', id: '1', version: '1', short_code: 'S', url: '/orgs/O/sources/S/', version_url: '/orgs/O/sources/S/1/', description: 'First release', summary})
  assert.match(html, />1<\/span>/)
  assert.doesNotMatch(html, /HEAD/)
})

test('a version the API calls a Source Version shows its version', () => {
  assert.match(render({type: 'Source Version', id: 'v2', version: 'v2', url: '/orgs/O/sources/S/v2/', summary}), />v2<\/span>/)
  assert.match(render({type: 'Collection Version', id: 'v3', url: '/orgs/O/collections/C/v3/', summary}), />v3<\/span>/)
})

test('HEAD still shows HEAD', () => {
  assert.match(render({type: 'Source', id: 'S', version: 'HEAD', url: '/orgs/O/sources/S/', summary}), />HEAD<\/span>/)
  assert.match(render({type: 'Source', id: 'S', url: '/orgs/O/sources/S/', summary}), />HEAD<\/span>/)
})
