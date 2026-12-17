import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const i18next = (await import('i18next')).default
const {
  ADD_OUTCOMES, TRANSFORM_OUTCOMES, getAddOutcomeKey, getAddOutcomes, groupOutcomes, formatAddSummary,
  formatTransformSummary, getAddDetail, describeError, getAddActions,
} = await import('../referenceOutcomeUtils.js')

const LOCALES = ['en', 'es', 'pt-BR', 'zh']
const translator = async locale => {
  const translations = JSON.parse(
    readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url)).toString())
  const i18n = i18next.createInstance()
  await i18n.init({ lng: locale, resources: { [locale]: { translation: translations } } })
  return i18n.t.bind(i18n)
}

const expression = code => `/orgs/O/sources/S/concepts/${code}/`
const included = { added: true, expression: expression(1), message: 'Example success' }
const unresolved = reason => ({ added: true, resolved: false, reason, expression: expression(2), repo_versions: ['/orgs/O/sources/S/v1/'], message: 'Example sentence' })
const duplicate = {
  added: false, expression: expression(3),
  message: { [expression(3)]: { errors: [{ description: 'Example duplicate', conflicting_references: ['/r/1/'] }] } },
}
const nameClash = {
  added: false, expression: expression(6),
  message: { [expression(6)]: { errors: [{
    description: 'Concept fully specified name must be unique for same collection and locale.',
    conflicting_concept_url: '/orgs/O/sources/S/concepts/99/', conflicting_concept_id: '99', conflicting_concept_name: 'Example name',
    conflicting_name_url: '/orgs/O/sources/S/concepts/99/names/1/', conflicting_name: 'Example name', conflicting_references: ['/r/2/'],
  }] } },
}
const invalid = { added: false, expression: expression(4), message: { [expression(4)]: { errors: [{ description: 'Example invalid' }] } } }

test('an added reference with no reason is included; each reason code is its own outcome', () => {
  assert.equal(getAddOutcomeKey(included), 'included')
  for(const reason of ['not_in_release', 'filtered_by_parameters', 'concept_version_not_found', 'filter_not_applied',
    'repository_not_found', 'valueset_not_expanded', 'not_found'])
    assert.equal(getAddOutcomeKey(unresolved(reason)), reason)
})

test('an older API with no reason, or an unknown one, falls back to its own message', () => {
  for(const reason of [undefined, 'some_future_reason']) {
    const row = { key: getAddOutcomeKey(unresolved(reason)), item: unresolved(reason) }
    assert.equal(row.key, 'saved_no_members')
    assert.equal(getAddDetail(row, key => key, String), 'Example sentence')
  }
})

test('a duplicate is already in the collection, not an error; other failures are invalid or failed saves', () => {
  assert.equal(getAddOutcomeKey(duplicate), 'already_in_collection')
  assert.equal(getAddOutcomeKey(invalid), 'invalid_reference')
  assert.equal(getAddOutcomeKey({ added: false, expression: expression(5) }), 'save_failed')
  assert.equal(describeError(invalid.message), 'Example invalid')
  assert.equal(describeError('  '), null)
})

test('outcomes come attention first, Included last, with only those that have rows', () => {
  const groups = getAddOutcomes([included, unresolved('filtered_by_parameters'), duplicate, invalid, included])
  assert.deepEqual(groups.map(group => [group.key, group.rows.length, group.attention]), [
    ['invalid_reference', 1, true],
    ['filtered_by_parameters', 1, false],
    ['already_in_collection', 1, false],
    ['included', 2, false],
  ])
  assert.equal(groups[1].color, 'info')
})

test('the add summary gives counts first, in each language', async () => {
  for(const locale of LOCALES) {
    const t = await translator(locale)
    const summary = formatAddSummary([included, included, unresolved('not_found'), invalid], t)
    assert.ok(summary.startsWith('4'), `${locale}: ${summary}`)
    assert.ok(summary.includes('3') && summary.includes('1'), `${locale}: ${summary}`)
    assert.ok(!summary.includes('{{'), `${locale}: ${summary}`)
  }
  const t = await translator('en')
  assert.equal(formatAddSummary([included, included, unresolved('not_found'), invalid], t), '4 references: 3 added, 1 not saved')
  assert.equal(formatAddSummary([included], t), '1 reference: 1 added')
})

test('when every reference is already in the collection the summary says there is nothing new to add', async () => {
  const t = await translator('en')
  const duplicates = Array(190).fill(duplicate)
  assert.equal(formatAddSummary(duplicates, t, { collection: 'MSF & Co' }), 'All 190 are already in MSF & Co. Nothing new to add.')
  assert.equal(formatAddSummary(duplicates, t), 'All 190 are already in this collection. Nothing new to add.')
  assert.equal(formatAddSummary([duplicate], t, { collection: 'C1' }), "It's already in C1. Nothing new to add.")
  for(const locale of LOCALES) {
    const tl = await translator(locale)
    for(const summary of [formatAddSummary(duplicates, tl, { collection: 'C1' }), formatAddSummary([duplicate], tl)]) {
      assert.ok(!summary.includes('{{') && !summary.includes('referenceOutcome'), `${locale}: ${summary}`)
      assert.ok(!summary.includes(tl('referenceOutcome.not_saved_count', { count: 1 }).replace('1', '').trim()), `${locale}: ${summary}`)
    }
    assert.ok(formatAddSummary(duplicates, tl, { collection: 'C1' }).includes('C1'), locale)
  }
})

