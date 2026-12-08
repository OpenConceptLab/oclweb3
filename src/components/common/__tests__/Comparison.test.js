/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

const require = createRequire(import.meta.url)
const axios = require('axios')
const { StaticRouter } = require('react-router-dom')
const Comparison = loadComponent('components/common/Comparison')
const PAGES = {
  'components/concepts/ConceptsComparison': ['errors.concept_404', '/orgs/A/sources/B/concepts/a b/'],
  'components/mappings/MappingsComparison': ['errors.mapping_404', '/orgs/A/sources/B/mappings/1/'],
}
const pages = Object.fromEntries(Object.keys(PAGES).map(page => [page, loadComponent(page)]))
globalThis.window = {location: {origin: 'https://app.example.org'}, API_URL: 'https://api.example.org'}
globalThis.document = {baseURI: 'https://app.example.org/concepts/compare'}
globalThis.localStorage = {getItem: () => null, token: 'a-token'}

const sent = []
let refused
axios.defaults.adapter = config => {
  const url = axios.getUri({...config, params: undefined})
  sent.push(url)
  if(refused && !config.headers.Authorization)
    return Promise.reject(Object.assign(new Error(`Request failed with status code ${refused}`), {response: {status: refused, data: {}}}))
  return Promise.resolve({status: 200, data: {id: 'a', url}, headers: {}, config})
}

// Opens a compare page at a link, without a browser: the state it ends in, and what it shows
const open = async (page, search) => {
  let props
  const { render } = Comparison.prototype
  Comparison.prototype.render = function() { props = this.props; return null }
  renderToStaticMarkup(createElement(StaticRouter, {location: `/compare${search}`}, createElement(pages[page])))
  Comparison.prototype.render = render

  const comparison = new Comparison(props)
  comparison.setState = (state, callback) => { Object.assign(comparison.state, state); callback?.() }
  comparison.componentDidMount()
  await new Promise(resolve => setTimeout(resolve, 20))
  return {state: comparison.state, html: renderToStaticMarkup(createElement(StaticRouter, {}, comparison.render()))}
}

Object.entries(PAGES).forEach(([page, [message, path]]) => {
  test(`${page} says when a side isn't on the API, and sends nothing for it`, async () => {
    for(const elsewhere of ['@elsewhere.example/orgs/', '.elsewhere.example', 'https://elsewhere.example/orgs/']) {
      sent.length = 0
      const left = await open(page, `?lhs=${encodeURIComponent(elsewhere)}&rhs=${encodeURIComponent(path)}`)
      assert.match(left.html, new RegExp(message), elsewhere)
      assert.deepEqual(sent, [], elsewhere)
      const right = await open(page, `?lhs=${encodeURIComponent(path)}&rhs=${encodeURIComponent(elsewhere)}`)
      assert.match(right.html, new RegExp(message), elsewhere)
      assert.deepEqual(sent, [`https://api.example.org${encodeURI(path)}`], elsewhere)
    }
  })

  test(`${page} loads two sides on the API`, async () => {
    sent.length = 0
    const { state } = await open(page, `?lhs=${encodeURIComponent(path)}&rhs=${encodeURIComponent(path)}`)
    assert.deepEqual([state.notFound, state.isLoadingLHS, state.isLoadingRHS], [false, false, false])
    assert.deepEqual(sent, [`https://api.example.org${encodeURI(path)}`, `https://api.example.org${encodeURI(path)}`])
  })
})

test('a visitor is offered to sign in for a side that needs an account, and told when there is none', async () => {
  const { token } = localStorage
  delete localStorage.token
  try {
    for(const [page, [message, path]] of Object.entries(PAGES))
      for(const [status, says] of [[401, 'errors.401'], [403, message], [404, message]]) {
        refused = status
        assert.match((await open(page, `?lhs=${path}&rhs=${path}`)).html, new RegExp(says), `${page} ${status}`)
      }
  } finally {
    refused = undefined
    localStorage.token = token
  }
})

const start = search => {
  const waiting = []
  const comparison = new Comparison({search, fetcher: (uri, attr, loadingAttr, state, callback, onNotFound) => waiting.push({uri, state, callback, onNotFound})})
  comparison.setState = state => Object.assign(comparison.state, state)
  comparison.componentDidMount()
  const goTo = next => {
    const { search } = comparison.props
    comparison.props = {...comparison.props, search: next}
    comparison.componentDidUpdate({search})
  }
  return {comparison, waiting, goTo}
}

test('an answer for a link that has been left changes nothing, even when the same link is open again', () => {
  const [first, second] = ['?lhs=/first/&rhs=/first/', '?lhs=/second/&rhs=/second/']
  const { comparison, waiting, goTo } = start(first)
  goTo(second)
  goTo(first)
  waiting[2].callback({...waiting[2].state, lhs: 'again'})
  waiting[3].callback({...waiting[3].state, rhs: 'again'})
  for(const left of waiting.slice(0, 2)) {
    left.onNotFound()
    left.callback({...left.state, lhs: 'old'})
  }
  assert.deepEqual(waiting.map(({uri}) => uri), ['/first/', '/second/', '/first/', '/first/'])
  assert.deepEqual([comparison.state.notFound, comparison.state.lhs, comparison.state.rhs], [false, 'again', 'again'])
})

test('a link with a side missing says so, and asks for nothing', () => {
  for(const search of ['', '?lhs=/a/', '?rhs=/a/', '?lhs=&rhs=/a/']) {
    const { comparison, waiting } = start(search)
    assert.equal(comparison.state.notFound, true, search)
    assert.deepEqual(waiting, [])
  }
})
