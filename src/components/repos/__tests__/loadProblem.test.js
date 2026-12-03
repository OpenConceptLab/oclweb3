import test from 'node:test'
import assert from 'node:assert/strict'

import { parseRepoPath } from '../../../common/repoRoute.js'

const { asksForVersion, getAskedVersion, getLoadProblem, getVersionNotShown, FAILED, UNAVAILABLE } = await import('../loadProblem.js')

const HEAD = {url: '/orgs/MyOrg/sources/MySource/', version: 'HEAD'}
const LATEST = {url: '/orgs/MyOrg/sources/MySource/', version: 'v2'}
const ok = data => ({status: 200, data})
// what a request gives back when the API refuses it, and when nothing answers
const refused = status => ({response: {status, data: {detail: 'x'}}})
const NO_ANSWER = {message: 'Network Error'}

test('a version that does not exist and one that may not be seen are the same problem; anything else may pass', () => {
  assert.deepEqual([404, 403, 401].map(getLoadProblem), [UNAVAILABLE, UNAVAILABLE, UNAVAILABLE])
  assert.deepEqual([500, 502, 503, 504, 429, undefined].map(getLoadProblem), Array(6).fill(FAILED))
})

test('an address asks for a version when it names one other than HEAD', () => {
  const asks = path => asksForVersion(parseRepoPath(`/orgs/MyOrg/sources/MySource/${path}`))
  assert.deepEqual(['v1/', 'v1/concepts/1/', 'latest/'].map(asks), [true, true, true])
  assert.deepEqual(['', 'HEAD/', 'concepts/1/', 'versions/'].map(asks), [false, false, false, false])
})

test('only what could be a version\'s id is shown as its name', () => {
  const name = version => getAskedVersion({version})
  assert.deepEqual(['2.82', 'v2026-11-29', 'a_b@c', '1.2+b.4', 'v%2E1'].map(name), ['2.82', 'v2026-11-29', 'a_b@c', '1.2+b.4', 'v.1'])
  assert.deepEqual(['Call%20us%20now', 'a%2Fb', '%3Cb%3E', '%E0%A4%A', ''].map(name), ['', '', '', '', ''])
})

test('a version that is unavailable offers the latest release this person can open, or else HEAD', () => {
  const offer = latestResponse => getVersionNotShown({problem: UNAVAILABLE, repoResponse: ok(HEAD), latestResponse})
  assert.deepEqual(offer(ok(LATEST)), {problem: UNAVAILABLE, repo: HEAD, latestRelease: 'v2'})
  ;[401, 403, 404].forEach(status => assert.deepEqual(offer(refused(status)), {problem: UNAVAILABLE, repo: HEAD, latestRelease: null}, status))
})

test('what the server could not answer can be tried again, the latest release included', () => {
  const failed = {problem: FAILED, latestRelease: null}
  assert.deepEqual(getVersionNotShown({problem: FAILED, repoResponse: ok(HEAD), latestResponse: ok(LATEST)}), {...failed, repo: HEAD})
  ;[refused(500), NO_ANSWER].forEach(response => {
    assert.deepEqual(getVersionNotShown({problem: UNAVAILABLE, repoResponse: ok(HEAD), latestResponse: response}), {...failed, repo: HEAD})
    assert.deepEqual(getVersionNotShown({problem: UNAVAILABLE, repoResponse: response, latestResponse: ok(LATEST)}), {...failed, repo: null})
  })
})

test('a repository that is refused keeps its own error page, whatever the problem with the version', () => {
  [UNAVAILABLE, FAILED].forEach(problem => [403, 404].forEach(status => {
    assert.deepEqual(getVersionNotShown({problem, repoResponse: refused(status), latestResponse: refused(status)}), {status})
  }))
})
