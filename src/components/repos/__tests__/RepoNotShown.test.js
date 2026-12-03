/* global globalThis */
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'
import { parseRepoPath } from '../../../common/repoRoute.js'

const require = createRequire(import.meta.url)
const { MemoryRouter } = require('react-router-dom')
const i18n = require('i18next')
const LOCALES = ['en', 'es', 'pt-BR', 'zh']
const getWords = locale => JSON.parse(readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url)).toString())

globalThis.window = {location: {origin: 'https://app.example.org', href: 'https://app.example.org/'}}
globalThis.localStorage = {}
const RepoNotShown = loadComponent('components/repos/RepoNotShown')
await i18n.use(require('react-i18next').initReactI18next).init({lng: 'en', resources: Object.fromEntries(LOCALES.map(locale => [locale, {translation: getWords(locale)}]))})

const show = (path, props) => renderToStaticMarkup(createElement(MemoryRouter, {}, createElement(RepoNotShown, {route: parseRepoPath(`/orgs/MyOrg/sources/MySource/${path}`), ...props})))
const toText = html => html.replace(/<style[^>]*>.*?<\/style>/gs, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|').replaceAll('&#x27;', '\'').replace(/^\||\|$/g, '')
const getLinks = html => [...html.matchAll(/href="([^"]*)"/g)].map(([, href]) => href)

beforeEach(() => {
  localStorage.token = 'a-token'
  return i18n.changeLanguage('en')
})

test('a version that is unavailable is named, and the latest release is the one thing offered', () => {
  const html = show('9.99/', {problem: 'unavailable', latestRelease: '2.82'})
  assert.equal(toText(html), 'Version 9.99 isn\'t available|It doesn\'t exist, or you don\'t have access to it.|Open the latest release (2.82)')
  assert.deepEqual(getLinks(html), ['/orgs/MyOrg/sources/MySource/2.82'])
})

test('signed out, it says so and offers to sign in too', () => {
  delete localStorage.token
  assert.equal(
    toText(show('9.99/', {problem: 'unavailable', latestRelease: '2.82'})),
    'Version 9.99 isn\'t available|It doesn\'t exist, or you need to sign in to see it.|Open the latest release (2.82)|Sign in'
  )
})

test('without a release to open, HEAD is offered', () => {
  const html = show('1.0/', {problem: 'unavailable', latestRelease: null})
  assert.match(toText(html), /\|Open HEAD$/)
  assert.deepEqual(getLinks(html), ['/orgs/MyOrg/sources/MySource/HEAD'])
})

test('a link to a concept leads to the same one, without the expansion of the version that is not shown', () => {
  assert.deepEqual(getLinks(show('9.99/concepts/1558-6/', {problem: 'unavailable', latestRelease: '2.82'})), ['/orgs/MyOrg/sources/MySource/2.82/concepts/1558-6'])
  assert.deepEqual(getLinks(show('9.99/expansions/mine/mappings/', {problem: 'unavailable', latestRelease: null})), ['/orgs/MyOrg/sources/MySource/HEAD/mappings'])
})

test('words put in an address are not shown', () => {
  assert.match(toText(show('Call%20us%20now/', {problem: 'unavailable', latestRelease: '2.82'})), /^This version isn't available\|/)
  assert.match(toText(show('Call%20us%20now/', {problem: 'failed'})), /^This version couldn't be loaded\|/)
})

test('what could not be loaded can be tried again, and leads nowhere else', () => {
  const titles = {'2.81/': 'Version 2.81', '': 'This repository', 'HEAD/': 'This repository', 'concepts/1/': 'This repository'}
  delete localStorage.token
  Object.entries(titles).forEach(([path, title]) => {
    const html = show(path, {problem: 'failed'})
    assert.equal(toText(html), `${title} couldn't be loaded|This is usually temporary.|Try again`)
    assert.deepEqual(getLinks(html), [])
  })
})

test('a plain address whose latest release could not be loaded blames the version, not the repository', () => {
  assert.equal(toText(show('', {problem: 'failed', repo: {url: '/orgs/MyOrg/sources/MySource/'}})), 'This version couldn\'t be loaded|This is usually temporary.|Try again')
})

test('every language names the version and the release', async () => {
  delete localStorage.token
  for(const locale of LOCALES) {
    await i18n.changeLanguage(locale)
    const [title, detail, open, signIn] = toText(show('9.99/', {problem: 'unavailable', latestRelease: '2.82'})).split('|')
    assert.ok(title.includes('9.99') && open.includes('2.82') && signIn, locale)
    const [failedTitle, failedDetail, tryAgain] = toText(show('9.99/', {problem: 'failed'})).split('|')
    assert.ok(failedTitle.includes('9.99'), locale)
    ;[title, detail, open, signIn, failedTitle, failedDetail, tryAgain].forEach(text => assert.doesNotMatch(text, /^(repo|common|auth)\.|\{\{/, locale))
    if(locale !== 'en')
      assert.notEqual(title, 'Version 9.99 isn\'t available', locale)
  }
})
