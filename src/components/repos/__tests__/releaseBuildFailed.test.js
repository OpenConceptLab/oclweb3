/* global globalThis */
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

import { loadComponent, loadModule } from '../../../common/__tests__/loadComponent.js'

const axios = createRequire(import.meta.url)('axios')
const API = 'https://api.example.org'
globalThis.window = {location: {origin: 'https://app.example.org'}, API_URL: API}
globalThis.localStorage = {getItem: () => null}

const APIService = loadComponent('services/APIService')
const { readBuildState, nextBuildState } = loadModule('hooks/useDefaultExpansionProcessing')
const { getReleaseError } = loadModule('components/repos/defaultExpansion')

const V2 = '/orgs/OCL/collections/C/v2/'
const EXPANSION = `${V2}expansions/autoexpand-v2/`
const REBUILD = "This version's expansion failed to build. Rebuild it, then release the version."

// what the API answers, by path; anything else fails as the network does
let answers
axios.defaults.adapter = config => {
  const answer = answers[axios.getUri({...config, params: undefined}).replace(API, '')]
  if(answer?.status === 200) return Promise.resolve({...answer, headers: {}, config})
  const error = new Error(answer ? `Request failed with status code ${answer.status}` : 'Network Error')
  if(answer) error.response = {...answer, headers: {}, config}
  return Promise.reject(error)
}
const expansion = (processing, build_failed_at) => {
  answers[`${EXPANSION}processing/`] = {status: 200, data: processing}
  answers[EXPANSION] = {status: 200, data: {url: EXPANSION, is_processing: processing, build_failed_at}}
}

beforeEach(() => { answers = {} })

test('an expansion that failed its last build reads as failed, and as built once a rebuild succeeds', async () => {
  expansion(false, '2026-12-01T10:00:00Z')
  assert.deepEqual(await readBuildState(EXPANSION), {processing: false, buildFailed: true})
  expansion(true, '2026-12-01T10:00:00Z')
  assert.deepEqual(await readBuildState(EXPANSION), {processing: true, buildFailed: null})
  expansion(false, null)
  assert.deepEqual(await readBuildState(EXPANSION), {processing: false, buildFailed: false})
})

test('the failure stands through the rebuild and clears when it succeeds, and a failed read keeps the last answer', () => {
  const start = {url: null, processing: false, buildFailed: false, confirmed: false}
  const failed = nextBuildState(start, EXPANSION, {processing: false, buildFailed: true})
  assert.deepEqual(failed, {url: EXPANSION, processing: false, buildFailed: true, unsettled: false, confirmed: true})
  const rebuilding = nextBuildState(failed, EXPANSION, {processing: true, buildFailed: null})
  assert.deepEqual([rebuilding.processing, rebuilding.buildFailed], [true, true])
  const rebuilt = nextBuildState(rebuilding, EXPANSION, {processing: false, buildFailed: false})
  assert.deepEqual([rebuilt.processing, rebuilt.buildFailed], [false, false])
  assert.deepEqual(nextBuildState(failed, EXPANSION, {processing: null, buildFailed: null}), failed)
  // with no answer yet, a failed read counts as built
  assert.deepEqual(nextBuildState(start, EXPANSION, {processing: null, buildFailed: null}),
    {url: EXPANSION, processing: false, buildFailed: false, unsettled: false, confirmed: true})
})

test("a rebuild that ends while its expansion can't be read keeps being read until it can, then releases", async () => {
  const rebuilding = {url: EXPANSION, processing: true, buildFailed: true, unsettled: false, confirmed: true}
  answers[`${EXPANSION}processing/`] = {status: 200, data: false}
  answers[EXPANSION] = {status: 500, data: {}}
  const unread = nextBuildState(rebuilding, EXPANSION, await readBuildState(EXPANSION))
  assert.deepEqual([unread.processing, unread.buildFailed, unread.unsettled], [false, true, true])
  expansion(false, null)
  const rebuilt = nextBuildState(unread, EXPANSION, await readBuildState(EXPANSION))
  assert.deepEqual([rebuilt.processing, rebuilt.buildFailed, rebuilt.unsettled], [false, false, false])
  // a status read that fails meanwhile keeps the retry going
  delete answers[`${EXPANSION}processing/`]
  const statusUnread = nextBuildState(unread, EXPANSION, await readBuildState(EXPANSION))
  assert.deepEqual([statusUnread.processing, statusUnread.buildFailed, statusUnread.unsettled], [false, true, true])
  expansion(false, null)
  const settled = nextBuildState(statusUnread, EXPANSION, await readBuildState(EXPANSION))
  assert.deepEqual([settled.buildFailed, settled.unsettled], [false, false])
  // a read that fails with no failure on record holds nothing, so it isn't read again
  assert.equal(nextBuildState({...rebuilding, buildFailed: false}, EXPANSION, {processing: false, buildFailed: null}).unsettled, false)
})

test("a release the API still refuses with a 409 says the API's own reason", async () => {
  answers[V2] = {status: 409, data: {detail: REBUILD}}
  const response = await APIService.new().overrideURL(V2).put({released: true})
  assert.equal(getReleaseError(key => key, response), REBUILD)
})
