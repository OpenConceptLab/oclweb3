/* global globalThis */
import test from 'node:test'
import assert from 'node:assert/strict'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = globalThis.window || {location: {origin: 'http://localhost', pathname: '/orgs/O/collections/C/'}}
const APIService = loadModule('services/APIService').default
const i18n = loadModule('i18n/config').default
await i18n.changeLanguage('en')
const { VersionFormBase } = loadModule('components/repos/VersionForm')

const HEAD = {type: 'Collection', id: 'C', short_code: 'C', version: 'HEAD', url: '/orgs/O/collections/C/'}

const getForm = () => {
  const alerts = [], closes = []
  const form = new VersionFormBase({t: i18n.t.bind(i18n), resource: 'collection', resourceType: 'collection', version: HEAD, writeURL: HEAD.url, onClose: saved => closes.push(saved)})
  form.context = {setAlert: alert => alerts.push(alert), toggles: {EXPANSION_LOCKED_REPO_VERSION_TOGGLE: true}}
  form.setState = (state, callback) => { form.state = {...form.state, ...(typeof state === 'function' ? state(form.state) : state)}; callback?.() }
  form.state.fields.id.value = 'v2'
  form.state.fields.description.value = 'v2'
  return {form, alerts, closes}
}

test("a refused parameters_from says OCL can't take HEAD's parameters, with the API's reason, and the screen stays open", () => {
  const {form, alerts, closes} = getForm()
  const done = form.handleSubmitResponse({expansion: {parameters_from: ["HEAD has no default expansion to take parameters from."]}})
  assert.equal(Boolean(done), false)
  assert.deepEqual(closes, [])
  assert.equal(alerts[0].severity, 'error')
  assert.equal(alerts[0].message, "OCL can't take HEAD's parameters: HEAD has no default expansion to take parameters from.")
})

test("a 409 while HEAD's default is building shows the API's detail, and the screen stays open", () => {
  const {form, alerts, closes} = getForm()
  const detail = "/orgs/O/collections/C/HEAD/expansions/e/ is being built. Take its parameters once it's built."
  assert.equal(Boolean(form.handleSubmitResponse({detail})), false)
  assert.deepEqual(closes, [])
  assert.deepEqual([alerts[0].severity, alerts[0].message], ['error', detail])
})

test('a version request that finishes after its screen was closed does nothing', async () => {
  const {form, alerts, closes} = getForm()
  let answer
  const originalNew = APIService.new
  const service = {overrideURL: () => service, appendToUrl: () => service, post: () => new Promise(resolve => { answer = resolve })}
  APIService.new = () => service
  try {
    const sent = form.submit({mnemonic: 'e', parameters_from: 'HEAD'})
    form.onExpansionDialogClose()
    answer({status: 201, data: {}})
    assert.equal(await sent, false)
    assert.deepEqual([closes, alerts], [[], []])
    const again = form.submit({mnemonic: 'e', parameters_from: 'HEAD'})
    answer({status: 201, data: {}})
    assert.equal(await again, true)
    assert.deepEqual(closes, [true])
  } finally {
    APIService.new = originalNew
  }
})
