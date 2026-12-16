import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const i18n = loadModule('i18n/config').default
const { CascadePresetSelect } = loadModule('components/common/CascadeSelector')

// The text that describes the select to a screen reader
const getDescription = (value, pinned) => {
  const html = renderToStaticMarkup(createElement(CascadePresetSelect, {value, pinned, onChange: () => {}}))
  const [, id] = html.match(/<div[^>]*role="combobox"[^>]*>/)[0].match(/aria-describedby="([^"]+)"/) || []
  return id && html.split(`id="${id}"`)[1].match(/>([^<]*)</)[1].replace(/&#x27;/g, "'")
}

test('Concepts with their answers & set members says what it covers, in each language', async () => {
  const texts = new Set()
  for(const language of ['en', 'es', 'pt-BR', 'zh']) {
    await i18n.changeLanguage(language)
    const { concepts_with_answers_and_set_members_help: help } = loadModule(`i18n/locales/${language}/translations.json`).reference
    assert.equal(getDescription('sourcetoconcepts'), help)
    assert.equal(getDescription('none'), undefined)
    texts.add(help)
  }
  assert.equal(texts.size, 4)
})

test('with a release pinned, it says why Transform is left off, in each language', async () => {
  const texts = new Set()
  for(const language of ['en', 'es', 'pt-BR', 'zh']) {
    await i18n.changeLanguage(language)
    const { concepts_with_answers_and_set_members_pinned_help: help } = loadModule(`i18n/locales/${language}/translations.json`).reference
    assert.equal(getDescription('sourcetoconcepts', true), help)
    texts.add(help)
  }
  assert.equal(texts.size, 4)
})
