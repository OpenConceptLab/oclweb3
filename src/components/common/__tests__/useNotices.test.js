/* global globalThis */
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { act, createElement } from 'react'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

// A browser's storage, as far as the app uses it: its items are its own keys
class FakeStorage {
  getItem(key) { return Object.hasOwn(this, key) ? this[key] : null }
  setItem(key, value) { this[key] = String(value) }
  removeItem(key) { delete this[key] }
}

const storage = new FakeStorage()
globalThis.IS_REACT_ACT_ENVIRONMENT = true
globalThis.localStorage = storage
// and as much of a window as React needs to mount a component that renders nothing
globalThis.window = Object.assign(new EventTarget(), {
  localStorage: storage, sessionStorage: new FakeStorage(), location: {origin: 'http://localhost:4002', pathname: '/'}, HTMLIFrameElement: class {},
})

// The notices route answers with two notices that can be closed
const notice = title => ({kind: 'read_only_soon', tone: 'info', scope_type: 'account', title, reset: 'To keep editing, make it public.', dismissible: true})
const ANSWER = {status: 200, data: {notices: [notice('Your private repository “Lab Orders” becomes read-only on Jan 5'), notice('Your map project “Drugs” becomes read-only on Jan 5')]}}
const require = createRequire(import.meta.url)
const API = require.resolve('../../../services/APIService')
require.cache[API] = {id: API, filename: API, loaded: true, exports: {
  __esModule: true, default: {new: () => ({overrideURL: () => ({request: () => Promise.resolve(ANSWER)})})},
}}

const { useAccountNotices } = loadModule('components/common/useNotices')
const { getNoticeFingerprint } = loadModule('components/common/limitNoticePayload')
const { createRoot } = await import('react-dom/client')
// only now: the styling library looks for a document as it loads, and would need much more of one
globalThis.document = Object.assign(new EventTarget(), {visibilityState: 'visible', hasFocus: () => true})

const CLOSED = 'limitNoticesClosed:owner'
const titles = notices => notices.map(each => each.title.split('”')[0].split('“')[1])

test('closing a notice hides it in every tab until the next day, and keeps none of its words', async t => {
  t.mock.timers.enable({apis: ['Date', 'setTimeout'], now: new Date(2027, 0, 2, 22, 0)}) // eslint-disable-line spellcheck/spell-checker
  Object.assign(storage, {token: 'Example', user: JSON.stringify({username: 'owner'})})
  let shown
  const Probe = () => {
    shown = useAccountNotices()
    return null
  }
  const root = createRoot(Object.assign(new EventTarget(), {nodeType: 1, tagName: 'DIV', ownerDocument: globalThis.document}))
  await act(async () => root.render(createElement(Probe)))
  assert.deepEqual(titles(shown.notices), ['Lab Orders', 'Drugs'])

  // closed here: hidden, and stored as a fingerprint under the person's own key
  const [labOrders, drugs] = shown.notices
  await act(async () => shown.close(labOrders))
  assert.deepEqual(titles(shown.notices), ['Drugs'])
  assert.deepEqual(JSON.parse(storage.getItem(CLOSED)), {day: new Date().toDateString(), keys: [getNoticeFingerprint(labOrders)]})
  assert.ok(!storage.getItem(CLOSED).includes('Lab Orders'))

  // closed in another tab: hidden here at once
  storage.setItem(CLOSED, JSON.stringify({day: new Date().toDateString(), keys: [getNoticeFingerprint(labOrders), getNoticeFingerprint(drugs)]}))
  await act(async () => window.dispatchEvent(Object.assign(new Event('storage'), {key: CLOSED})))
  assert.deepEqual(shown.notices, [])

  // at midnight both show again, and the day's record goes
  await act(async () => t.mock.timers.tick(2 * 60 * 60 * 1000))
  assert.deepEqual(titles(shown.notices), ['Lab Orders', 'Drugs'])
  assert.equal(storage.getItem(CLOSED), null)

  // storage that can't keep it: the tab remembers what it closed, until the next day
  const setItem = mock.method(storage, 'setItem', () => { throw new Error('QuotaExceededError') })
  await act(async () => shown.close(drugs))
  assert.deepEqual(titles(shown.notices), ['Lab Orders'])
  assert.equal(storage.getItem(CLOSED), null)
  setItem.mock.restore()
  await act(async () => t.mock.timers.tick(24 * 60 * 60 * 1000))
  assert.deepEqual(titles(shown.notices), ['Lab Orders', 'Drugs'])

  await act(async () => root.unmount())
})
