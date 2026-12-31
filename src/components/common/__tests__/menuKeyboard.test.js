/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

// A Menu opens in a portal, which needs a browser, so its list takes its place, with the props the menu gives it
let list
const require = createRequire(import.meta.url)
const menu = require.resolve('@mui/material/Menu')
const MenuList = require('@mui/material/MenuList').default
const Menu = ({ slotProps, children }) => {
  list = slotProps?.list || {}
  return createElement(MenuList, list, children)
}
require.cache[menu] = {id: menu, filename: menu, loaded: true, exports: {__esModule: true, default: Menu}} // eslint-disable-line spellcheck/spell-checker

globalThis.window = {location: {pathname: '/', href: '/', origin: ''}}
globalThis.localStorage = {token: 'a-token', user: JSON.stringify({username: 'owner', url: '/users/owner/'})}

const { NoticeLocksProvider } = loadModule('components/common/NoticeLocks')
const REASON = 'Read-only for now'
const LOCKED = [{locks: ['edit', 'publish', 'delete', 'make_private'], tooltip: REASON}]

const show = (path, props, notices = []) => renderToStaticMarkup(createElement(NoticeLocksProvider, {notices},
  createElement(loadComponent(path), {open: true, anchorEl: {}, onClose: () => {}, onClick: () => {}, hasAccess: true, ...props})))

// MUI moves with the arrow keys between menu items only, and to a disabled one only if the list lets them have the focus
const itemsOf = html => [...html.matchAll(/<(li|a)\b([^>]*role="menuitem"[^>]*)>(.*?)<\/\1>/g)].map(([, tag, attributes, content]) => ({
  tag,
  link: attributes.includes('href='),
  label: content.replace(/<style.*?<\/style>/g, '').replace(/<[^>]*>/g, ''),
  disabled: attributes.includes('aria-disabled="true"'),
  reason: attributes.match(/aria-description="([^"]*)"/)?.[1],
}))
const labelsOf = html => itemsOf(html).map(item => item.label)

const REPO = {id: 'Labs', url: '/orgs/WHO/sources/Labs/', version_url: '/orgs/WHO/sources/Labs/v1/'}
const MENUS = {
  "a repository's": ['components/repos/RepoManagementList', {repo: REPO, createSimilarHref: '/new', pin: {owner: 'WHO'}},
    ['common.edit', 'repo.add_concept', 'repo.add_mapping', 'repo.create_version', 'common.copy_api_url', 'repo.create_similar', 'bookmarks.pin_to_owner_overview', 'repo.delete_repo']],
  "a repository version's": ['components/repos/RepoManagementList', {repo: REPO, isVersion: true},
    ['repo.switch_to_head_to_edit', 'repo.edit_version', 'repo.release_version', 'repo.delete_repo_version']],
  "a concept's": ['components/concepts/ConceptManagementList', {concept: {id: 'A1'}, canClone: true},
    ['concept.edit_concept', 'cloneToSource.clone_to_source', 'common.retire']],
  "a mapping's": ['components/mappings/MappingManagementList', {mapping: {id: '7'}}, ['mapping.edit_mapping', 'common.retire']],
  "a reference's": ['components/references/ReferenceManagementList', {}, ['reference.copy_expression', 'reference.copy_url', 'common.delete_label']],
  "the header's plus": ['components/users/AddMenuList', {}, ['org.org', 'repo.repo', 'import.bulk_import']],
}

Object.entries(MENUS).forEach(([name, [path, props, labels]]) => {
  test(`the arrow keys go through every item of ${name} menu`, () => {
    const html = show(path, props)
    assert.deepEqual(labelsOf(html), labels)
    assert.equal(itemsOf(html).some(item => item.disabled), false)
    assert.doesNotMatch(html, /MuiListItemButton|role="listbox"/)
  })
})

test("the arrow keys go through every item of the menu in a concept's history", () => {
  const { VersionMenu } = loadModule('components/concepts/History')
  const html = renderToStaticMarkup(createElement(VersionMenu, {
    version: {id: '2', checksums: {standard: 'c0ffee1234', smart: 'decaf01234'}}, repoVersion: {version_url: REPO.version_url}, resource: 'concepts', anchorEl: {}
  }))
  assert.deepEqual(labelsOf(html), ['common.view_resource_version', 'common.copy_api_url', 'common.copy_standard_checksumc0ffee12', 'common.copy_smart_checksumdecaf012'])
})

test('a locked item can have the focus, and says why it is locked', () => {
  const locked = {
    "a repository's": ['common.edit', 'repo.add_concept', 'repo.add_mapping', 'repo.create_version', 'repo.delete_repo'],
    "a concept's": ['concept.edit_concept', 'common.retire'],
    "a mapping's": ['mapping.edit_mapping', 'common.retire'],
  }
  Object.entries(locked).forEach(([name, labels]) => {
    const [path, props, all] = MENUS[name]
    const items = itemsOf(show(path, props, LOCKED))
    assert.deepEqual(items.map(item => item.label), all)
    assert.deepEqual(items.filter(item => item.disabled).map(item => item.label), labels)
    assert.deepEqual(items.map(item => item.reason), items.map(item => item.disabled ? REASON : undefined))
    assert.equal(items.some(item => item.disabled && item.link), false)
    assert.equal(list.disabledItemsFocusable, true) // eslint-disable-line spellcheck/spell-checker
  })
})

// The notices can arrive while the menu is open, and an item that became another element would lose the focus
test('an item is the same element locked or not', () => {
  const { LockableMenuItem } = loadModule('components/common/NoticeLocks')
  const elementsOf = lock => renderToStaticMarkup(createElement(MenuList, {}, createElement(LockableMenuItem, {lock, href: '/edit'}, 'Edit')))
    .replace(/<style.*?<\/style>|<svg.*?<\/svg>/g, '').match(/<\w+/g)
  assert.deepEqual(elementsOf(REASON), elementsOf(null))
})

test("so can a reference's Delete, on a saved version too", () => {
  const items = itemsOf(show('components/references/ReferenceManagementList', {canDelete: false, deleteDisabledReason: 'Not in saved versions'}))
  assert.deepEqual(items.map(item => item.reason), [undefined, undefined, 'Not in saved versions'])
  assert.equal(list.disabledItemsFocusable, true) // eslint-disable-line spellcheck/spell-checker
})

// On a version that isn't HEAD, someone who can edit the source is offered the way to HEAD instead of editing here
test("on a version that isn't HEAD, the line to HEAD comes first, and a mapping's menu has only it", () => {
  const headOf = REPO.url
  assert.deepEqual(labelsOf(show('components/mappings/MappingManagementList', {mapping: {id: '7'}, headOf})), ['repo.switch_to_head_to_edit'])
  assert.deepEqual(labelsOf(show('components/concepts/ConceptManagementList', {concept: {id: 'A1'}, canClone: true, hasAccess: false, headOf})), ['repo.switch_to_head_to_edit', 'cloneToSource.clone_to_source'])
})
