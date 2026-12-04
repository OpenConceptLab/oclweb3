import assert from 'node:assert/strict'
import test from 'node:test'
import { loadModule } from '../../../common/__tests__/loadComponent.js'

const { getImportCounts, isImportMatch } = loadModule('components/imports/importTasks')

test('the counts that are not zero show, what was imported first and what was not last', () => {
  const summary = {
    total: 12, processed: 12, failed: 1, invalid: 2, deleted: 3, updated: 1, created: 2, unchanged: 1, exists: 0,
    not_found: 1, permission_denied: 1, dependencies: ['a']
  }
  assert.deepEqual(getImportCounts(summary), [
    {id: 'created', number: 2, isLeftOut: false},
    {id: 'updated', number: 1, isLeftOut: false},
    {id: 'deleted', number: 3, isLeftOut: false},
    {id: 'unchanged', number: 1, isLeftOut: false},
    {id: 'invalid', number: 2, isLeftOut: true},
    {id: 'failed', number: 1, isLeftOut: true},
    {id: 'not_found', number: 1, isLeftOut: true},
    {id: 'permission_denied', number: 1, isLeftOut: true},
  ])
})

test('an import from before the counts, or one that has not started, has none', () => {
  assert.deepEqual(getImportCounts({total: 5, processed: 5}), [])
  assert.deepEqual(getImportCounts(null), [])
})

test('an import is found by its file, task ID or status', () => {
  const task = {task: '1f3a-user~my-queue', file_name: 'Version 1 (final).csv', state: 'SUCCESS'}
  ;['version 1', '(FINAL)', '.csv', '1f3a', 'my-queue', 'success', ''].forEach(
    input => assert.equal(isImportMatch(task, input), true, input))
  ;['version 2', '1.1', 'failure'].forEach(input => assert.equal(isImportMatch(task, input), false, input))
  assert.equal(isImportMatch({task: '1f3a-user~my-queue', file_name: null, state: 'SUCCESS'}, '('), false)
})
