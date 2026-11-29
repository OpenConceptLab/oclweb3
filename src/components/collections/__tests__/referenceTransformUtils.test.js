import test from 'node:test'
import assert from 'node:assert/strict'

const { getTransformOutcome, getReferenceTransformPreview, getTransformResults, getTransformResultRows } =
  await import('../referenceTransformUtils.js')

const items = [
  { proposedExpression: '/orgs/O/sources/S/concepts/1/', reference: { id: 11 } },
  { proposedExpression: '/orgs/O/sources/S/concepts/2/', reference: { id: 12 } },
  { proposedExpression: '/orgs/O/sources/S/concepts/3/', reference: { id: 13 } },
]

test('only replacements that joined the collection count as transformed', () => {
  const response = {
    status: 200,
    data: [
      { added: true, expression: '/orgs/O/sources/S/concepts/1/' },
      { added: true, resolved: false, expression: '/orgs/O/sources/S/concepts/2/' },
      { added: false, expression: '/orgs/O/sources/S/concepts/3/', message: 'Example error' },
    ]
  }

  assert.deepEqual(getTransformOutcome(response, items), {
    addedItems: [items[0]],
    unresolvedExpressions: ['/orgs/O/sources/S/concepts/2/'],
    failedItems: [{ item: items[2], message: 'Example error' }],
  })
})

test('a failed request transforms nothing', () => {
  assert.deepEqual(getTransformOutcome({ status: 400, detail: 'Example detail' }, items), {
    addedItems: [], unresolvedExpressions: [], failedItems: items.map(item => ({ item, message: 'Example detail' })),
  })
})

test('a success without a result list keeps the previous behaviour', () => {
  assert.deepEqual(getTransformOutcome({ status: 201 }, items), { addedItems: items, unresolvedExpressions: [], failedItems: [] })
})

test('a resource-versioned reference is left to the server-side conversion', () => {
  const reference = {
    id: 21, expression: '/orgs/O/sources/S/concepts/1/7/', resource_version: '7',
  }

  assert.deepEqual(getReferenceTransformPreview(reference), {
    reference, eligible: false, reasonKey: 'reference.use_convert_resource_versioned',
  })
})

test('a repo-versioned reference is still transformed here', () => {
  const reference = { id: 22, expression: '/orgs/O/sources/S/v1/concepts/1/', version: 'v1' }

  assert.equal(getReferenceTransformPreview(reference).proposedExpression, '/orgs/O/sources/S/concepts/1/')
})

const outcomeOf = data => [{ group: { items }, ...getTransformOutcome({ status: 200, data }, items) }]
const mixed = outcomeOf([
  { added: true, expression: '/orgs/O/sources/S/concepts/1/' },
  { added: true, resolved: false, expression: '/orgs/O/sources/S/concepts/2/' },
  { added: false, expression: '/orgs/O/sources/S/concepts/3/', message: 'Example error' },
])

test('each reference sent gets one outcome', () => {
  assert.deepEqual(getTransformResults(mixed), {
    11: { key: 'transformed' },
    12: { key: 'cant_transform', detailKey: 'referenceOutcome.cant_transform_adds_nothing' },
    13: { key: 'save_failed', message: 'Example error' },
  })
})

test('when the originals or the empty replacements stay, both versions are in the collection', () => {
  const deleteFailed = getTransformResults(mixed, { deleteFailed: true })
  assert.equal(deleteFailed[11].key, 'change_incomplete')
  assert.equal(deleteFailed[12].key, 'cant_transform')
  const rollbackFailed = getTransformResults(mixed, { rollbackFailed: true })
  assert.equal(rollbackFailed[11].key, 'change_incomplete')
  assert.equal(rollbackFailed[12].key, 'change_incomplete')
  assert.equal(rollbackFailed[13].key, 'save_failed')
})

test('references not sent take their outcome from the preview', () => {
  const preview = [
    { eligible: true, reference: { id: 11 } },
    { eligible: false, reference: { id: 31 }, reasonKey: 'reference.already_non_versioned' },
    { eligible: false, reference: { id: 32 }, reasonKey: 'reference.use_convert_resource_versioned' },
    { eligible: true, reference: { id: 33 } },
  ]
  assert.deepEqual(getTransformResultRows(preview, { 11: { key: 'transformed' } }).map(row => row.key),
    ['transformed', 'already_unversioned', 'cant_transform', 'save_failed'])
  assert.equal(getTransformResultRows(preview, {})[2].detailKey, 'reference.use_convert_resource_versioned')
})
