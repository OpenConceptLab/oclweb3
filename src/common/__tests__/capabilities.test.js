import test from 'node:test'
import assert from 'node:assert/strict'

const { hasCapabilityAccess } = await import('../capabilities.js')

const user = limit => ({capabilities: [{name: 'orgs.banner_file_size_kb', limit, used: null}]})

test('hasCapabilityAccess is true for unlimited and for a positive limit', () => {
  assert.equal(hasCapabilityAccess(user(0), 'orgs.banner_file_size_kb'), true)
  assert.equal(hasCapabilityAccess(user(2048), 'orgs.banner_file_size_kb'), true)
})

test('hasCapabilityAccess is false for no access and for blocked', () => {
  assert.equal(hasCapabilityAccess(user(null), 'orgs.banner_file_size_kb'), false)
  assert.equal(hasCapabilityAccess(user(-1), 'orgs.banner_file_size_kb'), false)
})

test('hasCapabilityAccess is false when the capability or the user is missing', () => {
  assert.equal(hasCapabilityAccess(user(0), 'imports.file_size_kb'), false)
  assert.equal(hasCapabilityAccess({}, 'orgs.banner_file_size_kb'), false)
  assert.equal(hasCapabilityAccess(null, 'orgs.banner_file_size_kb'), false)
})
