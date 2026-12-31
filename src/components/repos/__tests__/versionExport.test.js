import test from 'node:test'
import assert from 'node:assert/strict'

const {
  getCheckState, getQueueState, getExportQuery, isWaitingForExport, canMakeNewExport, createExportWatch, readWaitingCheck,
  getFileStamp, skipFileStamped, EXPORT_START_LIMIT
} = await import('../versionExport.js')

test('a check downloads the file, finds none, or finds one being made', () => {
  assert.equal(getCheckState(200), 'downloaded')
  assert.equal(getCheckState(204), 'missing')
  assert.equal(getCheckState(208), 'processing')
  assert.equal(getCheckState(500), null)
})

test('a request is queued, or one is already queued or running, or the file is already there', () => {
  assert.equal(getQueueState(202), 'queued')
  assert.equal(getQueueState(409), 'queued')
  assert.equal(getQueueState(208), 'processing')
  assert.equal(getQueueState(204), 'exists')
  assert.equal(getQueueState(403), null)
})

const NOW = 1000000
const OLD = 'Fri, 04 Dec 2026 10:00:00 GMT'
const NEW = 'Sat, 05 Dec 2026 04:30:00 GMT'
// fresh: a new export over the file stamped OLD
const queued = (fresh, seenRunning = false, waited = 0) => [
  {fresh, seenRunning, since: NOW - waited, previous: fresh ? OLD : null}, {now: NOW}
]
const answer = (status, stamp, ...wait) => readWaitingCheck(status, wait[0], {...wait[1], stamp})

test('a file is told apart by when it was stored', () => {
  assert.equal(getFileStamp({headers: {'last-modified': NEW}}), NEW)
  assert.equal(getFileStamp({headers: {}}), null)
  assert.equal(getFileStamp(undefined), null)
})

test('while waiting, 208 is an export being made, and the window waits', () => {
  assert.equal(readWaitingCheck(208, ...queued(false)), 'wait')
  assert.equal(readWaitingCheck(208, ...queued(true, true)), 'wait')
})

test('until a worker takes the export, the API answers as before it was asked, so the window waits', () => {
  // no file yet
  assert.equal(readWaitingCheck(204, ...queued(false)), 'wait')
  // the file a new export replaces
  assert.equal(answer(200, OLD, ...queued(true)), 'wait')
  // a first export's file can only be the new one
  assert.equal(readWaitingCheck(200, ...queued(false)), 'download')
})

test('a new export made between two checks downloads as soon as it is there', () => {
  assert.equal(answer(200, NEW, ...queued(true)), 'download')
})

test('without a stamp, a new export waits until it was seen being made', () => {
  assert.equal(answer(200, null, ...queued(true)), 'wait')
  assert.equal(readWaitingCheck(200, {fresh: true, seenRunning: false, since: NOW, previous: null}, {now: NOW, stamp: NEW}), 'wait')
})

test('once it was seen being made, the new file downloads, and no file means it failed', () => {
  assert.equal(answer(200, NEW, ...queued(true, true)), 'download')
  assert.equal(readWaitingCheck(200, ...queued(false, true)), 'download')
  assert.equal(readWaitingCheck(204, ...queued(false, true)), 'missing')
})

test('the file from before, once the new export was seen being made, means the new one failed', () => {
  assert.equal(answer(200, OLD, ...queued(true, true)), 'failed')
})

test('an export still queued is waited for however long the queue takes', () => {
  const longAfter = EXPORT_START_LIMIT * 10
  assert.equal(readWaitingCheck(204, ...queued(false, false, longAfter)), 'wait')
  assert.equal(answer(200, OLD, ...queued(true, false, longAfter)), 'wait')
})

test('when the files cannot be told apart, the one there is taken after the start limit', () => {
  assert.equal(answer(200, null, ...queued(true, false, EXPORT_START_LIMIT)), 'download')
  assert.equal(answer(200, null, ...queued(true, false, EXPORT_START_LIMIT - 1)), 'wait')
  assert.equal(answer(200, null, ...queued(true, true)), 'download')
})

const progressOf = stamp => ({event: {target: {getResponseHeader: name => name === 'last-modified' ? stamp : null}}})

