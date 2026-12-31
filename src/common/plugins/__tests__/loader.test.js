import test from 'node:test'
import assert from 'node:assert/strict'

const { loadOrgProfileExtension, loadOrgSettings } = await import('../loader.js')

test('without the private package an organization has nothing above its summary and no settings', async () => {
  assert.equal(await loadOrgProfileExtension(), null)
  assert.deepEqual(await loadOrgSettings({org: {id: 'CIEL'}}), [])
})
