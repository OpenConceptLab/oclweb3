import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadModule, loadComponent } from '../../../common/__tests__/loadComponent.js'

const i18n = loadModule('i18n/config').default
const { CascadePresetSelect } = loadModule('components/common/CascadeSelector')
const ReferenceDetails = loadComponent('components/references/ReferenceDetails')
const ReferenceFilters = loadComponent('components/repos/ReferenceFilters')

const render = (component, props) => renderToStaticMarkup(createElement(component, props)).replace(/&amp;/g, '&')
const details = cascade => render(ReferenceDetails, {reference: {reference_type: 'concepts', created_at: '2026-12-07T00:00:00Z', cascade}})
const cell = text => `>${text}<`

const preset = {method: 'sourcetoconcepts', map_types: 'Q-AND-A,CONCEPT-SET', cascade_levels: '*', return_map_types: '*'}
const custom = {method: 'sourcetoconcepts', map_types: 'SAME-AS', exclude_map_types: 'Q-AND-A,CONCEPT-SET', cascade_levels: '*'}

for(const language of ['en', 'es', 'pt-BR', 'zh']) {
  test(`only the preset is called answers and set members; custom cascades and the filter use the method's name (${language})`, async () => {
    await i18n.changeLanguage(language)
    const { reference: labels } = loadModule(`i18n/locales/${language}/translations.json`)
    const presetName = labels.concepts_with_answers_and_set_members
    const methodName = labels.mappings_and_target_concepts
    const filters = render(ReferenceFilters, {})

    assert.ok(render(CascadePresetSelect, {value: 'sourcetoconcepts', onChange: () => {}}).includes(presetName))
    assert.ok(details(preset).includes(cell(presetName)))
    assert.ok(details({...preset, cascade_levels: '*', method: 'SourceToConcepts'}).includes(cell(presetName)))
    for(const cascade of [custom, 'sourcetoconcepts', {...preset, cascade_hierarchy: false}, {...preset, map_types: 'Q-AND-A, CONCEPT-SET'}]) {
      const html = details(cascade)
      assert.ok(html.includes(cell(methodName)))
      assert.ok(!html.includes(presetName))
    }
    assert.ok(details('sourcemappings').includes(cell(labels.source_mappings)))
    assert.ok(filters.includes(cell(methodName)))
    assert.ok(!filters.includes(presetName))
    assert.ok(details(preset).includes(cell(labels.cascade_levels)))
    for(const html of [details(preset), details(custom), filters]) {
      assert.ok(!/sourcetoconcepts|sourcemappings|cascade_levels|Cascade Cascade/.test(html.replace(/value="[^"]*"/g, '')))
    }
  })
}

test('* reads All only where the API takes it as a wildcard', async () => {
  await i18n.changeLanguage('en')
  const html = details({method: 'sourcetoconcepts', map_types: '*', exclude_map_types: '*', cascade_levels: '*', return_map_types: '*'})
  const row = label => html.split(cell(label))[1].match(/<td[^>]*>([^<]*)</)[1]

  assert.equal(row('Map Types'), '*')
  assert.equal(row('Exclude Map Types'), '*')
  assert.equal(row('Levels'), 'All')
  assert.equal(row('Return Map Types'), 'All')
})
