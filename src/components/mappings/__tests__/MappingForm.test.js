/* global globalThis, setImmediate */
import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

import { loadComponent } from '../../../common/__tests__/loadComponent.js'

const axios = createRequire(import.meta.url)('axios')
const API = 'https://api.example.org'

globalThis.window = {location: {origin: 'https://app.example.org'}, API_URL: API}
globalThis.localStorage = {getItem: () => null}

const MappingForm = loadComponent('components/mappings/MappingForm')
// after the load: a library that sees a document expects a whole one
globalThis.document = {baseURI: 'https://app.example.org/'}

const SOURCE = {url: '/orgs/MyOrg/sources/Mine/', autoid_mapping_mnemonic: 'sequential'}
const concept = (id, public_can_view, display_name = 'Malaria') => (
  {id, url: `/orgs/CIEL/sources/CIEL/concepts/${id}/`, source_url: '/orgs/CIEL/sources/CIEL/', display_name, public_can_view})
const PUBLIC = concept('1', true)
const PRIVATE = concept('2', false)
const OTHER = concept('3', true, 'Cholera')
const MINE = {id: 'Y', url: '/users/me/sources/Mine/concepts/Y/', display_name: 'Concept Y', public_can_view: false}

// Concepts are answered when a test says so; a save is kept for the test to read
let pending, saved
axios.defaults.adapter = config => {
  if(config.method !== 'get') {
    saved = JSON.parse(config.data)
    return Promise.resolve({status: 400, data: {}, headers: {}, config})
  }
  return new Promise(resolve => pending.push({url: axios.getUri({...config, params: undefined}), resolve, config}))
}
const settle = () => new Promise(resolve => setImmediate(resolve))
const answer = async () => {
  await settle()
  pending.splice(0).forEach(({url, resolve, config}) => {
    const data = [PUBLIC, PRIVATE, OTHER, MINE].find(c => url === `${API}${c.url}`)
    resolve({status: data ? 200 : 404, data, headers: {}, config})
  })
  await settle()
}

beforeEach(() => {
  pending = []
  saved = undefined
})

// The form's own handlers, with its state applied at once in place of React
const form = (props = {}) => {
  const component = new MappingForm({source: SOURCE, repo: {}, t: key => key, onClose: () => {}, ...props})
  component.setState = (update, callback) => {
    const changes = typeof update === 'function' ? update(component.state) : update
    component.state = {...component.state, ...changes}
    if(callback)
      callback()
  }
  component.context = {setAlert: () => {}}
  component.state.fields.map_type.value = 'SAME-AS'
  return component
}

const type = (component, id, value) => component.onTextFieldChange({target: {id, value}})
const value = (component, field) => component.state.fields[field].value
const submit = component => {
  saved = undefined
  component.onSubmit({preventDefault: () => {}, stopPropagation: () => {}})
  return settle().then(() => saved)
}
// A text box of the form
const element = (component, id) => {
  const find = node => {
    if(Array.isArray(node))
      return node.map(find).find(Boolean)
    if(!node?.props)
      return undefined
    return node.props.id === id ? node : find(node.props.children)
  }
  return find(component.render())
}
const box = (component, id) => element(component, id).props.value
// The author moves on from a text box
const leave = (component, id) => element(component, id).props.onBlur?.()

const pick = async (component, prefix, picked) => {
  component.onConceptSelect(prefix, picked)
  await answer()
}

const picked = async () => {
  const component = form()
  await pick(component, 'from', OTHER)
  await pick(component, 'to', PUBLIC)
  assert.equal(value(component, 'to_concept_name'), 'Malaria')
  return component
}

test('a name typed for a newly picked concept is saved, though the previous concept had the same', async () => {
  const component = await picked()
  await pick(component, 'to', PRIVATE)
  assert.equal(value(component, 'to_concept_name'), '')
  component.toggleAdvanced()
  type(component, 'to_concept_name', 'Malaria')
  assert.equal(box(component, 'to_concept_name'), 'Malaria')
  assert.equal((await submit(component)).to_concept_name, 'Malaria')
})

