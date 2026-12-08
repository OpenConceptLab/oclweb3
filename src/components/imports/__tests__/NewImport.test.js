import assert from 'node:assert/strict'
import test from 'node:test'
import { loadModule } from '../../../common/__tests__/loadComponent.js'

const APIService = loadModule('services/APIService').default
const { NewImport } = loadModule('components/imports/NewImport')

// What onUpload sends for an import of `type`: [the URL it overrides, the query it posts with]
const getRequest = (type, update_if_exists) => {
  const request = {}
  const service = {
    overrideURL: url => { request.url = url; return service },
    appendToUrl: () => service,
    post: (data, token, headers, query) => { request.query = query; return new Promise(() => {}) },
  }
  const originalNew = APIService.new
  APIService.new = () => service
  try {
    const component = new NewImport({t: key => key})
    component.context = {setAlert: () => {}}
    component.state = {...component.state, type, update_if_exists}
    component.setState = (state, callback) => { component.state = {...component.state, ...state}; callback?.() }
    component.onUpload()
  } finally {
    APIService.new = originalNew
  }
  return [request.url, request.query]
}

test('every way to import sends whether to update what exists', () => {
  ;['upload', 'url', 'json'].forEach(type => {
    assert.deepEqual(getRequest(type, false), ['/importers/bulk-import-parallel-inline/', {update_if_exists: 'false'}])
    assert.deepEqual(getRequest(type, true), ['/importers/bulk-import-parallel-inline/', {update_if_exists: 'true'}])
  })
  assert.deepEqual(getRequest('npm', false), ['/importers/bulk-import/', {update_if_exists: 'false'}])
  assert.deepEqual(getRequest('npm', true), ['/importers/bulk-import/', {update_if_exists: 'true'}])
})

test('an import updates what exists unless told not to', () => {
  assert.equal(new NewImport({t: key => key}).state.update_if_exists, true)
})
