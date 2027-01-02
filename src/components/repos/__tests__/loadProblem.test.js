import test from 'node:test'
import assert from 'node:assert/strict'

import { parseRepoPath } from '../../../common/repoRoute.js'

const { asksForVersion, getAskedName, getAskedVersion, getLoadProblem, getVersionNotShown, FAILED, UNAVAILABLE } = await import('../loadProblem.js')

const HEAD = {url: '/orgs/MyOrg/sources/MySource/', version: 'HEAD'}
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

test('a version is named with its repository, and an address without one names the repository', () => {
  const name = path => getAskedName(parseRepoPath(`/orgs/MyOrg/sources/${path}`))
  assert.deepEqual(['LOINC/2.82/', 'LOINC/2.82/concepts/1/', 'LOINC/', 'LOINC/HEAD/', 'LOINC/concepts/1/'].map(name), ['LOINC 2.82', 'LOINC 2.82', 'LOINC', 'LOINC', 'LOINC'])
  assert.deepEqual(['LOINC/Call%20us%20now/', 'Call%20us%20now/2.82/', 'Call%20us%20now/'].map(name), ['', '', ''])
})

test('a version with a problem keeps it when its repository opens', () => {
  [UNAVAILABLE, FAILED].forEach(problem => assert.deepEqual(getVersionNotShown({problem, repoResponse: ok(HEAD)}), {problem, repo: HEAD}))
})

test('a repository that does not open decides the problem, and leaves nothing to go to', () => {
  [UNAVAILABLE, FAILED].forEach(problem => {
    [401, 403, 404].forEach(status => assert.deepEqual(getVersionNotShown({problem, repoResponse: refused(status)}), {problem: UNAVAILABLE, repo: null}))
    ;[refused(500), NO_ANSWER].forEach(repoResponse => assert.deepEqual(getVersionNotShown({problem, repoResponse}), {problem: FAILED, repo: null}))
  })
})
