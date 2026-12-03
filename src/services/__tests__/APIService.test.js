/* global globalThis */
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'

import { loadComponent, loadModule } from '../../common/__tests__/loadComponent.js'

const axios = createRequire(import.meta.url)('axios')
const API = 'https://api.example.org'
const saved = {}

const APIService = loadComponent('services/APIService')
const { fetchVersion } = loadModule('components/repos/CompareVersions')
globalThis.window = {location: {origin: 'https://app.example.org'}, API_URL: API}
globalThis.document = {baseURI: 'https://app.example.org/concepts/compare'}
globalThis.localStorage = {getItem: key => saved[key] || null, get token() { return saved.token }}

// What would leave the browser, in place of the browser's own request
let sent
axios.defaults.adapter = config => {
  sent.push({url: axios.getUri({...config, params: undefined}), token: config.headers.Authorization, responseType: config.responseType})
  return Promise.resolve({status: 200, data: {id: 'v1'}, headers: {}, config})
}
const ELSEWHERE = [
  '@elsewhere.example/orgs/', '.elsewhere.example/orgs/', ':80@elsewhere.example/', ':8443/orgs/', '//elsewhere.example/orgs/', '/\\elsewhere.example/',
  '/..//elsewhere.example/', '/\t/elsewhere.example/', 'https://elsewhere.example/orgs/', 'https://api.example.org@elsewhere.example/', 'https://api.example.org.elsewhere.example/',
  'orgs/CIEL/', '', null, undefined,
]

// A request to an address set on the service, as the usage pages make theirs
const read = url => {
  const service = APIService.new()
  service.URL = url
  return service.get()
}

beforeEach(() => {
  sent = []
  delete window.ANALYTICS_API
  delete window.AI_ASSISTANT_API_URL
  Object.keys(saved).forEach(key => delete saved[key])
  saved.token = 'a-token'
})

test('a path goes to the API with the token, spaces in an id included', async () => {
  const paths = ['/orgs/CIEL/sources/CIEL/', '/orgs/A/sources/B/concepts/a b/', '/orgs/A/sources/B/concepts/a%2Fb/', '/orgs/Ä/', '/$resolveReference/']
  for(const path of paths)
    await APIService.new().overrideURL(path).appendToUrl('versions/').get()
  assert.deepEqual(sent.map(({url, token}) => [url, token]), paths.map(path => [`${API}${path}versions/`, 'Token a-token']))
})

// The address a service asks for, and the path the browser makes of it
const ask = async service => {
  sent = []
  await service.get()
  return [sent[0].url.replace(API, ''), new URL(sent[0].url).pathname]
}

test('an id is one part of the path, whatever is in it', async () => {
  for(const [id, part] of Object.entries({
    'CIEL': 'CIEL', 'ICD-11-WHO': 'ICD-11-WHO', 'a.b_c-1': 'a.b_c-1', 'v1.0.2': 'v1.0.2', 'a b': 'a%20b', '100%': '100%25', '50% off': '50%25%20off', 'a/b': 'a%2Fb', 'a?b#c': 'a%3Fb%23c', 'Ä': '%C3%84', '$x': '%24x',
    // already encoded, so as it was
    'a%20b': 'a%20b', 'a%2Fb': 'a%2Fb', '100%25': '100%25',
    // eslint-disable-next-line spellcheck/spell-checker
    'x\\..\\..\\orgs\\b\\extras': 'x%5C..%5C..%5Corgs%5Cb%5Cextras', 'x%5C..%5C..%5Corgs': 'x%5C..%5C..%5Corgs', 'x/../../orgs': 'x%2F..%2F..%2Forgs',
  })) {
    assert.deepEqual(await ask(APIService.users(id)), [`/users/${part}/`, `/users/${part}/`], id)
    assert.deepEqual(await ask(APIService.orgs(id).sources(id).appendToUrl('concepts/')), [`/orgs/${part}/sources/${part}/concepts/`, `/orgs/${part}/sources/${part}/concepts/`], id)
  }
})

test('an id of one or two dots is refused, because it would be a step in the path', async () => {
  for(const id of ['.', '..', '%2e', '%2E', '%2e%2e', '%2E%2E', '%2e%2E', '.%2e', '%2E.'])
    for(const service of [() => APIService.users(id), () => APIService.users(id).appendToUrl('events/'), () => APIService.orgs(id).sources('B'), () => APIService.orgs('A').sources(id).appendToUrl('concepts/')]) {
      assert.equal(await service().get(), 'Refused a request outside the OCL API', id)
      assert.ok(await service().get(null, null, {}, true) instanceof Error, id)
      await assert.rejects(service().request('GET', null, null, {}), /Refused/, id)
    }
  assert.deepEqual(sent, [])
})

