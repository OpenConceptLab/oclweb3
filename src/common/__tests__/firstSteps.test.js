import test from 'node:test'
import assert from 'node:assert/strict'

const { hasNoContent, isNewAccount, getEmptyFeedReason, showsSearchCoachMark, closeSearchCoachMark } = await import('../firstSteps.js')

const newAccount = {uuid: '17', username: 'demo', sources: 0, collections: 0, subscribed_orgs: [], following: []}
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

const memoryStorage = () => {
  const items = new Map()
  return {getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value))}
}

test('the search coach mark shows a new account until it is closed', () => {
  const storage = memoryStorage()
  assert.equal(showsSearchCoachMark(storage, newAccount), true)
  closeSearchCoachMark(storage, newAccount)
  assert.equal(showsSearchCoachMark(storage, newAccount), false)
})

test('closing the search coach mark stays with the account when its username changes', () => {
  const storage = memoryStorage()
  closeSearchCoachMark(storage, newAccount)
  assert.equal(showsSearchCoachMark(storage, {...newAccount, username: 'renamed'}), false)
  assert.equal(showsSearchCoachMark(storage, {...newAccount, uuid: '18'}), true)
})

test('closing the search coach mark is remembered for that account only', () => {
  const storage = memoryStorage()
  closeSearchCoachMark(storage, {uuid: '99', username: 'someone-else'})
  assert.equal(showsSearchCoachMark(storage, newAccount), true)
})

test('the search coach mark is for a new account only', () => {
  const storage = memoryStorage()
  assert.equal(showsSearchCoachMark(storage, follower), false)
  assert.equal(showsSearchCoachMark(storage, {...newAccount, sources: 1}), false)
  assert.equal(showsSearchCoachMark(storage, null), false)
})

test('storage that fails leaves the search coach mark working', () => {
  const broken = {getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('full') }}
  assert.equal(showsSearchCoachMark(broken, newAccount), true)
  assert.doesNotThrow(() => closeSearchCoachMark(broken, newAccount))
})
