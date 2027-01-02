/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = globalThis.window || {location: {origin: 'http://localhost', pathname: '/orgs/O/collections/C/'}}
const APIService = loadModule('services/APIService').default
const { readHeadForNewVersion } = loadModule('components/repos/NewVersionExpansion')
const { HEAD_READ } = loadModule('components/repos/expansionReads')
const { HEAD, getCreatePayload, getNewVersionScreen, getPresetParameters } = loadModule('components/repos/newExpansionPresets')

const COLLECTION_URL = '/orgs/O/collections/C/'
const HEAD_URL = `${COLLECTION_URL}HEAD/`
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

const LIST_URL = `${HEAD_URL}expansions/`
const SUMMARY = {status: 200, data: {url: COLLECTION_URL, expansion_url: DEFAULT_URL}}
const read = answers => withAnswers({[COLLECTION_URL]: SUMMARY, ...answers}, () => readHeadForNewVersion(COLLECTION_URL))

test("a page that leaves out HEAD's default reads it by its URL, and New Version starts on Same as HEAD", async () => {
  const {read: answer, asked} = await read({[LIST_URL]: {status: 200, data: PAGE}, [DEFAULT_URL]: {status: 200, data: DEFAULT}})
  assert.deepEqual(asked, [COLLECTION_URL, LIST_URL, DEFAULT_URL])
  const screen = getNewVersionScreen(answer, answer.headExpansionURL)
  assert.equal(screen.headDefault.url, DEFAULT_URL)
  assert.equal(screen.start.preset, HEAD)
  const {fields, hidden} = getPresetParameters(screen.start.preset, screen.start.base)
  assert.deepEqual(getCreatePayload({mnemonic: 'e', fields, hidden, preset: screen.start.preset, base: screen.start.base}), {mnemonic: 'e', parameters_from: 'HEAD'})
})

test("HEAD's default read by its URL failing, or HEAD's own read failing, is a failed read: no screen, so no None start and no payload", async () => {
  for(const answer of [new Error('timeout'), {status: 500, data: {detail: 'Server error'}}, {status: 200, data: {...DEFAULT, url: `${LIST_URL}other/`}}, 'Not found.']) {
    const byURL = await read({[LIST_URL]: {status: 200, data: PAGE}, [DEFAULT_URL]: answer})
    assert.deepEqual([byURL.read.state, byURL.read.expansions], [HEAD_READ.failed, null])
    assert.equal(getNewVersionScreen(byURL.read, DEFAULT_URL), null)
    const summary = await read({[COLLECTION_URL]: answer, [LIST_URL]: {status: 200, data: [DEFAULT]}})
    assert.deepEqual(summary.read, {state: HEAD_READ.failed, expansions: null})
    assert.deepEqual(summary.asked, [COLLECTION_URL])
  }
})

test("HEAD's default is the one HEAD names when the screen opens, not the one the page loaded with", async () => {
  const OLD_URL = `${LIST_URL}e-1/`
  const {read: answer} = await withAnswers({[COLLECTION_URL]: SUMMARY, [LIST_URL]: {status: 200, data: [PAGE[0], DEFAULT]}}, () => readHeadForNewVersion(COLLECTION_URL))
  assert.equal(answer.headExpansionURL, DEFAULT_URL)
  assert.notEqual(getNewVersionScreen(answer, answer.headExpansionURL).headDefault.url, OLD_URL)
})

test("a page with HEAD's default, or no default, reads nothing more", async () => {
  const listed = await read({[LIST_URL]: {status: 200, data: [...PAGE.slice(0, 5), DEFAULT]}})
  assert.deepEqual(listed.asked, [COLLECTION_URL, LIST_URL])
  assert.equal(getNewVersionScreen(listed.read, listed.read.headExpansionURL).start.preset, HEAD)
  const none = await withAnswers({[COLLECTION_URL]: {status: 200, data: {url: COLLECTION_URL, expansion_url: null}}, [LIST_URL]: {status: 200, data: PAGE}},
    () => readHeadForNewVersion(COLLECTION_URL))
  assert.deepEqual(none.asked, [COLLECTION_URL, LIST_URL])
  assert.equal(getNewVersionScreen(none.read, none.read.headExpansionURL).start.preset, 'none')
})