test('a name typed after picking another source is saved, though the previous concept had the same', async () => {
  const component = await picked()
  component.onSourceSelect('to', {url: '/orgs/CIEL/sources/CIEL/'})
  component.toggleAdvanced()
  type(component, 'to_concept_url', PRIVATE.url)
  type(component, 'to_concept_name', 'Malaria')
  assert.equal((await submit(component)).to_concept_name, 'Malaria')
})

// the first concept's URL gets its name again after another pick
for(const [how, pickAgain] of [
  ['another concept', component => pick(component, 'to', PRIVATE)],
  ['another source', component => component.onSourceSelect('to', {url: '/orgs/CIEL/sources/CIEL/'})],
]) {
  test(`after picking ${how}, the URL of the first concept fills in its name`, async () => {
    const component = await picked()
    await pickAgain(component)
    component.toggleAdvanced()
    type(component, 'to_concept_url', PUBLIC.url)
    component.toggleAdvanced()
    await answer()
    assert.equal(value(component, 'to_concept_name'), 'Malaria')
  })
}

test('names follow their concepts when the two ends are swapped before the answers arrive', async () => {
  const component = form()
  component.onConceptSelect('from', OTHER)
  component.onConceptSelect('to', PUBLIC)
  component.swapConcepts()
  await answer()
  assert.equal(value(component, 'from_concept_name'), 'Malaria')
  assert.equal(value(component, 'to_concept_name'), 'Cholera')
})

test('a changed URL empties the name box, and the old name is not saved', async () => {
  const component = await picked()
  component.toggleAdvanced()
  type(component, 'to_concept_url', PRIVATE.url)
  assert.equal(box(component, 'to_concept_name'), '')
  const payload = await submit(component)
  assert.equal(payload.to_concept_url, PRIVATE.url)
  assert.equal('to_concept_name' in payload, false)
  assert.equal(payload.from_concept_name, 'Cholera')
})

test('a URL changed back keeps its name', async () => {
  const component = await picked()
  component.toggleAdvanced()
  type(component, 'to_concept_url', PRIVATE.url)
  type(component, 'to_concept_url', PUBLIC.url)
  assert.equal(box(component, 'to_concept_name'), 'Malaria')
})

test('a saved name shows for a URL saved without its last slash', () => {
  const component = form({edit: true, mapping: {id: '7', map_type: 'SAME-AS', to_concept_url: PUBLIC.url.slice(0, -1), to_concept_name: 'Typed'}})
  component.setFieldsForEdit()
  assert.equal(box(component, 'to_concept_name'), 'Typed')
})

test('a name saved with a code alone is not saved with the URL of another concept', async () => {
  const component = form({edit: true, mapping: {id: '7', map_type: 'SAME-AS', from_concept_url: OTHER.url, to_source_url: '/orgs/CIEL/sources/CIEL/', to_concept_code: '9', to_concept_name: 'Typed'}})
  component.setFieldsForEdit()
  type(component, 'to_concept_url', PRIVATE.url)
  type(component, 'comment', 'another concept')
  assert.equal(box(component, 'to_concept_name'), '')
  const payload = await submit(component)
  assert.equal(payload.to_concept_url, PRIVATE.url)
  assert.equal('to_concept_name' in payload, false)
})

test('the name of a public concept fills in again when its URL comes back after a private one', async () => {
  const component = await picked()
  for(const to of [PRIVATE, PUBLIC]) {
    component.toggleAdvanced()
    type(component, 'to_concept_url', to.url)
    component.toggleAdvanced()
    await answer()
  }
  assert.equal(value(component, 'to_concept_name'), 'Malaria')
})

