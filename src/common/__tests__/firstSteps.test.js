import test from 'node:test'
import assert from 'node:assert/strict'

const { isNewUser, getEmptyFeedReason } = await import('../firstSteps.js')

const newUser = {username: 'demo', sources: 0, collections: 0, subscribed_orgs: [], following: []}
const joined = {event_type: 'Joined', referenced_object: null}

test('someone who has only joined is new', () => {
  assert.equal(isNewUser(newUser, [joined]), true)
  assert.equal(isNewUser(newUser, []), true)
})

test('a repository, an organization or a follow ends it', () => {
  assert.equal(isNewUser({...newUser, sources: 1}, [joined]), false)
  assert.equal(isNewUser({...newUser, collections: 1}, [joined]), false)
  assert.equal(isNewUser({...newUser, subscribed_orgs: [{id: 'CIEL'}]}, [joined]), false)
  assert.equal(isNewUser({...newUser, following: [{id: 1}]}, [joined]), false)
})

test('their own activity overrules an account cached before they did anything', () => {
  assert.equal(isNewUser(newUser, [{event_type: 'Created', referenced_object: {url: '/users/demo/sources/a/'}}, joined]), false)
  assert.equal(isNewUser(newUser, [{event_type: 'Joined', referenced_object: {url: '/orgs/CIEL/'}}, joined]), false)
})

test('nobody is new until their account and activity are known', () => {
  assert.equal(isNewUser(newUser, false), false)
  assert.equal(isNewUser(undefined, []), false)
  assert.equal(isNewUser({...newUser, following: undefined}, [joined]), false)
  assert.equal(isNewUser({...newUser, subscribed_orgs: undefined}, [joined]), false)
})

test('an empty feed says what it is waiting for', () => {
  assert.equal(getEmptyFeedReason('orgs', newUser), 'orgs')
  assert.equal(getEmptyFeedReason('following', newUser), 'following')
  assert.equal(getEmptyFeedReason('all', newUser), 'all')
})

test('a feed that has something to come from gives no reason', () => {
  const inOrg = {...newUser, subscribed_orgs: [{id: 'CIEL'}]}
  assert.equal(getEmptyFeedReason('orgs', inOrg), null)
  assert.equal(getEmptyFeedReason('all', inOrg), null)
  assert.equal(getEmptyFeedReason('following', inOrg), 'following')
  assert.equal(getEmptyFeedReason('all', {...newUser, following: [{id: 1}]}), null)
  assert.equal(getEmptyFeedReason('community', newUser), null)
  assert.equal(getEmptyFeedReason('following', {username: 'demo'}), null)
})
