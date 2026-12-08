import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

// Quill needs a browser, so this takes its place and keeps the HTML it's given
let given
const require = createRequire(import.meta.url)
const quill = require.resolve('react-quill')
require.cache[quill] = {id: quill, filename: quill, loaded: true, exports: ({ value }) => { given = value; return null }}
const RTEditor = loadComponent('components/common/RTEditor')

// What each button of the toolbar writes, then a checklist ([x] makes one), and colors and an image that came with pasted text
const WRITTEN = '<h2 class="ql-align-center">Who we are</h2>' +
  '<p class="ql-align-justify"><span class="ql-font-serif">We</span> <strong>keep</strong> <em>a</em> <u>shared</u> <s>local</s> terminology.</p>' +
  '<blockquote>Quote</blockquote><ol><li>One</li><li class="ql-indent-1">Two</li></ol><ul><li class="ql-align-right ql-indent-2">Three</li></ul>' +
  '<p><a href="https://example.org/" rel="noopener noreferrer" target="_blank">Site</a> <a href="tel:+15550100" rel="noopener noreferrer" target="_blank">Call</a></p><p><br></p>' +
  '<ul data-checked="true"><li>Done</li></ul>' +
  '<p><span style="color: rgb(112, 112, 112); background-color: transparent;">Gray</span><span style="color: color(display-p3 1 0 0 / 0.5);">Red</span><img src="data:image/png;base64,iVBORw0KGgo="></p>'
const UNSAFE = '<img src="x" onerror="run()"><p onclick="run()" style="color: red; position: fixed">Text</p><script>run()</script>'

// The HTML without what Quill writes on every link itself
const content = html => html.replace(/ (rel|target)="[^"]*"/g, '')

test('the editor gets the formatting it wrote', () => {
  renderToStaticMarkup(createElement(RTEditor, {defaultValue: WRITTEN}))
  assert.equal(content(given), content(WRITTEN))
})

test('the editor gets stored text sanitized, when it opens and when the text arrives later', () => {
  renderToStaticMarkup(createElement(RTEditor, {defaultValue: WRITTEN + UNSAFE}))
  assert.equal(content(given), `${content(WRITTEN)}<img src="x"><p>Text</p>`)

  const editor = new RTEditor({defaultValue: ''})
  editor.setState = state => Object.assign(editor.state, state)
  editor.props = {defaultValue: UNSAFE}
  editor.componentDidUpdate({defaultValue: ''})
  assert.equal(editor.state.value, '<img src="x"><p>Text</p>')
})

test('the editor gets only the classes that format text', () => {
  renderToStaticMarkup(createElement(RTEditor, {defaultValue: '<img class="ql-video" src=" Https://example.org/a.png"><p class="ql-align-center other">Text</p>'}))
  assert.equal(given, '<img class="" src="https://example.org/a.png"><p class="ql-align-center">Text</p>')
})

test('what is typed in an empty editor is left as it is', () => {
  const editor = new RTEditor({defaultValue: ''})
  editor.setState = () => assert.fail('the editor was given its own text back')
  editor.state.value = '<p>a&nbsp;b</p>'
  editor.props = {defaultValue: '<p>a&nbsp;b</p>'}
  editor.componentDidUpdate({defaultValue: ''})
})

test('an empty editor stays empty', () => {
  renderToStaticMarkup(createElement(RTEditor, {}))
  assert.equal(given, '')
})

test('only what is edited is a change, not the HTML as the editor writes it', () => {
  const changes = []
  const editor = new RTEditor({defaultValue: '<h2 id="contact">Contact</h2>', onChange: value => changes.push(value)})
  editor.setState = (state, done) => { Object.assign(editor.state, state); done() }
  editor.onChange('<h2>Contact</h2>', {}, 'api')
  assert.deepEqual(changes, [])
  editor.onChange('<h2>Contact us</h2>', {}, 'user')
  assert.deepEqual(changes, ['<h2>Contact us</h2>'])
  assert.equal(editor.state.value, '<h2>Contact us</h2>')
})
