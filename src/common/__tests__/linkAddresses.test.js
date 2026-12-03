/* eslint-disable no-script-url, spellcheck/spell-checker */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const { openOnlyAddresses } = await import('../history.js')

// A click on something inside a link. A link's protocol is the one the browser reads in its address.
const opens = href => {
  let prevented = false
  let protocol = ':'
  try {
    protocol = new URL(href, 'https://app.example.org/orgs/A/').protocol
  } catch { /* an address the browser can't read has none */ }
  const anchor = href === undefined ? null : {protocol}
  openOnlyAddresses({target: {closest: selector => selector === 'a[href]' ? anchor : null}, preventDefault: () => { prevented = true }})
  return !prevented
}

test('a link opens as a web, mail or phone address, a page of the app or a download', () => {
  ['/orgs/CIEL/', 'sources/', '?q=a', '#', '#source', '', 'https://example.org/', 'http://example.org/', 'HTTPS://EXAMPLE.ORG', '//example.org/', 'mailto:a@example.org', 'tel:+15550100', 'blob:https://app.example.org/1'].forEach(href => assert.equal(opens(href), true, href))
})

test('nothing else opens, however it is written', () => {
  ['javascript:run()', 'JavaScript:run()', ' javascript:run()', '\x01javascript:run()', 'java\nscript:run()', 'java\tscript:run()', 'javascript:run()//concepts/1/', 'vbscript:run()', 'data:text/html,<p>', 'file:///a', 'other:a', 'https://['].forEach(href => assert.equal(opens(href), false, href))
})

test('a click that is not on a link is left alone', () => {
  assert.equal(opens(undefined), true)
  openOnlyAddresses({target: {}, preventDefault: () => assert.fail()})
  openOnlyAddresses({target: null, preventDefault: () => assert.fail()})
})

test('the app checks every click, middle clicks too, before any component sees it', () => {
  assert.match(readFileSync(new URL('../../index.jsx', import.meta.url), 'utf8'), /\['click', 'auxclick'\]\.forEach\(type => window\.addEventListener\(type, openOnlyAddresses, true\)\).*\nwindow\.addEventListener\('click', keepLinkClickBubbling, true\)/)
})
