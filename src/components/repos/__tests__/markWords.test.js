import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

import { loadModule } from '../../../common/__tests__/loadComponent.js'

const i18next = (await import('i18next')).default
const { getMark, BACK_END_REASONS } = loadModule('components/repos/expansionHealth')
const { getMarkWords, NEW_EXPANSION, REFERENCES, SIMILAR } = loadModule('components/repos/markWords')

const CURRENT = {state: 'unhealthy', freshness: 'current'}
const withReasons = (...reasons) => ({default: true, health: {state: 'unhealthy', reasons}})
const reason = (code, extra = {}) => ({code, count: 2, ...extra})
const EDITOR_ON_HEAD = {isHead: true, canEdit: true}

test('an expansion has one mark: its first problem, else its first fact', () => {
  const health = {reasons: [reason('resource_versioned_references'), reason('locked_version_deleted'), reason('unresolved_references')]}
  assert.deepEqual(getMark(CURRENT, health).map(mark => mark.id), ['unresolved_references'])
  assert.deepEqual(getMark(CURRENT, {reasons: [reason('resource_versioned_references')]}).map(mark => mark.id), ['resource_versioned_references'])
  assert.deepEqual(getMark(CURRENT, {reasons: []}), [])
  assert.deepEqual(getMark(null, health), [])
})

test("the back end's marks are hidden from owners and shown to staff", () => {
  assert.deepEqual(BACK_END_REASONS, ['unattributed_members', 'version_mismatches', 'duplicate_repo_versions', 'ambiguous_members', 'interim_resource_versions', 'version_check_failed'])
  for(const code of BACK_END_REASONS) {
    const health = {reasons: [reason(code), reason('resource_versioned_references')]}
    assert.deepEqual(getMark(CURRENT, health).map(mark => mark.id), ['resource_versioned_references'], code)
    assert.deepEqual(getMark(CURRENT, health, true).map(mark => mark.id), [code], code)
    assert.equal(getMarkWords(CURRENT, withReasons(reason(code)), EDITOR_ON_HEAD), null, code)
    assert.equal(getMarkWords(CURRENT, withReasons(reason(code)), {...EDITOR_ON_HEAD, isStaff: true}).mark.id, code)
  }
})

test("a mark's action is for an editor, and a new expansion only on HEAD", () => {
  const mixed = withReasons(reason('inconsistent_resolution', {repositories: ['/orgs/CIEL/sources/CIEL/']}))
  assert.equal(getMarkWords(CURRENT, mixed, EDITOR_ON_HEAD).action, NEW_EXPANSION)
  // another version: fix HEAD first
  const v1 = getMarkWords(CURRENT, mixed, {isHead: false, canEdit: true})
  assert.deepEqual([v1.action, v1.line.key], [null, 'repo.expansion_marks.fix_head_line'])
  // a released version stays as it is
  const released = getMarkWords(CURRENT, mixed, {released: true, canEdit: true})
  assert.deepEqual([released.action, released.line.key], [null, 'repo.expansion_marks.released_line'])
  // someone who can't edit gets the statement alone
  assert.deepEqual([getMarkWords(CURRENT, mixed, {isHead: true}).action, getMarkWords(CURRENT, mixed, {isHead: true}).line], [null, null])
  assert.equal(getMarkWords(CURRENT, withReasons(reason('unresolved_references')), EDITOR_ON_HEAD).action, REFERENCES)
  assert.equal(getMarkWords(CURRENT, withReasons(reason('system_version_unresolved')), EDITOR_ON_HEAD).action, SIMILAR)
  // a fact has no action, but deprecated references lead an editor on HEAD to References, where they're converted
  const deprecated = getMarkWords(CURRENT, withReasons(reason('resource_versioned_references')), EDITOR_ON_HEAD)
  assert.deepEqual([deprecated.action, deprecated.problem, deprecated.line.key],
    [REFERENCES, false, 'repo.expansion_marks.resource_versioned_references.line'])
  assert.equal(getMarkWords(CURRENT, withReasons(reason('resource_versioned_references')), {isHead: false, canEdit: true}).action, null)
  assert.equal(getMarkWords(CURRENT, withReasons(reason('resource_versioned_references')), {isHead: true}).action, null)
})

test('an unreleased version a reference names is released or changed, not moved by a new expansion', () => {
  const expansion = {
    ...withReasons(reason('unreleased_versions')),
    explicit_source_versions: [{short_code: 'S1', version: 'draft-a', released: false}],
  }
  expansion.health.members = {concepts: {unreleased: 3}, mappings: {unreleased: 1}}
  const words = getMarkWords(CURRENT, expansion, EDITOR_ON_HEAD)
  assert.equal(words.action, REFERENCES)
  assert.deepEqual(words.line.values, {versions: ['S1 draft-a']})
  assert.deepEqual(words.statement.values, {count: 4, members: {concepts: 3, mappings: 1}})
  delete expansion.explicit_source_versions
  assert.equal(getMarkWords(CURRENT, expansion, EDITOR_ON_HEAD).action, NEW_EXPANSION)
})

