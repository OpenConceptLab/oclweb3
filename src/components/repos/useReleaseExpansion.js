// What HEAD's default expansion offers when newer releases are out, and the new expansion made for them
// (releaseExpansion.js): the logic only. The chips and menus say it (ExpansionChips, CollectionVersionsTab).
//   1. news: the releases that are now the latest released versions of sources the default expansion resolved to.
//   2. create(payload): a new expansion of HEAD with what the New Expansion screen sends (else the default's parameters),
//      tagged in its extras, one at a time.
//   3. phase and outcome: it builds (the tab follows its processing), then it's compared with the default, and the
//      comparison answers in one of four outcomes, for that build of each; a build or comparison that fails didn't finish.
//   4. setDefault(): reads again the new expansion, the default expansion, HEAD, the default's resolved-repo-updates and
//      the moved sources' latest releases, and sets it as default through the tab's own Set as default only if nothing
//      changed. Any other expansion made for newer releases, from whichever default, goes the same way (setDefaultPath):
//      refused, with the same one line.
// Only for someone who can edit the collection (`canEdit`, which also says the page shows this at all): without it it
// offers nothing and every Set as default is the tab's own; without a default, it offers nothing either.
import React from 'react'

import APIService from '../../services/APIService'
import { dropVersion } from '../../common/uri'
import { TASK_RESULT_QUERY } from '../collections/referenceConversionUtils'
import { getCompareExpansionsURL } from './releaseUpdates'
import {
  findReleaseExpansion, getBuildFingerprint, getChanges, getMovedReleases, getOffer, getOutcome,
  getPhase, getReleaseExpansionExtras, getReleaseName, getSetDefaultPath, getSetDefaultRefusal, getUniqueMnemonic,
  isOneBeingBuilt,
} from './releaseExpansion'

const POLL_MS = 3000
// a task that can't be read this many times in a row is given up on
const MAX_READ_FAILURES = 3
const statusOf = response => response?.status ?? response?.response?.status
const bodyOf = response => response?.data ?? response?.response?.data
const parse = value => {
  if(typeof value !== 'string') return value
  try {
    return JSON.parse(value)
  } catch(_) {
    return null
  }
}

// A comparison the API queued is kept for the pair it compares (each expansion's URL and build), so an editor who comes
// back reads its task instead of asking again
const TASK_KEY = 'ocl-release-expansion-task'
const readSavedTask = pair => {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(TASK_KEY) || 'null')
    return saved?.pair === pair ? saved : null
  } catch(_) {
    return null
  }
}
const saveTask = value => {
  try {
    if(value) window.sessionStorage.setItem(TASK_KEY, JSON.stringify(value))
    else window.sessionStorage.removeItem(TASK_KEY)
  } catch(_) {
    // storage unavailable: the comparison is asked for again next time
  }
}