test('a mixed result leads with what was added and keeps duplicates apart from real failures', async () => {
  const t = await translator('en')
  assert.equal(formatAddSummary([included, duplicate, duplicate], t), '3 references: 1 added, 2 already in collection')
  assert.equal(formatAddSummary([duplicate, invalid], t), '2 references: 1 already in collection, 1 not saved')
  assert.equal(formatAddSummary([included, duplicate, invalid], t, { collection: 'C1' }), '3 references: 1 added, 1 already in collection, 1 not saved')
  assert.equal(formatAddSummary([invalid, invalid], t), '2 references: 2 not saved')
})

test('the transform summary counts transformed, unchanged and incomplete references', async () => {
  const rows = [...Array(5).fill({ key: 'transformed' }), { key: 'already_unversioned' }, { key: 'save_failed' }]
  const t = await translator('en')
  assert.equal(formatTransformSummary(rows, t), '5 transformed, 2 unchanged')
  assert.equal(formatTransformSummary([{ key: 'change_incomplete' }], t), '1 incomplete')
  assert.deepEqual(groupOutcomes(rows, TRANSFORM_OUTCOMES).map(group => group.key), ['save_failed', 'already_unversioned', 'transformed'])
})

test('every outcome has a label and a one-line definition in each language', async () => {
  for(const locale of LOCALES) {
    const t = await translator(locale)
    for(const outcome of [...ADD_OUTCOMES, ...TRANSFORM_OUTCOMES]) {
      for(const key of [outcome.labelKey, outcome.definitionKey]) {
        const text = t(key)
        assert.notEqual(text, key, `${locale}: ${key}`)
        assert.ok(!text.includes('\n'), `${locale}: ${key}`)
      }
    }
    assert.notEqual(t('referenceOutcome.cant_transform_adds_nothing'), 'referenceOutcome.cant_transform_adds_nothing')
  }
})

test('the versions looked in keep their slashes', async () => {
  const t = await translator('en')
  const item = unresolved('not_in_release')
  assert.equal(getAddDetail({ key: 'not_in_release', item }, t, String), 'Looked in /orgs/O/sources/S/v1/')
})

test('an added exclusion is excluded, whether or not it matched anything', async () => {
  assert.equal(getAddOutcomeKey(included, { exclude: true }), 'excluded')
  assert.equal(getAddOutcomeKey(unresolved('not_found'), { exclude: true }), 'excluded')
  assert.equal(getAddOutcomeKey(duplicate, { exclude: true }), 'already_in_collection')
  assert.deepEqual(getAddOutcomes([included], { exclude: true }).map(group => [group.key, group.attention]), [['excluded', false]])
  const t = await translator('en')
  assert.equal(t('referenceOutcome.excluded'), 'Excluded')
  assert.equal(t('referenceOutcome.saved_no_members'), 'Saved, no members')
})

test('the Transform confirmation speaks of versioned references, not pinned ones', async () => {
  for(const locale of LOCALES) {
    const t = await translator(locale)
    assert.ok(!/pinned|fijad|fixad|固定/.test(t('reference.transform_confirm_body')), locale)
  }
})

test('getAddActions: Add before the request, Close beside Add after an error, Close alone once results show', () => {
  assert.deepEqual(getAddActions({ done: false, error: null }), ['add'])
  assert.deepEqual(getAddActions({ done: false, error: 'Something went wrong' }), ['close', 'add'])
  assert.deepEqual(getAddActions({ done: true, error: null }), ['close'])
})

test('a name clash with a different concept is a failure, not a duplicate', async () => {
  assert.equal(getAddOutcomeKey(nameClash), 'invalid_reference')
  const t = await translator('en')
  assert.equal(formatAddSummary([nameClash], t, { collection: 'C1' }), '1 reference: 1 not saved')
  assert.equal(formatAddSummary([duplicate, nameClash], t, { collection: 'C1' }), '2 references: 1 already in collection, 1 not saved')
  assert.equal(formatAddSummary([included, duplicate, nameClash], t), '3 references: 1 added, 1 already in collection, 1 not saved')
  for(const locale of LOCALES) {
    const tl = await translator(locale)
    const summary = formatAddSummary([nameClash, nameClash], tl, { collection: 'C1' })
    assert.ok(summary.includes(tl('referenceOutcome.not_saved_count', { count: 2 })), `${locale}: ${summary}`)
    assert.ok(!summary.includes('C1'), `${locale}: ${summary}`)
  }
})
