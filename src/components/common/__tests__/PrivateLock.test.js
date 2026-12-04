import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

const TableResults = loadComponent('components/search/TableResults')
const Bookmark = loadComponent('components/common/Bookmark')

const repo = public_access => ({id: 'Labs', name: 'Labs', type: 'Source', owner: 'WHO', owner_type: 'Organization', url: '/orgs/WHO/sources/Labs/', public_access})
const LISTS = {
  'a table': item => createElement(TableResults, {resource: 'repos', results: {results: [item]}, selected: [], isSelected: () => false, isItemShown: () => false}),
  'a card': item => createElement(Bookmark, {bookmark: {id: 1, resource: item}}),
}
const countLocks = html => html.match(/role="img"[^>]*aria-label="common.private"|aria-label="common.private"[^>]*role="img"/g)?.length || 0

Object.entries(LISTS).forEach(([list, show]) => {
  const locks = public_access => countLocks(renderToStaticMarkup(show(repo(public_access))))

  test(`a private repository has a lock that says so in ${list}`, () => assert.equal(locks('None'), 1))

  test(`a public repository has no lock in ${list}`, () => {
    assert.equal(locks('View'), 0)
    assert.equal(locks('Edit'), 0)
  })

  test(`a repository has no lock in ${list} when the API doesn't say who can see it`, () => assert.equal(locks(undefined), 0))
})