test('an id with dots in it is one part of the path', async () => {
  for(const id of ['...', '.a', 'a..', 'a..b', 'v1.0', '1D62.1', '2.16.840.1', '..%'])
    assert.equal((await ask(APIService.orgs('A').sources(id)))[1], `/orgs/A/sources/${encodeURIComponent(id)}/`, id)
})

test('a path keeps the ids in it as they are, and a backslash stays inside its part', async () => {
  for(const id of ['116128', 'a b', 'a%20b', 'a%2Fb', 'a%252Fb', '100%25', 'A00.0', 'v1.0', '2.16.840.1'])
    for(const service of [APIService.new().overrideURL(`/orgs/A/sources/B/concepts/${id}/`), APIService.new().overrideURL('/orgs/A/sources/B/').appendToUrl(`concepts/${id}/`)])
      assert.equal((await ask(service))[0], `/orgs/A/sources/B/concepts/${id}/`)
  assert.equal((await ask(APIService.new().overrideURL('/orgs/a\\..\\b/')))[1], '/orgs/a%5C..%5Cb/')
  assert.equal((await ask(APIService.new().overrideURL('/orgs/').appendToUrl('a\\..\\b/')))[1], '/orgs/a%5C..%5Cb/')
})

test('a full address on the API works as it is', async () => {
  await APIService.new().overrideURL(`${API}/orgs/CIEL/`).get()
  assert.deepEqual(sent.map(({url, token}) => [url, token]), [[`${API}/orgs/CIEL/`, 'Token a-token']])
})

for(const signedIn of [true, false]) test(`an address that is not on the API is refused ${signedIn ? 'with' : 'without'} a token, and fails as a request that never got there`, async () => {
  if(!signedIn)
    delete saved.token
  for(const url of ELSEWHERE) {
    assert.equal(await APIService.new().overrideURL(url).get(), 'Refused a request outside the OCL API', String(url))
    assert.ok(await APIService.new().overrideURL(url).appendToUrl('versions/').get(null, null, {}, true) instanceof Error, String(url))
    await assert.rejects(APIService.new().overrideURL(url).request('GET', null, null, {responseType: 'blob'}), /Refused/, String(url))
  }
  assert.deepEqual(sent, [])
})

test('the token is checked again when the request is sent', async () => {
  const service = APIService.new()
  service.URL = 'https://elsewhere.example/orgs/'
  assert.equal(await service.get(), 'Refused a request outside the OCL API')
  await assert.rejects(service.request('GET', null, 'another-token', {}), /Refused/)
  assert.deepEqual(sent, [])
  // A caller's config keeps what it says about the answer, and changes nothing about where the request goes
  await APIService.new().request('GET', null, null, {baseURL: 'https://elsewhere.example', url: '/orgs/', responseType: 'blob'})
  assert.deepEqual(sent, [{url: `${API}/new/`, token: 'Token a-token', responseType: 'blob'}])
})

test('the token goes to the API by whole origin: scheme, host and port', async () => {
  for(const url of ['http://api.example.org/', 'https://api.example.org:8443/', 'https://api.example.org.elsewhere.example/', 'https://api.example.orgs/', 'https://api.example.org@elsewhere.example/', 'https://app.example.org/'])
    assert.equal(await read(url), 'Refused a request outside the OCL API', url)
  assert.deepEqual(sent, [])
})

// A server on this machine, and the requests that reach it
const agents = []
const serve = async (t, answer) => {
  const requests = []
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request)
      body += chunk
    requests.push({method: request.method, url: request.url, token: request.headers.authorization, body})
    agents.push(request.headers['user-agent'])
    answer(response)
  }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  return {url: `http://127.0.0.1:${server.address().port}`, requests}
}

