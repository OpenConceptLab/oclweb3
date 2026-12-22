/* global globalThis */
import assert from 'node:assert/strict'
import test from 'node:test'
import { loadModule } from '../../../common/__tests__/loadComponent.js'

globalThis.window = {location: {origin: 'http://localhost'}}

const APIService = loadModule('services/APIService').default
const MappingForm = loadModule('components/mappings/MappingForm').default

const SOURCE = {id: 'Labs', url: '/orgs/WHO/sources/Labs/'}
const MAPPING = {
  id: '7', map_type: 'SAME-AS', url: `${SOURCE.url}mappings/7/`,
  from_concept_url: '/orgs/WHO/sources/Labs/concepts/A/', from_concept_code: 'A', from_concept_name: 'Concept A',
  from_source_url: '/orgs/WHO/sources/Labs/',
  to_concept_url: '/orgs/WHO/sources/Labs/concepts/B/', to_concept_code: 'B', to_concept_name: 'Concept B',
  to_source_url: '/orgs/WHO/sources/Labs/',
}
const PICKED = {
  from: {id: 'X', url: '/orgs/CIEL/sources/CIEL/concepts/X/', display_name: 'Concept X', source_url: '/orgs/CIEL/sources/CIEL/'},
  to: {id: 'Y', url: '/users/me/sources/Mine/concepts/Y/', display_name: 'Concept Y'},
}

const withAPI = (service, callback) => {
  const originalNew = APIService.new
  APIService.new = () => service
  try {
    return callback()
  } finally {
    APIService.new = originalNew
  }
}

const getEditForm = () => {
  const sent = {}
  const service = {
    overrideURL: () => service,
    appendToUrl: () => service,
    get: () => new Promise(() => {}),
    put: payload => { sent.payload = payload; return new Promise(() => {}) },
    post: payload => { sent.payload = payload; return new Promise(() => {}) },
  }
  const component = new MappingForm({t: key => key, edit: true, mapping: MAPPING, source: SOURCE, onClose: () => {}})
  component.setState = (state, callback) => {
    const update = typeof state === 'function' ? state(component.state) : state
    component.state = {...component.state, ...update}
    callback?.()
  }
  component.setFieldsForEdit()
  component.state.fields.comment.value = 'Picked other concepts'
  withAPI(service, () => component.toggleAdvanced())
  assert.equal(component.state.advanced, false)
  component.submit = () => {
    withAPI(service, () => component.onSubmit({preventDefault: () => {}, stopPropagation: () => {}}))
    return sent.payload
  }
  return component
}

test('submitting from the basic view sends the URL, code and source URL of the concepts picked there', () => {
  const component = getEditForm()
  component.onConceptSelect('from', PICKED.from)
  component.onConceptSelect('to', PICKED.to)
  const payload = component.submit()
  assert.ok(payload, 'the form submits')
  assert.deepEqual(
    [payload.from_concept_url, payload.from_concept_code, payload.from_concept_name, payload.from_source_url],
    [PICKED.from.url, 'X', 'Concept X', '/orgs/CIEL/sources/CIEL/']
  )
  assert.deepEqual(
    [payload.to_concept_url, payload.to_concept_code, payload.to_concept_name, payload.to_source_url],
    [PICKED.to.url, 'Y', 'Concept Y', '/users/me/sources/Mine/']
  )
})

test('clearing a concept in the basic view leaves none of its code behind', () => {
  const component = getEditForm()
  component.onConceptSelect('to', null)
  const { fields } = component.state
  assert.deepEqual(
    [fields.to_concept_url.value, fields.to_concept_code.value, fields.to_concept_name.value, fields.to_source_url.value],
    ['', '', '', SOURCE.url]
  )
})
