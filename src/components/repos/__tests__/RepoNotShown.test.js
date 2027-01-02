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

const REPO = {url: '/orgs/MyOrg/sources/MySource/', short_code: 'MySource'}

test('a version that is unavailable is named with its repository, which is the one thing to go to', () => {
  const html = show('9.99/', {problem: 'unavailable', repo: REPO})
  assert.equal(toText(html), 'MySource 9.99 isn\'t available|It doesn\'t exist, or you don\'t have access to it.|Go to MySource')
  assert.deepEqual(getLinks(html), ['/orgs/MyOrg/sources/MySource'])
})

test('signed out, it says so and offers to sign in too', () => {
  delete localStorage.token
  assert.equal(
    toText(show('9.99/', {problem: 'unavailable', repo: REPO})),
    'MySource 9.99 isn\'t available|It doesn\'t exist, or you need to sign in to see it.|Sign in|Go to MySource'
  )
})

test('the link keeps the tab, and drops what may be in that version only', () => {
  const tabs = {'9.99/concepts/': 'concepts', '9.99/concepts/1558-6/': 'concepts', '9.99/expansions/mine/mappings/': 'mappings', '9.99/versions/': 'versions', '9.99/about/': 'about'}
  Object.entries(tabs).forEach(([path, tab]) => assert.deepEqual(getLinks(show(path, {problem: 'unavailable', repo: REPO})), [`/orgs/MyOrg/sources/MySource/${tab}`], path))
})

test('a repository that does not open either is named the same, and nothing links to it', () => {
  const getRepoLinks = () => {
    const html = show('9.99/', {problem: 'unavailable', repo: null})
    assert.match(toText(html), /^MySource 9\.99 isn't available\|It doesn't exist, or you /)
    return getLinks(html).filter(href => href.includes('MySource'))
  }
  assert.deepEqual(getRepoLinks(), [])
  delete localStorage.token
  assert.deepEqual(getRepoLinks(), [])
})

test('words put in an address are not shown', () => {
  assert.match(toText(show('Call%20us%20now/', {problem: 'unavailable', repo: REPO})), /^This version isn't available\|/)
})

test('what could not be loaded can be tried again, and leads nowhere else', () => {
  const titles = {'2.81/': 'MySource 2.81', '': 'MySource', 'HEAD/': 'MySource', 'concepts/1/': 'MySource', 'Call%20us%20now/': 'This version'}
  delete localStorage.token
  Object.entries(titles).forEach(([path, title]) => {
    const html = show(path, {problem: 'failed'})
    assert.equal(toText(html), `${title} couldn't be loaded|This is usually temporary.|Try again`)
    assert.deepEqual(getLinks(html), [])
  })
})

test('every language names the version and its repository', async () => {
  delete localStorage.token
  for(const locale of LOCALES) {
    await i18n.changeLanguage(locale)
    const [title, detail, signIn, goTo] = toText(show('9.99/', {problem: 'unavailable', repo: REPO})).split('|')
    assert.ok(title.includes('MySource 9.99') && goTo.includes('MySource') && signIn, locale)
    const [failedTitle, failedDetail, tryAgain] = toText(show('9.99/', {problem: 'failed'})).split('|')
    assert.ok(failedTitle.includes('MySource 9.99'), locale)
    ;[title, detail, signIn, goTo, failedTitle, failedDetail, tryAgain].forEach(text => assert.doesNotMatch(text, /^(repo|common|auth)\.|\{\{/, locale))
    if(locale !== 'en')
      assert.notEqual(title, 'MySource 9.99 isn\'t available', locale)
  }
})