// `lock` (HEAD's notices), `pending` (still being read) and `processing` are what Set as default and Rebuild follow:
// creating and setting a default write to HEAD too. isBuilding(expansion): whether the page knows it's being built (a
// rebuild it started, or its processing as polled), besides its own is_processing; the default's too.
// defaultBuildFailed: whether the default's last build failed, as the page last read it (else its build_failed_at).
// onCreated(expansion) gets the new expansion as its create answered, for the tab to list it and read HEAD's expansions
// again; onStale reads HEAD, the default's releases and HEAD's expansions again; onSetDefault(expansion, done) is the
// tab's Set as default; onCreateRefused(response) and onSetDefaultRefused(reason: 'unconfirmed' or 'changed') say why
// nothing happened.
const useReleaseExpansion = ({
  defaultExpansion, expansions = [], repoUpdates, versionURL, head, canEdit, markAsks = false, lock, pending, processing,
  isBuilding, defaultBuildFailed, onCreated, onStale, onSetDefault, onCreateRefused, onSetDefaultRefused,
}) => {
  const [answer, setAnswer] = React.useState(null) // {pair, counts}
  const [failedPair, setFailedPair] = React.useState(null)
  const [creating, setCreating] = React.useState(false)
  // a new expansion Set as default found out of date: it isn't offered any more
  const [refusedURL, setRefusedURL] = React.useState(null)
  const [settingDefault, setSettingDefault] = React.useState(false)
  const task = React.useRef(null)
  // the build of the new expansion that was compared ({url, build}): Set as default refuses if it's another one now
  const answeredWith = React.useRef(null)

  const active = Boolean(canEdit && defaultExpansion)
  const offer = active ? getOffer(defaultExpansion, repoUpdates, { markAsks }) : null
  const releasesRead = repoUpdates !== undefined && repoUpdates !== null
  const { expansion: found, stale } = active ?
    findReleaseExpansion(defaultExpansion, expansions, { releases: offer?.releases || [], releasesRead, head }) : {}
  const expansion = found && !stale && refusedURL !== found.url ? found : null
  const isBeingBuilt = item => Boolean(item && (item.is_processing || isBuilding?.(item)))
  const building = isBeingBuilt(expansion)
  // a default being built isn't compared with: the comparison waits until it's built
  const defaultBuilding = active && isBeingBuilt(defaultExpansion)
  // nor is a default whose last build failed: the comparison waits until it's rebuilt
  const defaultFailed = active && !defaultBuilding && Boolean(defaultBuildFailed ?? defaultExpansion.build_failed_at)
  const buildFailed = Boolean(expansion?.build_failed_at) && !building
  // what the comparison answers for: this build of the default and this build of the new expansion
  const build = expansion ? getBuildFingerprint(expansion) : null
  const pair = expansion ? [defaultExpansion.url, getBuildFingerprint(defaultExpansion), expansion.url, build].join('|') : null
  // one at a time: another expansion made for newer releases still being built holds off a new one, from whichever
  // default and out of date or not
  const oneBeingBuilt = active && isOneBeingBuilt(defaultExpansion, expansions, isBeingBuilt)
  const setDefaultPath = item => canEdit ? getSetDefaultPath(active ? defaultExpansion : null, item, expansion) : 'plain'
  const refuseSetDefault = () => onSetDefaultRefused?.('changed')

  // the new expansion is listed: it's what the chips are about from here
  React.useEffect(() => {
    if(found) setCreating(false)
  }, [found?.url])

  // a build of it the page sees (a rebuild started here or elsewhere) means it's compared again once it ends, even if
  // its repo versions and counts come out the same
  React.useEffect(() => {
    if(!building) return
    answeredWith.current = null
    setAnswer(null)
    setFailedPair(null)
    if(task.current) {
      task.current = null
      saveTask(null)
    }
  }, [building, expansion?.url])

  // The comparison, once the new expansion is built. A large one answers 202 with a task, whose result is then read;
  // asking again while it runs answers 409 (Already Queued), which means it's still being worked out.
  React.useEffect(() => {
    if(!pair || building || buildFailed || defaultBuilding || defaultFailed) return
    if(task.current?.pair !== pair) task.current = readSavedTask(pair)
    let timer = null
    let isCurrent = true
    let readFailures = 0
    const later = next => {
      timer = setTimeout(next, POLL_MS)
    }
    const fail = () => {
      task.current = null
      saveTask(null)
      setFailedPair(pair)
    }
    const settle = result => {
      if(!result?.concepts) return fail()
      answeredWith.current = { url: expansion.url, build, defaultBuild: getBuildFingerprint(defaultExpansion) }
      setAnswer({ pair, counts: result })
    }
    const readTask = () => APIService.new().overrideURL(`/tasks/${task.current.id}/`).get(null, null, TASK_RESULT_QUERY, true).then(response => {
      if(!isCurrent) return
      // gone, or failing again and again: given up on
      if(statusOf(response) !== 200) {
        readFailures += 1
        return statusOf(response) === 404 || readFailures >= MAX_READ_FAILURES ? fail() : later(readTask)
      }
      readFailures = 0
      const state = String(bodyOf(response)?.state || '').toUpperCase()
      if(state === 'SUCCESS') {
        task.current = null
        saveTask(null)
        return settle(parse(bodyOf(response).result))
      }
      if(['FAILURE', 'REVOKED'].includes(state)) return fail()
      later(readTask)
    })
    // raw, so a 409 keeps its status
    const ask = () => APIService.collections().appendToUrl('expansions/$compare/').post(
      { expansion1: defaultExpansion.url, expansion2: expansion.url }, null, {}, null, true
    ).then(response => {
      if(!isCurrent) return
      const status = statusOf(response)
      if(status === 202 && bodyOf(response)?.id) {
        task.current = { pair, id: bodyOf(response).id }
        saveTask(task.current)
        return later(readTask)
      }
      if(status === 409) return later(ask)
      if(status !== 200) return fail()
      settle(parse(bodyOf(response)))
    })
    if(answer?.pair !== pair && failedPair !== pair) {
      if(task.current) readTask()
      else ask()
    }
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [pair, building, buildFailed, defaultBuilding, defaultFailed])

  if(!active || (!offer && !expansion && !creating))
    return { news: null, phase: null, writeState: null, setDefaultPath, refuseSetDefault }

  const counts = answer?.pair === pair ? answer.counts : null
  const phase = getPhase({
    creating, expansion, buildFailed, compareFailed: Boolean(pair) && failedPair === pair, counts,
    defaultBuildFailed: defaultFailed,
  })

  // what writes to HEAD waits for: its lock, its processing, and its notices still being read
  const writeState = {
    lock: lock || null,
    disabled: Boolean(processing || pending),
    reason: processing ? 'processing' : (pending ? 'pending' : null),
  }
  const isBlocked = () => writeState.disabled || Boolean(writeState.lock)
  const headURL = `${versionURL}${versionURL.includes('/HEAD/') ? '' : 'HEAD/'}`
  const moved = expansion && !building ? getMovedReleases(defaultExpansion, expansion) : []

  // `payload`: what the New Expansion screen sends (its ID, parameters and canonical URL); a promise of whether it made one
  const create = (payload = {}) => {
    // one at a time: another only once the last didn't finish, and none while one made for newer releases is being built
    if(creating || oneBeingBuilt || (expansion && phase !== 'failed') || isBlocked()) return Promise.resolve(false)
    const names = (offer?.releases || []).map(getReleaseName)
    const mnemonic = payload.mnemonic ||
      getUniqueMnemonic(names.length === 1 ? names[0] : `HEAD ${new Date().toISOString().slice(0, 10)}`, expansions)
    setCreating(true)
    setFailedPair(null)
    // HEAD as it is now goes in the extras, so a change made before the new expansion isn't taken for one after it
    return APIService.new().overrideURL(headURL).get(null, null, { includeSummary: true }, true)
      .then(headRead => APIService.new().overrideURL(headURL).appendToUrl('expansions/').post({
        mnemonic, parameters: payload.parameters || defaultExpansion.parameters,
        ...(payload.canonical_url ? { canonical_url: payload.canonical_url } : {}),
        extras: getReleaseExpansionExtras(defaultExpansion, offer?.releases || [], statusOf(headRead) === 200 ? bodyOf(headRead) : head),
      }, null, {}, null, true))
      .then(response => {
        if(statusOf(response) !== 201) {
          setCreating(false)
          onCreateRefused?.(response)
          return false
        }
        // the answer is the new expansion: listed from it, so a list read that fails after it leaves nothing creating
        const created = bodyOf(response)
        if(!created?.url) setCreating(false)
        onCreated?.(created)
        return true
      })
  }

  const setDefault = () => {
    if(settingDefault || phase !== 'answered' || isBlocked()) return
    setSettingDefault(true)
    const movedURLs = getMovedReleases(defaultExpansion, expansion)
    Promise.all([
      APIService.new().overrideURL(expansion.url).get(null, null, { verbose: true, includeSummary: true }, true),
      APIService.new().overrideURL(defaultExpansion.url).get(null, null, { verbose: true, includeSummary: true }, true),
      APIService.new().overrideURL(headURL).get(null, null, { includeSummary: true }, true),
      APIService.new().overrideURL(`${defaultExpansion.url}resolved-repo-updates/`).get(null, null, {}, true),
      ...movedURLs.map(url => APIService.new().overrideURL(`${dropVersion(url)}latest/`).get(null, null, {}, true)),
    ]).then(([fresh, freshDefault, headRead, updates, ...latest]) => {
      const refusal = getSetDefaultRefusal({
        defaultExpansion, expansion, answeredWith: answeredWith.current, fresh, freshDefault, head: headRead,
        repoUpdates: updates, latest: latest.map((response, index) => ({ url: movedURLs[index], response })),
      })
      if(refusal) {
        setSettingDefault(false)
        // out of date: it isn't offered any more
        if(refusal === 'changed') setRefusedURL(expansion.url)
        // what changed is read again; a default being built then holds Set as default off until it's built and compared
        if(refusal !== 'unconfirmed') onStale?.()
        return onSetDefaultRefused?.(refusal === 'changed' ? 'changed' : 'unconfirmed')
      }
      onSetDefault(expansion, () => setSettingDefault(false))
    })
  }

  return {
    // the releases now the latest released versions, for the news on the default's repo version chips
    news: offer?.releases?.length ? { releases: offer.releases } : null,
    // offered, creating, running (built, then compared), failed, or answered
    phase,
    expansion,
    outcome: phase === 'answered' ? getOutcome(counts) : null,
    changes: phase === 'answered' ? getChanges(counts) : null,
    // why the comparison waits, beyond its own build: the default's last build failed
    compareWait: phase === 'running' && defaultFailed ? 'default_failed' : null,
    // the releases the new expansion moved to, else those it's for
    releases: moved.length ? moved : (offer?.releases || []),
    writeState,
    canCreate: ['offered', 'failed'].includes(phase) && !isBlocked() && !oneBeingBuilt,
    // why it can't now beyond writeState's: another made for newer releases is still being built
    createWait: oneBeingBuilt ? 'building' : null,
    create,
    settingDefault,
    setDefault,
    // Set as default for any of HEAD's expansions: 'plain', 'checked' (setDefault) or 'refused' (refuseSetDefault)
    setDefaultPath,
    refuseSetDefault,
    compareURL: expansion ? getCompareExpansionsURL(versionURL, defaultExpansion, expansion) : null,
  }
}

export default useReleaseExpansion
