import React from 'react'
import { useTranslation } from 'react-i18next'

import APIService from '../../services/APIService'
import { getCurrentUserUsername, isLoggedIn } from '../../common/utils'
import {
  createRequestGuard, createResourceNoticeLookup, getClosedKeys, getNoticeFingerprint, getNotices, getTimeUntilTomorrow, isCacheFresh, withClosedInTab,
  readNoticeLookup, watchReturns, withoutClosed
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
  return (cached?.username === username && cached?.lang === lang && isCacheFresh(cached, Date.now())) ? cached.notices : null
})
const clearCache = () => safely(() => window.sessionStorage.removeItem(CACHE_KEY))
const writeCache = (username, lang, notices) => safely(() => window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({username, lang, notices, at: Date.now()})))

// The notices a person closed today, in every tab, each person's apart. With storage unavailable, a tab remembers what
// it closed until the next page load.
const getClosedKey = username => `${CLOSED_KEY}:${username}`
// a day's record, anyone's, goes once the day is over
const forgetPastDays = now => safely(() => Object.keys(window.localStorage)
  .filter(key => key.startsWith(`${CLOSED_KEY}:`))
  .forEach(key => {
    if(safely(() => JSON.parse(window.localStorage.getItem(key))?.day) !== now.toDateString())
      window.localStorage.removeItem(key)
  }))
const readClosed = (username, now = new Date()) => {
  forgetPastDays(now)
  return (username &&
    safely(() => getClosedKeys(JSON.parse(window.localStorage.getItem(getClosedKey(username))), username, now))) || []
}
const writeClosed = (username, keys, now) => safely(() => window.localStorage.setItem(
  getClosedKey(username), JSON.stringify({username, day: now.toDateString(), keys})
))

// What `username` closed today, and a way to close another: in step with their other tabs and windows at once, and
// shown again when the next day starts, in a tab that stays open or is returned to (its clock may have moved)
const useClosedNotices = username => {
  const inTab = React.useRef(null)
  const [closed, setClosed] = React.useState(() => readClosed(username))
  React.useEffect(() => {
    inTab.current = null
    const reread = () => {
      const now = new Date()
      // what this tab closed on another day stays put away, even if a clock or time zone goes back to it
      if(inTab.current?.day !== now.toDateString())
        inTab.current = null
      setClosed(withClosedInTab(readClosed(username, now), inTab.current, now.toDateString()))
    }
    reread()
    let timer
    const untilTomorrow = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        reread()
        untilTomorrow()
      }, getTimeUntilTomorrow(new Date()))
    }
    untilTomorrow()
    // another tab closed one (null: its storage was cleared)
    const onStorage = event => [null, getClosedKey(username)].includes(event.key) && reread()
    window.addEventListener('storage', onStorage)
    // a return may come with another time zone, so tomorrow is worked out again
    const stopWatching = watchReturns(window, document, () => {
      reread()
      untilTomorrow()
    })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('storage', onStorage)
      stopWatching()
    }
  }, [username])
  const close = notice => {
    // one day for reading, remembering and writing, in case midnight falls in between
    const now = new Date()
    const keys = [...withClosedInTab(readClosed(username, now), inTab.current, now.toDateString()), getNoticeFingerprint(notice)]
    inTab.current = {day: now.toDateString(), keys}
    writeClosed(username, keys, now)
    setClosed(keys)
  }
  return [closed, close]
}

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

// The signed-in person's account notices: asked at each page load and each return to the page (at most once an hour while
// there are none), and whenever they may have changed. A notice's link can send the person to another tab or site, where
// they may change what it says, and it can change with time. One that can be closed comes back the next day.
export const useAccountNotices = () => {
  const { i18n } = useTranslation()
  const lang = i18n.language
  const username = isLoggedIn() ? getCurrentUserUsername() : null
  // the notices shown, and whose they are: no one else's show
  const [shown, setShown] = React.useState(() => ({username, notices: (username && readCache(username, lang)) || []}))
  const [closed, close] = useClosedNotices(username)
  const guard = useRequestGuard()
  const [, render] = React.useReducer(count => count + 1, 0)

  const load = React.useCallback(() => {
    const isLatest = guard.start()
    if(!username)
      return
    fetchNotices({lang}).then(({ status, notices }) => {
      // another tab may have signed in as someone else, whose answer this would be
      if(!isLatest() || getCurrentUserUsername() !== username)
        return
      // an answer, or a server with no such route, is kept; a failed request changes nothing, so what's shown stays, and
      // the next page load or return asks again
      if([200, 404].includes(status)) {
        writeCache(username, lang, notices)
        setShown({username, notices})
      }
    })
  }, [username, lang, guard])

  // At a page load, a change of user or language, and each return to the page, the cache answers if it can (isCacheFresh).
  // Until a new language's answer arrives, the notices stay in the last one.
  React.useEffect(() => {
    const askUnlessNone = cached => {
      if(!cached || cached.length)
        load()
    }
    const cached = username && readCache(username, lang)
    // a request still in flight is stale
    guard.invalidate()
    if(cached)
      setShown({username, notices: cached})
    askUnlessNone(cached)
    return watchReturns(window, document, () => {
      // signed in or out in another tab meanwhile: render again, as whoever it is now, and ask for theirs
      if((isLoggedIn() ? getCurrentUserUsername() : null) !== username)
        return render()
      askUnlessNone(username && readCache(username, lang))
    })
  }, [load, guard])

  // A stored "none" may no longer hold, so it goes even if asking now fails
  useRefetchOnChange(React.useCallback(() => {
    if(!readCache(username, lang)?.length)
      clearCache()
    load()
  }, [load]))

  return {notices: withoutClosed(shown.username === username ? shown.notices : [], closed), close}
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
