/* global globalThis */
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

import { loadComponent, loadModule } from '../../common/__tests__/loadComponent.js'

const axios = createRequire(import.meta.url)('axios')
const APIService = loadComponent('services/APIService')
const { fetchOwner } = loadModule('components/repos/owner')
const { fetchVersion } = loadModule('components/repos/CompareVersions')
const { consumeOAuthReturnTo, refreshCurrentUserCache } = loadModule('common/utils')

const storage = () => {
  const saved = {}
  return new Proxy(saved, {get: (_, key) => ({
    getItem: name => saved[name] ?? null,
    setItem: (name, value) => { saved[name] = String(value) },
    removeItem: name => { delete saved[name] },
  })[key] || saved[key]})
}
const APP = 'https://app.example.org'
const PAGE = '/users/someone/sources/Lab/v1/concepts/123/'
const REFUSED = {detail: 'Authentication credentials were not provided.'}
const SOMEONE = {type: 'User', username: 'someone', name: 'Some One', url: '/users/someone/', email: 'someone@example.org'}
const REPO = {id: 'Lab', url: '/users/someone/sources/Lab/', owner: 'someone', owner_type: 'User', owner_url: '/users/someone/'}

// The API as the app sees it: a person's record and the private organization Lab are for people whose token it takes
let asked
axios.defaults.adapter = config => {
  const path = axios.getUri({...config, params: undefined}).replace('https://api.example.org', '')
  asked.push(path)
  const isPerson = path.startsWith('/user')
  if((isPerson || path === '/orgs/Lab/') && config.headers.Authorization !== 'Token good')
    return Promise.reject(Object.assign(new Error('Request failed with status code 401'), {response: {status: 401, data: REFUSED, config}}))
  return Promise.resolve({status: 200, data: isPerson ? SOMEONE : {type: 'Organization', id: 'CIEL', url: path}, headers: {}, config})
}

// Signing in again takes a few steps, none of them awaited by the request that starts it
const settle = async () => {
  for(let i = 0; i < 20; i++)
    await new Promise(resolve => setTimeout(resolve, 1))
}

beforeEach(() => {
  asked = []
  globalThis.localStorage = storage()
  globalThis.sessionStorage = storage()
  globalThis.document = {baseURI: APP + PAGE}
  globalThis.window = {
    API_URL: 'https://api.example.org', LOGIN_REDIRECT_URL: APP, OIDC_RP_CLIENT_ID: 'web', crypto: globalThis.crypto, btoa: globalThis.btoa,
    location: {origin: APP, pathname: PAGE, search: '', href: APP + PAGE, reload: () => {}},
  }
})

test('a visitor gets the answer to a request that needs an account, and stays on the page', async () => {
  for(const ask of [() => APIService.users('someone'), () => APIService.new().overrideURL('/users/someone/events/')]) {
    assert.deepEqual(await ask().get(), REFUSED)
    const error = await ask().get(null, null, {}, true)
    assert.deepEqual([error.response.status, error.response.data], [401, REFUSED])
  }
  await settle()
  assert.equal(window.location.href, APP + PAGE)
  assert.deepEqual(Object.keys(sessionStorage), [])
})

test("a person's repository names its owner to a visitor without asking for the person", async () => {
  assert.deepEqual(await fetchOwner(REPO), {type: 'User', username: 'someone', url: '/users/someone/'})
  assert.deepEqual(asked, [])
  localStorage.setItem('token', 'good')
  assert.deepEqual(await fetchOwner(REPO), SOMEONE)
  assert.deepEqual(asked, ['/users/someone/'])
})

test('an organization is asked for by everybody, and is what the repository says of it when the API refuses', async () => {
  const repo = {id: 'CIEL', url: '/orgs/CIEL/sources/CIEL/', owner: 'CIEL', owner_type: 'Organization', owner_url: '/orgs/CIEL/'}
  assert.deepEqual(await fetchOwner(repo), {type: 'Organization', id: 'CIEL', url: '/orgs/CIEL/'})
  localStorage.setItem('token', 'good')
  await fetchOwner(repo)
  assert.deepEqual(asked, ['/orgs/CIEL/', '/orgs/CIEL/'])
  localStorage.removeItem('token')
  assert.deepEqual(await fetchOwner({...repo, owner: 'Lab', owner_url: '/orgs/Lab/'}), {type: 'Organization', id: 'Lab', url: '/orgs/Lab/'})
})

test('what the API says of the person is kept only while it is they who are signed in', async () => {
  localStorage.setItem('token', 'good')
  const kept = new Promise(resolve => refreshCurrentUserCache(resolve))
  await kept
  assert.deepEqual(JSON.parse(localStorage.getItem('user')), SOMEONE)
  for(const signInAs of [() => localStorage.removeItem('token'), () => localStorage.setItem('token', "somebody else's")]) {
    localStorage.setItem('token', 'good')
    const late = new Promise(resolve => refreshCurrentUserCache(resolve))
    signInAs()
    localStorage.removeItem('user')
    await late
    assert.equal(localStorage.getItem('user'), null)
  }
})

test("a comparison's version that needs an account says so, and one that isn't there doesn't", async () => {
  let needsAccount = 0
  const onNeedsAccount = () => { needsAccount += 1 }
  assert.equal(await fetchVersion('/users/someone/sources/Lab/v1/', onNeedsAccount), null)
  assert.equal(needsAccount, 1)
  assert.equal(await fetchVersion('https://elsewhere.example.org/', onNeedsAccount), null)
  assert.deepEqual(await fetchVersion('/orgs/CIEL/', onNeedsAccount), {type: 'Organization', id: 'CIEL', url: '/orgs/CIEL/'})
  assert.equal(needsAccount, 1)
})

// The last one: the module signs somebody out once, and the page then leaves
test('an expired session signs in again and comes back to the page, also after refusals as a visitor', async () => {
  await APIService.users('someone').get()
  await settle()
  localStorage.setItem('token', 'expired')
  localStorage.setItem('user', JSON.stringify(SOMEONE))
  assert.equal(await APIService.users('someone').get(), undefined)
  await settle()
  assert.match(window.location.href, /^https:\/\/api\.example\.org\/users\/login\/\?client_id=web&/)
  assert.equal(localStorage.getItem('token'), null)
  assert.equal(consumeOAuthReturnTo(), PAGE)
})
