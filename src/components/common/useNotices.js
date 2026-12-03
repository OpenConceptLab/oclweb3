import React from 'react'
import { useTranslation } from 'react-i18next'

import APIService from '../../services/APIService'
import { getCurrentUserUsername, isLoggedIn } from '../../common/utils'
import {
  createRequestGuard, createResourceNoticeLookup, getNoticeKey, getNotices, readNoticeLookup, watchReturns, withoutClosed
} from './limitNoticePayload'
import { NOTICES_CHANGED_EVENT, refreshNotices } from './LimitNotice'
import { watchTask } from '../repos/taskState'

// GET /capabilities/notices/ is served by a connected service on oclapi2 (OpenConceptLab/ocl_online#702). Where it
// isn't (a self-hosted OCL: 404), or the request fails, there are no notices and nothing is said.
const NOTICES_URL = '/capabilities/notices/'
const CACHE_KEY = 'limitNotices'
const CLOSED_KEY = 'limitNoticesClosed'

// APIService.request, not get: its errors come back as they are, so a 401 here can't sign the person out
const fetchNotices = query => APIService.new()
  .overrideURL(NOTICES_URL)
  .request('GET', null, null, {query, timeout: 10000})
  .then(response => ({status: response?.status, notices: getNotices(response?.data)}))
  .catch(error => ({status: error?.response?.status, notices: []}))

// With storage unavailable (or a cache it can't read) nothing is cached, and the next page load asks again
const safely = fn => {
  try {
    return fn()
  } catch(_) {
    return null
  }
}

const readCache = (username, lang) => safely(() => {
  const cached = JSON.parse(window.sessionStorage.getItem(CACHE_KEY))
  return (cached?.username === username && cached?.lang === lang && Array.isArray(cached.notices)) ? cached.notices : null
})
const clearCache = () => safely(() => window.sessionStorage.removeItem(CACHE_KEY))
const writeCache = (username, lang, notices) => safely(() => window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({username, lang, notices})))

// The notices a person closed this session. With storage unavailable they're forgotten at the next page load.
const readClosed = username => safely(() => {
  const closed = JSON.parse(window.sessionStorage.getItem(CLOSED_KEY))
  return (closed?.username === username && Array.isArray(closed.keys)) ? closed.keys : null
}) || []
const writeClosed = (username, keys) => safely(() => window.sessionStorage.setItem(CLOSED_KEY, JSON.stringify({username, keys})))

// A write the API queued (a repository's deletion, say) changes the notices only once its task has ended, so they're
// fetched again then. The watch outlives the page that started it: the account strips are on every page.
export const refreshNoticesWhenTaskEnds = taskId => watchTask(
  () => APIService.new().overrideURL(`/tasks/${taskId}/`).get(null, null, null, true)
    .then(response => (response?.status === 200 && response.data?.state) || null),
  refreshNotices,
)

// Fetches again whenever the notices may have changed (refreshNotices): a refusal carrying a notice was shown, or a
// write that can change them succeeded
const useRefetchOnChange = load => React.useEffect(() => {
  window.addEventListener(NOTICES_CHANGED_EVENT, load)
  return () => window.removeEventListener(NOTICES_CHANGED_EVENT, load)
}, [load])

// Only the latest request a hook made may answer (createRequestGuard): one superseded by a newer one, a cache hit, a
// change of user, language or resource, or an unmount is ignored
const useRequestGuard = () => {
  const guard = React.useMemo(createRequestGuard, [])
  React.useEffect(() => guard.invalidate, [guard])
  return guard
}

// The signed-in person's account notices: asked once a session, and again whenever they may have changed. While there are
// some, they're asked again at each page load and each return to the page too: a notice's link can send the person to
// another tab, where they may change what it says, and it can change with time. One that can be closed stays closed for
// the session.
export const useAccountNotices = () => {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const username = isLoggedIn() ? getCurrentUserUsername() : null
  const [notices, setNotices] = React.useState(() => (username && readCache(username, lang)) || [])
  const [closed, setClosed] = React.useState(() => readClosed(username))
  const guard = useRequestGuard()

  const load = React.useCallback(() => {
    const isLatest = guard.start()
    if(!username) {
      setNotices([])
      return
    }
    fetchNotices({lang}).then(({ status, notices }) => {
      if(!isLatest())
        return
      // an answer, or a server with no such route, holds for the session; after a failed request nothing is kept, so
      // the next page load asks again
      if([200, 404].includes(status))
        writeCache(username, lang, notices)
      else
        clearCache()
      setNotices(notices)
    })
  }, [username, lang, guard])

  // At a page load, or a change of user or language, the cache answers if it can; either way a request still in flight is
  // stale. No notices holds for the session; some are shown at once and asked about again.
  React.useEffect(() => {
    const cached = username && readCache(username, lang)
    setClosed(readClosed(username))
    if(cached) {
      guard.invalidate()
      setNotices(cached)
    }
    if(!cached || cached.length)
      load()
  }, [load, guard])

  const hasNotices = notices.length > 0
  React.useEffect(() => hasNotices ? watchReturns(window, document, load) : undefined, [hasNotices, load])

  useRefetchOnChange(load)

  const close = notice => {
    const keys = [...closed, getNoticeKey(notice)]
    writeClosed(username, keys)
    setClosed(keys)
  }

  return {notices: withoutClosed(notices, closed), close}
}

// The notices for one repository, version or map project (its relative URL), with the locks they carry, and whether
// they're still being asked for (readNoticeLookup): a control that writes there waits for them. Asked again whenever they
// may have changed, and on each return to the page while they show (createResourceNoticeLookup).
export const useResourceNoticeLookup = resourceURL => {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const [state, setState] = React.useState({resourceURL: null, notices: []})
  const lookup = React.useMemo(
    () => createResourceNoticeLookup({fetchNotices, isLoggedIn, onChange: setState, win: window, doc: document}), []
  )
  React.useEffect(() => lookup.stop, [lookup])
  React.useEffect(() => lookup.ask(resourceURL, lang), [lookup, resourceURL, lang])
  useRefetchOnChange(lookup.refresh)

  return readNoticeLookup(state, resourceURL)
}

export const useResourceNotices = resourceURL => useResourceNoticeLookup(resourceURL).notices
