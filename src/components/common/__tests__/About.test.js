/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

const OrgOverview = loadComponent('components/orgs/OrgOverview')
const UserStatistics = loadComponent('components/users/UserStatistics')
globalThis.window = {location: {origin: 'http://localhost:4002'}}
globalThis.localStorage = {}

const org = {id: 'WHO', name: 'WHO', public_sources: 1}
const user = {username: 'ocl', url: '/users/ocl/', orgs: 0, public_sources: 1, public_collections: 0}
const PLACES = {
  'an organization with a banner': text => createElement(OrgOverview, {org: {...org, text, overview: {background: {image: 'https://example.org/banner.png'}}}}),
  'an organization without a banner': text => createElement(OrgOverview, {org: {...org, text}}),
  'a user': bio => createElement(UserStatistics, {user: {...user, bio}}),
}
const SAFE = {
  HTML: '<h2>Who we are</h2><p>We <strong>keep</strong> a <u>terminology</u>.</p><ul><li>One</li><li>Two</li></ul><p><a href="https://example.org/" rel="noopener noreferrer" target="_blank">Our site</a></p>',
  Markdown: '## Who we are\n\nWe **keep** a <u>terminology</u>.\n\n- One\n- Two\n\n[Our site](https://example.org/)',
}
const UNSAFE = '\n\n<script>run()</script><img src="x" alt="" onerror="run()"><p onclick="run()">Text</p>' +
  // eslint-disable-next-line no-script-url, spellcheck/spell-checker
  '<a href="javascript:run()">Link</a>\n\n[Link](javascript:run())'

const assertKeepsFormatting = html => {
  assert.match(html, /<h2[^>]*>Who we are<\/h2>/)
  assert.match(html, /<strong>keep<\/strong> a <u>terminology<\/u>/)
  assert.match(html, /<li>One<\/li>\s*<li>Two<\/li>/)
  const [, link] = html.match(/<a ([^>]*)>Our site<\/a>/)
  assert.deepEqual(link.match(/\w+="[^"]*"/g).sort(), ['href="https://example.org/"', 'rel="noopener noreferrer"', 'target="_blank"'])
}

Object.entries(PLACES).forEach(([place, show]) => {
  Object.entries(SAFE).forEach(([format, text]) => {
    test(`About text in ${format} keeps its formatting for ${place}`, () => assertKeepsFormatting(renderToStaticMarkup(show(text))))
  })

  test(`About text goes through the sanitized display for ${place}`, () => {
    const html = renderToStaticMarkup(show(SAFE.HTML + UNSAFE))
    assertKeepsFormatting(html)
    assert.doesNotMatch(html, /<script|\son\w+=|run\(\)/i)
  })
})

test('a bio starts closed, at three lines, and an organization\'s About shows in full', () => {
  const isOpen = html => html.includes('MuiCollapse-entered')
  const [withBanner, withoutBanner, bio] = Object.values(PLACES).map(show => renderToStaticMarkup(show(SAFE.HTML)))
  assert.deepEqual([withBanner, withoutBanner, bio].map(isOpen), [true, true, false])
  assert.match(bio, /min-height:68px/)
})

const showAbout = text => renderToStaticMarkup(PLACES['an organization without a banner'](text))

test('what else the About editor saves is kept: phone links, pasted images, and links with a space or a capital in front', () => {
  assert.match(showAbout('<p><a href="tel:+15550100" rel="noopener noreferrer" target="_blank">Call us</a></p>'), /<a href="tel:\+15550100"[^>]*>Call us<\/a>/)
  assert.match(showAbout('<p><img src="data:image/png;base64,iVBORw0KGgo="></p>'), /<img src="data:image\/png;base64,iVBORw0KGgo=">/)
  assert.match(showAbout('<p><a href=" Https://example.org/">Our site</a></p>'), /<a href="https:\/\/example.org\/"[^>]*>Our site<\/a>/)
})

test('the targets of in-page links are kept: names on links, and ids in lower case or with a hyphen', () => {
  const html = showAbout('<h2 id="contact">Contact details</h2><a id="names-139061"></a><a name="action-type-create"></a><a id="ONE"></a><img name="two" src="https://example.org/a.png" alt="">')
  assert.deepEqual(html.match(/\s(id|name)="[^"]*"/g), [' id="about-text"', ' id="contact"', ' id="names-139061"', ' name="action-type-create"'])
})

test('a text nested too deeply to format shows as it was written', () => {
  assert.ok(showAbout(`${'> '.repeat(5000)}<b>Text</b>`).includes('&gt; &lt;b&gt;Text&lt;/b&gt;</p>'))
})
