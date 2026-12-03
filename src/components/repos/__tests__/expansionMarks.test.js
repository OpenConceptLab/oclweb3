import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const { getVersionWarning, showsExpansionMarks } = await import('../expansionMarks.js')

const OLD_RELEASE = '/orgs/OCL/sources/Labs/v1/'
const UPDATES = {[OLD_RELEASE]: '/orgs/OCL/sources/Labs/v2/'}
const EXPANSION = {
  url: '/orgs/OCL/collections/Panel/v1/expansions/auto-v1/',
  default: true,
  evaluated_source_versions: [{version_url: OLD_RELEASE, version: 'v1', released: true}],
}
// a locked version was deleted, which only the stored health knows
const DELETED_LOCK = {
  ...EXPANSION,
  health_is_current: true,
  health: {state: 'unhealthy', reasons: [{code: 'locked_version_deleted', count: 2}]},
}
const warn = (showMarks, values = {}) => getVersionWarning({
  showMarks, hasAccess: true, expansion: EXPANSION, repoUpdates: {}, isStale: false, ...values,
})

test('the marks show only when the toggle is on', () => {
  assert.equal(showsExpansionMarks({EXPANSION_MARKS_TOGGLE: true}), true)
  assert.equal(showsExpansionMarks({EXPANSION_MARKS_TOGGLE: false}), false)
  // an API without the toggle, whatever its health toggle says
  assert.equal(showsExpansionMarks({EXPANSION_HEALTH_TOGGLE: true}), false)
})

test('the marks are off until the toggles have loaded, and when they can\'t be', () => {
  // LayoutContext starts with {}; a failed request leaves what it answered
  for(const toggles of [{}, undefined, null, '', {detail: 'Not found.'}, {EXPANSION_MARKS_TOGGLE: 'false'}])
    assert.equal(showsExpansionMarks(toggles), false)
})

test('off: a version\'s icon warns of newer releases, then of a stale expansion, and knows no health', () => {
  const updates = {icon: 'warning', key: 'repo.resolved_repo_updates_available_without_marks'}
  assert.equal(warn(false), null)
  assert.deepEqual(warn(false, {repoUpdates: UPDATES}), updates)
  assert.deepEqual(warn(false, {isStale: true}), {icon: 'warning', key: 'repo.stale'})
  assert.deepEqual(warn(false, {repoUpdates: UPDATES, isStale: true}), updates)
  assert.equal(warn(false, {expansion: DELETED_LOCK}), null)
  // as for someone who can't edit the collection
  assert.equal(warn(false, {repoUpdates: UPDATES, hasAccess: false}), null)
  assert.equal(warn(false, {repoUpdates: UPDATES, hasAccess: undefined}), null)
  // nothing fetched yet, or no expansion
  assert.equal(warn(false, {repoUpdates: undefined, expansion: null}), null)
})

test('on: a deleted lock comes first, then a stale expansion, and newer releases are information', () => {
  assert.equal(warn(true), null)
  assert.deepEqual(warn(true, {repoUpdates: UPDATES}), {icon: 'info', key: 'repo.resolved_repo_updates_available'})
  assert.deepEqual(warn(true, {repoUpdates: UPDATES, isStale: true}), {icon: 'warning', key: 'repo.stale'})
  assert.deepEqual(warn(true, {expansion: DELETED_LOCK, repoUpdates: UPDATES, isStale: true}), {
    icon: 'warning', key: 'repo.expansion_health.reason_locked_version_deleted', count: 2,
  })
  assert.equal(warn(true, {expansion: DELETED_LOCK, repoUpdates: UPDATES, hasAccess: false}), null)
})

test('every locale has both wordings of the newer releases line', () => {
  for(const locale of ['en', 'es', 'pt-BR', 'zh']) {
    const { repo } = JSON.parse(readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url)))
    assert.ok(repo.resolved_repo_updates_available, locale)
    assert.ok(repo.resolved_repo_updates_available_without_marks, locale)
    assert.notEqual(repo.resolved_repo_updates_available, repo.resolved_repo_updates_available_without_marks)
  }
})