test('a check stops reading the file from before once its headers show it', () => {
  const skip = skipFileStamped(OLD)
  skip.onDownloadProgress(progressOf(OLD))
  assert.equal(skip.signal.aborted, true)
  assert.equal(skip.wasSkipped(), true)
})

test('a check reads a new file, or any file when there is none to compare with', () => {
  const skip = skipFileStamped(OLD)
  skip.onDownloadProgress(progressOf(NEW))
  skip.onDownloadProgress({})
  assert.equal(skip.signal.aborted, false)
  assert.equal(skip.wasSkipped(), false)

  const any = skipFileStamped(null)
  any.onDownloadProgress(progressOf(OLD))
  assert.equal(any.signal.aborted, false)
})

test('a failed check, or any other answer, is tried again', () => {
  for(const status of [null, 500, 503, 404])
    assert.equal(readWaitingCheck(status, ...queued(false, true)), 'retry')
})

test('a new export is asked for over the one there', () => {
  assert.deepEqual(getExportQuery(), {noRedirect: true})
  assert.deepEqual(getExportQuery(true), {noRedirect: true, force: true})
})

test('the window waits while an export is queued or being made', () => {
  assert.equal(isWaitingForExport('queued'), true)
  assert.equal(isWaitingForExport('processing'), true)
  for(const state of ['downloaded', 'missing', 'exists', null])
    assert.equal(isWaitingForExport(state), false)
})

test('those who can edit the version can make a new export over one that is there', () => {
  assert.equal(canMakeNewExport('downloaded', true), true)
  assert.equal(canMakeNewExport('downloaded', false), false)
  for(const state of ['missing', 'queued', 'processing', null])
    assert.equal(canMakeNewExport(state, true), false)
})

const fakeTimers = () => {
  const pending = new Map()
  let id = 0
  return {
    schedule: (callback, delay) => { pending.set(++id, {callback, delay}); return id },
    cancel: timer => pending.delete(timer),
    pending,
    fire: async () => {
      const [[timer, {callback}]] = pending
      pending.delete(timer)
      callback()
      await new Promise(resolve => setTimeout(resolve, 0))
    },
  }
}

test('the watch checks again after each answer, until a check says to stop', async () => {
  const timers = fakeTimers()
  const answers = [true, true, false]
  let checks = 0
  const watch = createExportWatch(() => answers[checks++], {delay: 5000, ...timers})

  watch.start()
  for(let i = 0; i < 3; i++) {
    assert.equal(timers.pending.size, 1)
    assert.equal([...timers.pending.values()][0].delay, 5000)
    await timers.fire()
  }

  assert.equal(checks, 3)
  assert.equal(timers.pending.size, 0)
})

test('the watch never checks twice at once', async () => {
  const timers = fakeTimers()
  let finish
  let checks = 0
  const watch = createExportWatch(() => { checks++; return new Promise(resolve => { finish = resolve }) }, {delay: 5000, ...timers})

  watch.start()
  await timers.fire()
  watch.start()

  // the next check waits for this one's answer
  assert.equal(checks, 1)
  assert.equal(timers.pending.size, 0)
  finish(true)
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.equal(timers.pending.size, 1)
})

test('a stopped watch checks no more, and tells a check that was running', async () => {
  const timers = fakeTimers()
  let finish
  const watch = createExportWatch(() => new Promise(resolve => { finish = resolve }), {delay: 5000, ...timers})

  watch.start()
  await timers.fire()
  watch.stop()
  finish(true)
  await new Promise(resolve => setTimeout(resolve, 0))

  assert.equal(watch.isStopped(), true)
  assert.equal(timers.pending.size, 0)

  const idle = createExportWatch(() => true, {delay: 5000, ...timers})
  idle.start()
  idle.stop()
  assert.equal(timers.pending.size, 0)
})

test('a check that fails ends the watch', async () => {
  const timers = fakeTimers()
  const watch = createExportWatch(() => Promise.reject(new Error('network')), {delay: 5000, ...timers})

  watch.start()
  await timers.fire()

  assert.equal(timers.pending.size, 0)
})
