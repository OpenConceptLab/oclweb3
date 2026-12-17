/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = globalThis.window || {location: {origin: 'http://localhost', pathname: '/orgs/O/collections/C/'}}
const APIService = loadModule('services/APIService').default
const { readWithHeadDefault } = loadModule('components/repos/NewVersionExpansion')
const { HEAD_READ } = loadModule('components/repos/expansionReads')
const { HEAD, getCreatePayload, getNewVersionScreen, getPresetParameters } = loadModule('components/repos/newExpansionPresets')

const HEAD_URL = '/orgs/O/collections/C/HEAD/'
const DEFAULT_URL = `${HEAD_URL}expansions/e-101/`
const PAGE = Array.from({length: 100}, (_, index) => ({url: `${HEAD_URL}expansions/e-${index + 1}/`, mnemonic: `e-${index + 1}`, parameters: {}}))
const DEFAULT = {url: DEFAULT_URL, mnemonic: 'e-101', parameters: {activeOnly: true}}

// reads answered by URL: {url: answer}, an Error for a rejected read; the URLs asked for are kept in order
const withAnswers = async (answers, read) => {
  const asked = []
  const originalNew = APIService.new
  APIService.new = () => {
    const request = {url: ''}
    const service = {
      overrideURL: url => { request.url = url; return service },
      appendToUrl: path => { request.url += path; return service },
      get: () => {
        asked.push(request.url)
        const answer = answers[request.url]
        return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)
      },
    }
    return service
  }
  try {
    return {read: await read(), asked}
  } finally {
    APIService.new = originalNew
  }
}

test("a page that leaves out HEAD's known default reads it by its URL, and New Version starts on Same as HEAD", async () => {
  const {read, asked} = await withAnswers({
    [`${HEAD_URL}expansions/`]: {status: 200, data: PAGE}, [DEFAULT_URL]: {status: 200, data: DEFAULT},
  }, () => readWithHeadDefault(HEAD_URL, DEFAULT_URL))
  assert.deepEqual(asked, [`${HEAD_URL}expansions/`, DEFAULT_URL])
  const screen = getNewVersionScreen(read, DEFAULT_URL)
  assert.equal(screen.headDefault.url, DEFAULT_URL)
  assert.equal(screen.start.preset, HEAD)
  const {fields, hidden} = getPresetParameters(screen.start.preset, screen.start.base)
  assert.deepEqual(getCreatePayload({mnemonic: 'e', fields, hidden, preset: screen.start.preset}), {mnemonic: 'e', parameters_from: 'HEAD'})
})

test("HEAD's default read by its URL failing is a failed read: no screen, so no None start and no payload", async () => {
  for(const answer of [new Error('timeout'), {status: 500, data: {detail: 'Server error'}}, {status: 200, data: {...DEFAULT, url: `${HEAD_URL}expansions/other/`}}, 'Not found.']) {
    const {read} = await withAnswers({[`${HEAD_URL}expansions/`]: {status: 200, data: PAGE}, [DEFAULT_URL]: answer},
      () => readWithHeadDefault(HEAD_URL, DEFAULT_URL))
    assert.deepEqual(read, {state: HEAD_READ.failed, expansions: null})
    assert.equal(getNewVersionScreen(read, DEFAULT_URL), null)
  }
})

test("a page with HEAD's default, or no default known, reads nothing more", async () => {
  const listed = await withAnswers({[`${HEAD_URL}expansions/`]: {status: 200, data: [...PAGE.slice(0, 5), DEFAULT]}},
    () => readWithHeadDefault(HEAD_URL, DEFAULT_URL))
  assert.deepEqual(listed.asked, [`${HEAD_URL}expansions/`])
  assert.equal(getNewVersionScreen(listed.read, DEFAULT_URL).start.preset, HEAD)
  const none = await withAnswers({[`${HEAD_URL}expansions/`]: {status: 200, data: PAGE}}, () => readWithHeadDefault(HEAD_URL, null))
  assert.deepEqual(none.asked, [`${HEAD_URL}expansions/`])
  assert.equal(getNewVersionScreen(none.read, null).start.preset, 'none')
})
