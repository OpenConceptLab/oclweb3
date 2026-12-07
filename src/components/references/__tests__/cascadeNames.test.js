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

const reference = {
  reference_type: 'concepts',
  created_at: '2026-12-07T00:00:00Z',
  cascade: {method: 'sourcetoconcepts', map_types: 'Q-AND-A,CONCEPT-SET', cascade_levels: '*', return_map_types: '*'},
}

for(const language of ['en', 'es', 'pt-BR', 'zh']) {
  test(`the answers and set members cascade has one name in the form, details and filters (${language})`, async () => {
    await i18n.changeLanguage(language)
    const { reference: labels } = loadModule(`i18n/locales/${language}/translations.json`)
    const name = labels.concepts_with_answers_and_set_members
    const form = render(CascadePresetSelect, {value: 'sourcetoconcepts', onChange: () => {}})
    const details = render(ReferenceDetails, {reference})
    const filters = render(ReferenceFilters, {})

    assert.ok(form.includes(name))
    assert.ok(details.includes(`>${name}<`))
    assert.ok(filters.includes(`>${name}<`))
    assert.ok(details.includes(`>${labels.cascade_levels}<`))
    for(const html of [details, filters]) {
      assert.ok(!/sourcetoconcepts|sourcemappings|cascade_levels|Cascade Cascade/.test(html.replace(/value="[^"]*"/g, '')))
    }
  })
}