test('a changed URL takes the name of its public concept from the one answer', async () => {
  const component = form({edit: true, mapping: {id: '7', map_type: 'SAME-AS', from_concept_url: OTHER.url, to_concept_url: PRIVATE.url, to_concept_name: 'Typed'}})
  component.setFieldsForEdit()
  type(component, 'to_concept_url', PUBLIC.url)
  component.toggleAdvanced()
  await settle()
  assert.equal(pending.filter(request => request.url === `${API}${PUBLIC.url}`).length, 1)
  await answer()
  assert.equal(pending.length, 0)
  assert.equal(value(component, 'to_concept_name'), 'Malaria')
})

const LABS = '/orgs/WHO/sources/Labs/'
const editInBasicView = () => {
  const component = form({edit: true, mapping: {
    id: '7', map_type: 'SAME-AS', url: `${LABS}mappings/7/`,
    from_concept_url: `${LABS}concepts/A/`, from_concept_code: 'A', from_concept_name: 'Concept A', from_source_url: LABS,
    to_concept_url: `${LABS}concepts/B/`, to_concept_code: 'B', to_concept_name: 'Concept B', to_source_url: LABS,
  }})
  component.setFieldsForEdit()
  type(component, 'comment', 'Picked other concepts')
  component.toggleAdvanced()
  assert.equal(component.state.advanced, false)
  return component
}

test('submitting from the basic view sends the URL, code and source URL of the concepts picked there', async () => {
  const component = editInBasicView()
  await pick(component, 'from', OTHER)
  await pick(component, 'to', MINE)
  const payload = await submit(component)
  assert.deepEqual(
    [payload.from_concept_url, payload.from_concept_code, payload.from_concept_name, payload.from_source_url],
    [OTHER.url, '3', 'Cholera', '/orgs/CIEL/sources/CIEL/']
  )
  assert.deepEqual(
    [payload.to_concept_url, payload.to_concept_code, payload.to_source_url],
    [MINE.url, 'Y', '/users/me/sources/Mine/']
  )
  assert.equal('to_concept_name' in payload, false)
})

test('clearing a concept in the basic view leaves none of its code behind', () => {
  const component = editInBasicView()
  component.onConceptSelect('to', null)
  assert.deepEqual(
    ['to_concept_url', 'to_concept_code', 'to_concept_name', 'to_source_url'].map(field => value(component, field)),
    ['', '', '', LABS]
  )
})

// A new mapping in Advanced with its From concept entered
const advanced = async () => {
  const component = form()
  await pick(component, 'from', OTHER)
  component.toggleAdvanced()
  return component
}
const enter = (component, id, value) => {
  type(component, id, value)
  leave(component, id)
}
const sendsNoName = async (component, url) => {
  assert.equal(box(component, 'to_concept_name'), '')
  const payload = await submit(component)
  assert.equal(payload.to_concept_url, url)
  assert.equal('to_concept_name' in payload, false)
}

test('a name typed after its concept is not sent with a later one, and comes back with its own', async () => {
  const component = await advanced()
  enter(component, 'to_concept_url', PRIVATE.url)
  enter(component, 'to_concept_name', 'Typed')
  assert.equal((await submit(component)).to_concept_name, 'Typed')
  enter(component, 'to_concept_url', MINE.url)
  await sendsNoName(component, MINE.url)
  enter(component, 'to_concept_url', PRIVATE.url)
  assert.equal(box(component, 'to_concept_name'), 'Typed')
  assert.equal((await submit(component)).to_concept_name, 'Typed')
})

test('a name typed before its concept is that of the first one entered, not of a later one', async () => {
  const component = await advanced()
  enter(component, 'to_concept_name', 'Typed')
  type(component, 'to_concept_url', PRIVATE.url.slice(0, 10))
  type(component, 'to_concept_url', PRIVATE.url)
  leave(component, 'to_concept_url')
  assert.equal(box(component, 'to_concept_name'), 'Typed')
  enter(component, 'to_concept_url', MINE.url)
  await sendsNoName(component, MINE.url)
  enter(component, 'to_concept_url', PRIVATE.url)
  assert.equal((await submit(component)).to_concept_name, 'Typed')
})