test("every mark's words are in each language, singular and plural", async () => {
  const en = JSON.parse(readFileSync(new URL('../../../i18n/locales/en/translations.json', import.meta.url)).toString())
  const keys = []
  const walk = (node, path) => Object.entries(node).forEach(([name, value]) => typeof value === 'object' ?
    walk(value, `${path}.${name}`) : keys.push(`${path}.${name.replace(/_(one|other)$/, '')}`))
  walk(en.repo.expansion_marks, 'repo.expansion_marks')
  for(const locale of ['en', 'es', 'pt-BR', 'zh']) {
    const translation = JSON.parse(readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url)).toString())
    const i18n = i18next.createInstance()
    await i18n.init({lng: locale, resources: {[locale]: {translation}}})
    for(const key of new Set(keys))
      for(const count of [1, 2, 1000000]) {
        const text = i18n.t(key, {count, members: 'm', repo: 'r', repos: 'r', versions: 'v', valueSet: 'v'})
        assert.notEqual(text, key, `${locale}: ${key} (${count})`)
        assert.ok(!text.includes('{{'), `${locale}: ${key} left a placeholder`)
      }
  }
})

test("every mark's words use keys that exist", () => {
  const en = JSON.parse(readFileSync(new URL('../../../i18n/locales/en/translations.json', import.meta.url)).toString())
  const exists = key => {
    const node = key.split('.').reduce((value, part) => value?.[part], en)
    const parent = key.split('.').slice(0, -1).reduce((value, part) => value?.[part], en)
    const last = key.split('.').pop()
    return typeof node === 'string' || typeof parent?.[`${last}_other`] === 'string'
  }
  const codes = ['unresolved_references', 'filter_not_applied', 'value_set_without_expansion', 'system_version_unresolved',
    'inconsistent_resolution', 'locked_version_deleted', 'ambiguous_members', 'interim_resource_versions', 'unreleased_versions',
    'resource_versioned_references', ...BACK_END_REASONS]
  for(const code of codes) {
    const words = getMarkWords(CURRENT, withReasons(reason(code, {repositories: ['/orgs/A/sources/A/', '/orgs/B/sources/B/']})), {...EDITOR_ON_HEAD, isStaff: true})
    for(const phrase of [words.statement, words.line].filter(Boolean)) assert.ok(exists(phrase.key), `${code}: ${phrase.key}`)
  }
  for(const [status, health] of [[{state: 'head_resolved'}, {reasons: []}], [{state: 'empty'}, {reasons: []}], [{state: null, freshness: 'pending'}, null]]) {
    const words = getMarkWords(status, {default: true, health}, EDITOR_ON_HEAD)
    for(const phrase of [words.statement, words.line].filter(Boolean)) assert.ok(exists(phrase.key), phrase.key)
  }
})

test("owners don't see OCL's error states as marks (ocl_issues#3118), nor Uses HEAD on a release no reference names at HEAD; staff do", () => {
  const status = {state: 'unhealthy', freshness: 'current'}
  const only = code => ({reasons: [{code, count: 2}]})
  for(const code of ['version_mismatches', 'unattributed_members', 'interim_resource_versions', 'ambiguous_members', 'duplicate_repo_versions', 'version_check_failed']) {
    assert.equal(getMarkWords(status, {health: only(code)}, {canEdit: true, isHead: true}), null, code)
    assert.equal(getMarkWords(status, {health: only(code)}, {canEdit: true, isHead: true, isStaff: true})?.mark.id, code, `${code} for staff`)
  }
  // the two undecided ones are shown until the list says otherwise
  for(const code of ['inconsistent_resolution', 'unreleased_versions'])
    assert.equal(getMarkWords(status, {health: {reasons: [{code, count: 1, urls: ['/orgs/O/sources/S/']}]}}, {canEdit: true, isHead: true})?.mark.id, code)
  const head = {state: 'head_resolved', freshness: 'current'}
  const expansion = {health: {state: 'head_resolved', head_resolved_repositories: ['/orgs/O/sources/S/']}}
  assert.equal(getMarkWords(head, expansion, {released: true}), null)
  assert.equal(getMarkWords(head, expansion, {released: true, isStaff: true})?.mark.id, 'head_resolved')
  assert.equal(getMarkWords(head, expansion, {released: false})?.mark.id, 'head_resolved')
  assert.equal(getMarkWords(head, {...expansion, explicit_source_versions: [{version: 'HEAD'}]}, {released: true})?.mark.id, 'head_resolved')
})
