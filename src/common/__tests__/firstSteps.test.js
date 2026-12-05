import test from 'node:test'
import assert from 'node:assert/strict'

const { hasNoContent, isNewAccount, getEmptyFeedReason } = await import('../firstSteps.js')

const newAccount = {username: 'demo', sources: 0, collections: 0, subscribed_orgs: [], following: []}
const follower = {...newAccount, following: [{id: 1}]}

test('an account with no repositories and no organization has no content', () => {
  assert.equal(hasNoContent(newAccount), true)
  assert.equal(hasNoContent(follower), true)
  assert.equal(hasNoContent({...newAccount, sources: 1}), false)
  assert.equal(hasNoContent({...newAccount, collections: 1}), false)
  assert.equal(hasNoContent({...newAccount, subscribed_orgs: [{id: 'CIEL'}]}), false)
})

test('following something ends being new', () => {
  assert.equal(isNewAccount(newAccount), true)
  assert.equal(isNewAccount(follower), false)
})

test('nothing is concluded from an account that is missing or partly loaded', () => {
  assert.equal(hasNoContent(null), false)
  assert.equal(hasNoContent({}), false)
  assert.equal(hasNoContent({...newAccount, subscribed_orgs: undefined}), false)
  assert.equal(isNewAccount({...newAccount, following: undefined}), false)
})

test('an empty feed says what it is waiting for', () => {
  assert.equal(getEmptyFeedReason('orgs', newAccount), 'orgs')
  assert.equal(getEmptyFeedReason('following', newAccount), 'following')
  assert.equal(getEmptyFeedReason('all', newAccount), 'all')
  assert.equal(getEmptyFeedReason('community', newAccount), null)
  assert.equal(getEmptyFeedReason('constructor', newAccount), null)
  assert.equal(getEmptyFeedReason('__proto__', newAccount), null)
})

test('a feed with something to come from gives no reason', () => {
  assert.equal(getEmptyFeedReason('following', follower), null)
  assert.equal(getEmptyFeedReason('all', follower), null)
  assert.equal(getEmptyFeedReason('orgs', follower), 'orgs')
})

test('someone who has content keeps the plain message in every feed', () => {
  for(const account of [{...newAccount, sources: 1}, {...newAccount, subscribed_orgs: [{id: 'CIEL'}]}, null])
    for(const scope of ['orgs', 'following', 'all'])
      assert.equal(getEmptyFeedReason(scope, account), null)
})