test('a name typed before its concept stays with the one a refused save sent, though its box was never left', async () => {
  const component = await advanced()
  enter(component, 'to_concept_name', 'Typed')
  type(component, 'to_concept_url', PRIVATE.url)
  assert.equal((await submit(component)).to_concept_name, 'Typed')
  enter(component, 'to_concept_url', MINE.url)
  await sendsNoName(component, MINE.url)
})

test('a name typed before its concept is that of the first source and code entered', async () => {
  const component = await advanced()
  enter(component, 'to_source_url', PRIVATE.source_url)
  enter(component, 'to_concept_name', 'Typed')
  enter(component, 'to_source_url', LABS)
  enter(component, 'to_concept_code', '9')
  const payload = await submit(component)
  assert.deepEqual([payload.to_source_url, payload.to_concept_code, payload.to_concept_name], [LABS, '9', 'Typed'])
  enter(component, 'to_concept_url', PRIVATE.url)
  await sendsNoName(component, PRIVATE.url)
})

test('a typed name is not sent with a concept picked later, and comes back when its own is picked', async () => {
  const component = await advanced()
  enter(component, 'to_concept_url', PUBLIC.url)
  enter(component, 'to_concept_name', 'Typed')
  component.toggleAdvanced()
  await answer()
  await pick(component, 'to', PRIVATE)
  assert.equal('to_concept_name' in await submit(component), false)
  await pick(component, 'to', PUBLIC)
  assert.equal((await submit(component)).to_concept_name, 'Typed')
})

test('a name typed before its concept is that of the first one picked', async () => {
  const component = await advanced()
  enter(component, 'to_concept_name', 'Typed')
  component.toggleAdvanced()
  component.onSourceSelect('to', {url: PRIVATE.source_url})
  await pick(component, 'to', PRIVATE)
  assert.equal((await submit(component)).to_concept_name, 'Typed')
  await pick(component, 'to', MINE)
  assert.equal('to_concept_name' in await submit(component), false)
})

test('a name typed after picking only a source is that of the concept entered next', async () => {
  const component = await picked()
  component.onSourceSelect('to', {url: LABS})
  component.toggleAdvanced()
  assert.equal(box(component, 'to_concept_code'), '')
  enter(component, 'to_concept_name', 'Typed')
  enter(component, 'to_concept_url', PRIVATE.url)
  assert.equal((await submit(component)).to_concept_name, 'Typed')
})

test('a typed name comes back with its concept after another one filled in its own', async () => {
  const component = await advanced()
  enter(component, 'to_concept_url', PRIVATE.url)
  enter(component, 'to_concept_name', 'Typed')
  enter(component, 'to_concept_url', PUBLIC.url)
  component.toggleAdvanced()
  await answer()
  component.toggleAdvanced()
  assert.equal(box(component, 'to_concept_name'), 'Malaria')
  enter(component, 'to_concept_url', PRIVATE.url)
  assert.equal((await submit(component)).to_concept_name, 'Typed')
})

test('each typed name stays with its concept when the two ends are swapped', async () => {
  const component = await advanced()
  enter(component, 'from_concept_name', 'Typed from')
  enter(component, 'to_concept_url', PRIVATE.url)
  enter(component, 'to_concept_name', 'Typed to')
  component.swapConcepts()
  const payload = await submit(component)
  assert.deepEqual([payload.from_concept_name, payload.to_concept_name], ['Typed to', 'Typed from'])
  enter(component, 'to_concept_url', MINE.url)
  await sendsNoName(component, MINE.url)
  enter(component, 'to_concept_url', OTHER.url)
  assert.equal((await submit(component)).to_concept_name, 'Typed from')
})

