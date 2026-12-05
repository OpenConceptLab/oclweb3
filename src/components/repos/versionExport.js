// How the export window reads the API's answers, and how it waits for an export that's being made
// (VersionExportDialog). GET …/export/ answers 200 with the file, 204 when there's none, 208 while one is being made;
// POST answers 202 when queued, 409 when one is already running, 204 when the file is already there.
export const EXPORT_CHECK_DELAY = 5000

const CHECK_STATES = {200: 'downloaded', 204: 'missing', 208: 'processing'}
const QUEUE_STATES = {202: 'queued', 409: 'queued', 204: 'exists'}

export const getCheckState = status => CHECK_STATES[status] || null

export const getQueueState = status => QUEUE_STATES[status] || null

// a new export is made over the one there
export const getExportQuery = fresh => fresh ? {noRedirect: true, force: true} : {noRedirect: true}

export const isWaitingForExport = state => ['queued', 'processing'].includes(state)

export const canMakeNewExport = (state, canEdit) => Boolean(canEdit) && state === 'downloaded'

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
