// How the export window reads the API's answers, and how it waits for an export that's being made
// (VersionExportDialog). GET …/export/ answers 200 with the file, 204 when there's none, 208 while one is being made;
// POST answers 202 when queued, 409 when one is already queued, 208 when one is being made, 204 when the file is there.
export const EXPORT_CHECK_DELAY = 5000
// when the window can't tell the file from before and the new one apart (no stamp), how long it waits for an export it
// hasn't seen being made before it takes the file there
export const EXPORT_START_LIMIT = 120000
export const MAX_FAILED_CHECKS = 3

const CHECK_STATES = {200: 'downloaded', 204: 'missing', 208: 'processing'}
const QUEUE_STATES = {202: 'queued', 409: 'queued', 208: 'processing', 204: 'exists'}

export const getCheckState = status => CHECK_STATES[status] || null

export const getQueueState = status => QUEUE_STATES[status] || null

// a new export is made over the one there
export const getExportQuery = fresh => fresh ? {noRedirect: true, force: true} : {noRedirect: true}

export const isWaitingForExport = state => ['queued', 'processing'].includes(state)

export const canMakeNewExport = (state, canEdit) => Boolean(canEdit) && state === 'downloaded'

// When the file a response carries was stored: each upload changes it, even when the file's name stays the same
export const getFileStamp = response => response?.headers?.['last-modified'] || null

// What a check's answer means while the window waits: 'wait', 'download', 'missing' (none was made), 'failed' (a new
// export over the file stamped previous wasn't made) or 'retry'. Until a worker takes the export, the API answers as
// before it was asked: 204, or 200 with the file a new export (fresh) replaces, so those mean wait for as long as the
// queue takes. A file stamped otherwise is the new one, made between two checks. Without stamps to compare, the file
// there is taken once a check saw the export being made, or after EXPORT_START_LIMIT from since.
export const readWaitingCheck = (status, { fresh, seenRunning, since, previous }, { now = Date.now(), stamp = null } = {}) => {
  if(status === 208) return 'wait'
  if(status === 200) {
    if(!fresh) return 'download'
    if(previous && stamp) {
      if(stamp !== previous) return 'download'
      return seenRunning ? 'failed' : 'wait'
    }
    return seenRunning || now - since >= EXPORT_START_LIMIT ? 'download' : 'wait'
  }
  if(status === 204) return seenRunning ? 'missing' : 'wait'
  return 'retry'
}

// Request options for a check that stops reading a file once its headers show it's the one stamped previous: the window
// never downloads that one again, so a large export isn't read in full at every check
export const skipFileStamped = previous => {
  const controller = new AbortController()
  let skipped = false
  return {
    signal: controller.signal,
    onDownloadProgress: progress => {
      const stamp = progress?.event?.target?.getResponseHeader?.('last-modified')
      if(skipped || !previous || stamp !== previous) return
      skipped = true
      controller.abort()
    },
    wasSkipped: () => skipped,
  }
}

// Calls check after the delay, and again after each answer for as long as it answers true: never two at once, and none
// once stopped. A check that was running when the watch stopped reads isStopped before it acts on its answer. Unlike
// watchTask (taskState.js), which follows a task's state, it can be stopped: the window stops it when it closes.
export const createExportWatch = (check, { delay = EXPORT_CHECK_DELAY, schedule = setTimeout, cancel = clearTimeout } = {}) => {
  let timer = null
  let checking = false
  let stopped = false
  const next = () => {
    if(stopped || timer || checking) return
    timer = schedule(() => {
      timer = null
      checking = true
      Promise.resolve()
        .then(check)
        .then(keepWaiting => {
          checking = false
          if(keepWaiting) next()
        }, () => { checking = false })
    }, delay)
  }
  return {
    start: () => {
      stopped = false
      next()
    },
    stop: () => {
      stopped = true
      if(timer) cancel(timer)
      timer = null
    },
    isStopped: () => stopped,
  }
}