Object.entries({ANALYTICS_API: 'analytics server', AI_ASSISTANT_API_URL: 'OCL AI Assistant'}).forEach(([setting, name]) => {
  test(`the token also goes to the ${name} set for the app, and nowhere near it`, async t => {
    const server = await serve(t, response => response.end('{"total": 42}'))
    window[setting] = server.url
    assert.deepEqual((await read(`${server.url}/a/?b=1`)).data, {total: 42})
    const service = APIService.new()
    service.URL = `${server.url}/a/$invoke/`
    assert.deepEqual((await service.request('POST', {variables: 1}, null, {headers: {'X-OCL-Request-Source': 'test'}})).data, {total: 42})
    assert.equal((await APIService.new().head.call(Object.assign(APIService.new(), {URL: `${server.url}/a/`}))).status, 200)
    assert.deepEqual(server.requests, [
      {method: 'GET', url: '/a/?b=1', token: 'Token a-token', body: ''},
      {method: 'POST', url: '/a/$invoke/', token: 'Token a-token', body: '{"variables":1}'},
      {method: 'HEAD', url: '/a/', token: 'Token a-token', body: ''},
    ])
    assert.ok(agents.every(agent => !/axios/.test(agent)), agents.join())

    const { port } = new URL(server.url)
    // The same host with another scheme, port or name, and what a value joined straight onto the address could make
    for(const url of [`https://127.0.0.1:${port}/`, `http://127.0.0.1:${port - 1}/`, `http://localhost:${port}/`, `${server.url}@elsewhere.example/`, `${server.url}.elsewhere.example/`, `${server.url}0/`])
      assert.equal(await read(url), 'Refused a request outside the OCL API', url)
    // It's not the API: overrideURL never takes its address
    assert.equal(await APIService.new().overrideURL(`${server.url}/a/`).get(), 'Refused a request outside the OCL API')
    assert.equal(server.requests.length, 3)
    assert.deepEqual(sent, [])
  })

  test(`a redirect from the ${name} is not followed`, async t => {
    const elsewhere = await serve(t, response => response.end('{}'))
    const server = await serve(t, response => { response.writeHead(307, {Location: `${elsewhere.url}/taken/`}); response.end() })
    window[setting] = server.url
    assert.equal(await read(`${server.url}/a/`), 'Network Error')
    assert.equal(server.requests.length, 1)
    assert.deepEqual(elsewhere.requests, [])
  })

  test(`with no ${name} set, or an address that cannot be read, there is no exception`, async () => {
    for(const unset of ['', undefined, null, ' ', 'other.example.org', '/other', '//other.example.org', 'https://', 'https:///other.example.org/a', 'https:\\\\other.example.org', 'https://[', 'data:,', 'about:blank', {toString: () => 'https://other.example.org'}]) {
      window[setting] = unset
      for(const url of ['https://other.example.org/', 'https://app.example.org/', 'https://app.example.org/other', 'data:,', 'about:blank', '/', ''])
        assert.equal(await read(url), 'Refused a request outside the OCL API', `${unset} ${url}`)
    }
    assert.deepEqual(sent, [])
  })
})

test('asked as a visitor, a refusal is an answer: the request is the same, and nobody is sent to sign in', async () => {
  const answer = axios.defaults.adapter
  const refusal = Object.assign(new Error('Request failed'), {response: {status: 401, data: {detail: 'x'}}})
  const asked = []
  axios.defaults.adapter = config => {
    asked.push([axios.getUri(config), config.headers.Authorization])
    return Promise.reject(refusal)
  }
  try {
    delete saved.token
    window.location.href = 'https://app.example.org/orgs/A/sources/B/v1/'
    assert.equal(await APIService.new().overrideURL('/orgs/A/sources/B/v1/').getAsVisitor({verbose: true}), refusal)
    assert.deepEqual(asked, [[`${API}/orgs/A/sources/B/v1/?verbose=true`, undefined]])
    assert.equal(window.location.href, 'https://app.example.org/orgs/A/sources/B/v1/')
  } finally {
    axios.defaults.adapter = answer
  }
  assert.equal((await APIService.new().overrideURL('/orgs/A/sources/B/v1/').getAsVisitor()).status, 200)
  saved.token = 'a-token'
  await APIService.new().overrideURL('/orgs/A/sources/B/v1/').getAsVisitor()
  assert.deepEqual(sent.map(({ token }) => token), [undefined, 'Token a-token'])
})

test('a request with no token can go elsewhere', async () => {
  delete saved.token
  const service = APIService.new()
  service.URL = 'https://elsewhere.example/fhir/'
  await service.get()
  assert.deepEqual(sent.map(({url, token}) => [url, token]), [['https://elsewhere.example/fhir/', undefined]])
})

test('a server chosen in the app is the API', async () => {
  saved.server = JSON.stringify({id: 2, url: 'https://api.qa.example.org'})
  await APIService.new().overrideURL('/orgs/CIEL/').get()
  assert.deepEqual(sent.map(({url, token}) => [url, token]), [['https://api.qa.example.org/orgs/CIEL/', 'Token a-token']])
  assert.equal(await APIService.new().overrideURL(`${API}/orgs/CIEL/`).get(), 'Refused a request outside the OCL API')
})

test('comparing versions loads a version on the API only', async () => {
  for(const url of ELSEWHERE)
    assert.equal(await fetchVersion(url), null, String(url))
  assert.deepEqual(sent, [])
  assert.deepEqual(await fetchVersion('/orgs/CIEL/sources/CIEL/v1/'), {id: 'v1'})
})