const editing = mapping => {
  const component = form({edit: true, mapping: {id: '7', map_type: 'SAME-AS', from_concept_url: OTHER.url, from_concept_name: 'Cholera', ...mapping}})
  component.setFieldsForEdit()
  type(component, 'comment', 'another concept')
  return component
}
const byCode = () => editing({to_source_url: LABS, to_concept_code: '9', to_concept_name: 'Typed'})

test('clearing only the code of a saved concept keeps its name', async () => {
  const component = editing({to_concept_url: PRIVATE.url, to_concept_code: '2', to_source_url: PRIVATE.source_url, to_concept_name: 'Typed'})
  enter(component, 'to_concept_code', '')
  assert.equal((await submit(component)).to_concept_name, 'Typed')
  const coded = byCode()
  enter(coded, 'to_concept_code', '')
  assert.equal(box(coded, 'to_concept_name'), 'Typed')
  enter(coded, 'to_concept_code', '9')
  assert.equal((await submit(coded)).to_concept_name, 'Typed')
})

test('a concept saved by source and code is not saved with another source and no code', async () => {
  const component = byCode()
  enter(component, 'to_source_url', PRIVATE.source_url)
  enter(component, 'to_concept_code', '')
  assert.equal(await submit(component), undefined)
  assert.deepEqual(component.state.fields.to_concept_url.errors, ['mapping.concept_ref_required'])
})

for(const [change, fields] of [
  ['another source', {to_source_url: '/orgs/CIEL/sources/CIEL/'}],
  ['another code', {to_concept_code: '10'}],
  ['another code and no source', {to_source_url: '', to_concept_code: '10'}],
]) {
  test(`a name saved with a source and code is not sent with ${change}, which needs its own`, async () => {
    const component = byCode()
    Object.entries(fields).forEach(([id, value]) => enter(component, id, value))
    assert.equal(box(component, 'to_concept_name'), '')
    assert.equal(await submit(component), undefined)
    enter(component, 'to_concept_name', 'New')
    assert.equal((await submit(component)).to_concept_name, 'New')
    enter(component, 'to_source_url', LABS)
    enter(component, 'to_concept_code', '9')
    assert.equal((await submit(component)).to_concept_name, 'Typed')
  })
}

test('a name saved with a source and code stays with the URL of that code', async () => {
  const component = byCode()
  enter(component, 'to_concept_url', `${LABS}concepts/9/`)
  assert.equal((await submit(component)).to_concept_name, 'Typed')
})

test('a name saved with a code alone goes with the first source given for it, not with a later one', async () => {
  const component = editing({to_concept_code: '9', to_concept_name: 'Typed'})
  enter(component, 'to_source_url', LABS)
  assert.equal((await submit(component)).to_concept_name, 'Typed')
  enter(component, 'to_source_url', PRIVATE.source_url)
  assert.equal(box(component, 'to_concept_name'), '')
})

const sendsCode = async (component, code, name, prefix = 'to') => {
  assert.equal(box(component, `${prefix}_concept_name`), name)
  const payload = await submit(component)
  assert.deepEqual([payload.to_concept_url, payload[`${prefix}_concept_code`], payload[`${prefix}_concept_name`]], [undefined, code, name])
}
// an end with a code and no URL needs a name, so without one nothing is sent
const asksForName = async (component, prefix = 'to') => {
  assert.equal(box(component, `${prefix}_concept_name`), '')
  assert.equal(await submit(component), undefined)
}

for(const [when, fields] of [
  ['after', [['to_concept_code', '9'], ['to_concept_name', 'Name for 9']]],
  ['before', [['to_concept_name', 'Name for 9'], ['to_concept_code', '9']]],
]) {
  test(`a name typed ${when} a code alone is not sent with another code, and comes back with its own`, async () => {
    const component = await advanced()
    fields.forEach(([id, value]) => enter(component, id, value))
    enter(component, 'to_concept_code', '10')
    await asksForName(component)
    enter(component, 'to_concept_name', 'Name for 10')
    await sendsCode(component, '10', 'Name for 10')
    enter(component, 'to_concept_code', '9')
    await sendsCode(component, '9', 'Name for 9')
  })
}

