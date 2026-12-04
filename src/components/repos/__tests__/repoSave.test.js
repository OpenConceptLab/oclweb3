import test from 'node:test'
import assert from 'node:assert/strict'

const { isRepoSaved } = await import('../repoSave.js')

const REPO = {id: 'Labs', url: '/orgs/OCL/sources/Labs/', public_access: 'None'}

test('a saved repository is a success', () => {
  assert.equal(isRepoSaved({status: 200, data: REPO}), true)
  assert.equal(isRepoSaved({status: 201, data: REPO}), true)
})

test('a change of visibility is saved when the API answers 202, as its content is still being indexed', () => {
  assert.equal(isRepoSaved({status: 202, data: REPO}), true)
})

test('a refusal is no success', () => {
  // APIService answers an error with its body, which has no status, or with the error's message
  assert.equal(isRepoSaved({detail: 'You do not have permission to perform this action.'}), false)
  assert.equal(isRepoSaved({name: ['This field may not be blank.']}), false)
  assert.equal(isRepoSaved('Network Error'), false)
  assert.equal(isRepoSaved(undefined), false)
})
