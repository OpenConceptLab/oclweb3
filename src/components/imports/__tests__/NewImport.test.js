/* global globalThis */
import assert from 'node:assert/strict'
import test from 'node:test'
import { loadModule } from '../../../common/__tests__/loadComponent.js'

const APIService = loadModule('services/APIService').default
const { NewImport } = loadModule('components/imports/NewImport')

// A NewImport whose state changes at once, and the request its uploads send: {url, query}
const getComponent = response => {
  const request = {}
  const service = {
    overrideURL: url => { request.url = url; return service },
    appendToUrl: () => service,
    post: (data, token, headers, query) => {
      request.query = query
      request.done = response ? Promise.resolve(response) : new Promise(() => {})
      return request.done
    },
  }
  const component = new NewImport({t: key => key, onUploadSuccess: () => {}})
  component.context = {setAlert: () => {}}
  component.setState = (state, callback) => { component.state = {...component.state, ...state}; callback?.() }
  component.upload = () => {
    const originalNew = APIService.new
    APIService.new = () => service
    try {
      component.onUpload()
    } finally {
      APIService.new = originalNew
    }
    return [request.url, request.query]
  }
  component.uploadAndWait = async () => {
    const sent = component.upload()
    await request.done
    await Promise.resolve()
    return sent
  }
  return component
}

// The rendered element named `name`, looking into children and a label's control
const findByName = (node, name) => {
  if(!node || typeof node !== 'object')
    return null
  if(Array.isArray(node))
    return node.reduce((found, child) => found || findByName(child, name), null)
  if(node.props?.name === name)
    return node
  return findByName(node.props?.control, name) || findByName(node.props?.children, name)
}

test('every way to import sends whether to update what exists', () => {
  const getRequest = (type, update_if_exists) => {
    const component = getComponent()
    component.state = {...component.state, type, update_if_exists}
    return component.upload()
  }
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

test('a package import shows Update Existing, and sends what it is set to', () => {
  globalThis.localStorage = {user: JSON.stringify({is_staff: true})}
  try {
    const component = getComponent()
    component.onTypeClick('npm')
    const checkbox = findByName(component.render(), 'update_if_exists')
    assert.ok(checkbox, 'Update Existing shows for a package')
    assert.equal(checkbox.props.checked, true)

    checkbox.props.onChange({target: {checked: false}})

    assert.equal(findByName(component.render(), 'update_if_exists').props.checked, false)
    assert.deepEqual(component.upload(), ['/importers/bulk-import/', {update_if_exists: 'false'}])
  } finally {
    delete globalThis.localStorage
  }
})

test('Update Existing stays off for the next import', async t => {
  t.mock.method(globalThis, 'setTimeout', () => {})
  globalThis.localStorage = {user: JSON.stringify({is_staff: true})}
  try {
    const component = getComponent({status: 202})
    component.onFileSelected({name: 'concepts.json', size: 1})
    findByName(component.render(), 'update_if_exists').props.onChange({target: {checked: false}})

    assert.deepEqual(await component.uploadAndWait(), ['/importers/bulk-import-parallel-inline/', {update_if_exists: 'false'}])
    assert.equal(component.state.file, null)
    assert.equal(findByName(component.render(), 'update_if_exists').props.checked, false)

    component.onFileSelected({name: 'more-concepts.json', size: 1})
    assert.deepEqual(await component.uploadAndWait(), ['/importers/bulk-import-parallel-inline/', {update_if_exists: 'false'}])
    assert.equal(findByName(component.render(), 'update_if_exists').props.checked, false)
  } finally {
    delete globalThis.localStorage
  }
})