test('a name sent with a code alone by a refused save is not sent with another code', async () => {
  const component = await advanced()
  enter(component, 'to_concept_name', 'Name for 9')
  type(component, 'to_concept_code', '9')
  await sendsCode(component, '9', 'Name for 9')
  enter(component, 'to_concept_code', '10')
  await asksForName(component)
})

test('a name typed for a code alone goes with its first source, not with a later one', async () => {
  const component = await advanced()
  enter(component, 'to_concept_code', '9')
  enter(component, 'to_concept_name', 'Name for 9')
  enter(component, 'to_source_url', LABS)
  await sendsCode(component, '9', 'Name for 9')
  enter(component, 'to_source_url', PRIVATE.source_url)
  await asksForName(component)
})

test('clearing the source of a code named in two sources sends neither name', async () => {
  const component = byCode()
  enter(component, 'to_source_url', PRIVATE.source_url)
  enter(component, 'to_concept_name', 'Name in B')
  enter(component, 'to_source_url', '')
  await asksForName(component)
  enter(component, 'to_source_url', PRIVATE.source_url)
  await sendsCode(component, '9', 'Name in B')
  enter(component, 'to_source_url', LABS)
  await sendsCode(component, '9', 'Typed')
})

test('a name given in one source is not sent with its code once the source was another and is cleared', async () => {
  const component = byCode()
  enter(component, 'to_source_url', PRIVATE.source_url)
  enter(component, 'to_source_url', '')
  await asksForName(component)
})

test('a name typed for another source is not sent with a saved concept that has none', async () => {
  const component = editing({to_concept_url: `${LABS}concepts/9/`, to_source_url: LABS, to_concept_code: '9'})
  enter(component, 'to_concept_url', '')
  enter(component, 'to_source_url', PRIVATE.source_url)
  enter(component, 'to_concept_name', 'Name in B')
  enter(component, 'to_source_url', '')
  await asksForName(component)
})

test('a name typed once the source is cleared is sent, and replaces the one before when the source comes back', async () => {
  const component = byCode()
  enter(component, 'to_source_url', '')
  enter(component, 'to_concept_name', 'New')
  await sendsCode(component, '9', 'New')
  enter(component, 'to_source_url', LABS)
  await sendsCode(component, '9', 'New')
})

test('clearing the URL leaves the name of the source and code beneath it', async () => {
  const component = editing({to_concept_url: `${LABS}concepts/9/`, to_source_url: LABS, to_concept_code: '9', to_concept_name: 'Typed'})
  enter(component, 'to_concept_url', '')
  await sendsCode(component, '9', 'Typed')
  enter(component, 'to_concept_url', PRIVATE.url)
  enter(component, 'to_concept_name', 'Other')
  enter(component, 'to_concept_url', '')
  await sendsCode(component, '9', 'Typed')
})

test('each end keeps its own name for the same code, also when they are swapped', async () => {
  const component = await advanced()
  enter(component, 'from_concept_url', '')
  ;[['from', 'Name in from'], ['to', 'Name in to']].forEach(([prefix, name]) => {
    enter(component, `${prefix}_source_url`, '')
    enter(component, `${prefix}_concept_code`, '9')
    enter(component, `${prefix}_concept_name`, name)
  })
  component.swapConcepts()
  await sendsCode(component, '9', 'Name in from')
  await sendsCode(component, '9', 'Name in to', 'from')
  enter(component, 'from_concept_code', '10')
  await asksForName(component, 'from')
  assert.equal(box(component, 'to_concept_name'), 'Name in from')
})
