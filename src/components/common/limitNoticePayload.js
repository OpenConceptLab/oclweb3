// A limit notice is a finished payload a connected service may add to a refusal (a 403 body's `notice`) or send from
// GET /capabilities/notices/ (OpenConceptLab/ocl_online#702). Open code renders each field only if it was sent and
// works nothing out: no fraction, color, date or wording is computed here. With no payload, LimitNotice shows the
// API's `detail` and nothing else.

const NOTICE_KINDS = ['quota', 'cap', 'not_included', 'read_only']
const NOTICE_TONES = ['info', 'warning', 'error']
const SCOPE_TYPES = ['account', 'organization']
const ACTION_KINDS = ['primary', 'secondary', 'text']
const TEXT_FIELDS = ['title', 'scope', 'reset', 'restricted', 'still_works', 'managed_by', 'tooltip']

// The write actions oclapi2 asks its capability policy about (core/capabilities/constants.py WRITE_ACTION_*), which a
// resource notice's `locks` may name
export const WRITE_ACTIONS = ['edit', 'publish', 'delete', 'make_private', 'set_banner']

const text = value => (typeof value === 'string' && value.trim()) ? value : null

// Only an absolute http(s) link is kept
export const safeURL = value => {
  if(typeof value !== 'string')
    return null
  let url
  try {
    url = new URL(value)
  } catch(_) {
    return null
  }
  return ['https:', 'http:'].includes(url.protocol) ? url.href : null
}

const pick = (value, allowed) => allowed.includes(value) ? value : null

const toMeter = meter => {
  if(!meter || typeof meter !== 'object')
    return null
  const label = text(meter.label)
  const fraction = Number.isFinite(meter.fraction) ? Math.max(0, Math.min(1, meter.fraction)) : null
  if(!label && fraction === null)
    return null
  return compactObject({label, fraction, tone: pick(meter.tone, NOTICE_TONES)})
}

const toLink = link => {
  if(!link || typeof link !== 'object')
    return null
  const label = text(link.label)
  const url = safeURL(link.url)
  return (label && url) ? {label, url} : null
}

// A button needs a label and a link; its kind falls back to secondary
const toAction = action => {
  const link = toLink(action)
  return link ? {...link, kind: pick(action.kind, ACTION_KINDS) || 'secondary'} : null
}

const compactObject = object => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== null && value !== undefined))

// The payload with only the fields this slot knows, each in the shape it renders. Null when there's no usable notice:
// it needs a title.
export const normalizeNotice = payload => {
  if(!payload || typeof payload !== 'object' || Array.isArray(payload))
    return null
  const notice = {}
  TEXT_FIELDS.forEach(field => {
    notice[field] = text(payload[field])
  })
  if(!notice.title)
    return null
  notice.kind = pick(payload.kind, NOTICE_KINDS)
  notice.tone = pick(payload.tone, NOTICE_TONES)
  notice.scope_type = pick(payload.scope_type, SCOPE_TYPES)
  notice.meter = toMeter(payload.meter)
  notice.help = toLink(payload.help)
  const actions = Array.isArray(payload.actions) ? payload.actions.map(toAction).filter(Boolean) : []
  notice.actions = actions.length ? actions : null
  const locks = Array.isArray(payload.locks) ? [...new Set(payload.locks.filter(action => WRITE_ACTIONS.includes(action)))] : []
  notice.locks = locks.length ? locks : null
  // A read-only notice stays up for as long as the content is read-only
  notice.dismissible = payload.dismissible === true && notice.kind !== 'read_only' ? true : null
  return compactObject(notice)
}

// The body of a refusal, however the request was made: an axios error, a response, or the body itself
const getBody = value => value?.response?.data || value?.data || value

// The notice a refusal carries, or null
export const getNotice = value => {
  const body = getBody(value)
  return (body && typeof body === 'object') ? normalizeNotice(body.notice) : null
}

// The API's own reason, shown alone when there's no notice
export const getNoticeDetail = value => {
  const body = getBody(value)
  if(typeof body === 'string')
    return text(body)
  return text(body?.detail) || text(body?.error) || null
}

// The notices GET /capabilities/notices/ answers with, or none
export const getNotices = body => Array.isArray(body?.notices) ? body.notices.map(normalizeNotice).filter(Boolean) : []

// Whether the session's stored answer still stands. One with notices is shown at once and asked about again; one with none
// saves asking, for an hour.
const NO_NOTICES_HOLD = 60 * 60 * 1000
export const isCacheFresh = (cached, now) =>
  Array.isArray(cached?.notices) && (cached.notices.length > 0 || now - cached.at < NO_NOTICES_HOLD)

// A closed notice is remembered by all it says, so one that says something new shows again
export const getNoticeKey = notice => JSON.stringify(notice)
// What storage keeps of a closed notice: a fingerprint of all it says (cyrb53), so none of its words, such as a private
// repository's name, stay in the browser
export const getNoticeFingerprint = notice => {
  const key = getNoticeKey(notice)
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for(let index = 0; index < key.length; index++) {
    const code = key.charCodeAt(index)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}
// Closing puts a notice away until the next day: what it says still holds then
export const getClosedKeys = (stored, username, now) =>
  (stored?.username === username && stored?.day === now.toDateString() && Array.isArray(stored.keys)) ? stored.keys : []
// How long until the next local day starts, when what was closed today shows again
export const getTimeUntilTomorrow = now => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now
// What storage keeps, with what this tab closed today in case storage couldn't keep it
export const withClosedInTab = (stored, inTab, today) =>
  inTab?.day === today ? [...new Set([...stored, ...inTab.keys])] : stored
export const withoutClosed = (notices, closedKeys) =>
  notices.filter(notice => !closedKeys.includes(getNoticeFingerprint(notice)))

// The way out (a primary action) leads: first in a strip or an inline notice, rightmost in a dialog
export const orderActions = (actions, size) => {
  const all = actions || []
  const wayFirst = [...all.filter(action => action.kind === 'primary'), ...all.filter(action => action.kind !== 'primary')]
  return size === 'dialog' ? wayFirst.reverse() : wayFirst
}

// A strip says its title, one line, the leading action and the help link. The line is when it resets, else what's
// restricted; for someone with no way out, it's who has one. Everything else is for a dialog, or behind the help link.
export const getStripParts = notice => {
  const [action = null] = orderActions(notice.actions, 'strip')
  return {line: text((!action && notice.managed_by) || notice.reset || notice.restricted), action, help: notice.help || null}
}

// The color comes from the payload's tone (or its meter's), never from the numbers
export const getNoticeTone = notice => notice?.tone || notice?.meter?.tone || 'info'

// The icon follows the notice's kind, then its tone
export const getNoticeIcon = notice => {
  if(notice?.kind === 'read_only')
    return 'lock'
  return notice?.kind === 'not_included' ? 'info' : getNoticeTone(notice)
}

// The write actions any of a resource's notices lock, and the reason the first one gives
export const getLocks = notices => [...new Set((notices || []).flatMap(notice => notice?.locks || []))]
export const getLockTooltip = notices => (notices || []).find(notice => notice?.locks && notice.tooltip)?.tooltip || null

// The write actions each TBv3 entry point can ask oclapi2 for (core/common/permissions.py ChecksWrites,
// core/capabilities/writes.py). One is locked only when the notice locks every action it can take, so a locked control
// is always one the API would refuse.
export const ENTRY_POINT_ACTIONS = {
  // a repository's own edit form: a change of visibility can publish it or make it private
  editRepo: ['edit', 'publish', 'make_private'],
  // the version form has no visibility field, so saving it is always an edit
  editVersion: ['edit'],
  // DELETE of a repository's HEAD deletes the repository; of another version, it's an edit of the repository
  deleteRepo: ['delete'],
  deleteVersion: ['edit'],
  // everything else written into the repository: concepts, mappings, references, versions, release, expansions,
  // saved default filters, external exports. Recomputing a summary isn't asked about (it changes no content), so it
  // has no entry.
  addConcept: ['edit'],
  addMapping: ['edit'],
  createVersion: ['edit'],
  releaseVersion: ['edit'],
  editExpansions: ['edit'],
  manageExternalExports: ['edit'],
  saveDefaultFilters: ['edit'],
  addReferences: ['edit'],
  removeReferences: ['edit'],
  // converting a collection's references; its preview changes nothing and isn't asked about, so it stays open
  convertReferences: ['edit'],
  // a clone writes concepts and their mappings into the source it's sent to
  cloneToSource: ['edit'],
  editConcept: ['edit'],
  retireConcept: ['edit'],
  editMapping: ['edit'],
  retireMapping: ['edit'],
  createSimilar: ['edit'],
  manageMappings: ['edit'],
  // an organization's banner: adding or replacing it. Removing it isn't asked about, so it stays open.
  uploadOrgBanner: ['set_banner'],
}

// The entry points that write to the version a page shows (a version page's own version, or HEAD on HEAD's page). The
// rest write to the repository's HEAD, whichever version is shown.
const SHOWN_VERSION_ENTRY_POINTS = ['editVersion', 'releaseVersion', 'deleteVersion', 'saveDefaultFilters']
export const writesShownVersion = entryPoint => SHOWN_VERSION_ENTRY_POINTS.includes(entryPoint)

export const isEntryPointLocked = (locks, entryPoint) => {
  const actions = ENTRY_POINT_ACTIONS[entryPoint]
  return Boolean(actions && locks?.length) && actions.every(action => locks.includes(action))
}

export const getNoticesLocking = (notices, entryPoint) => {
  const actions = ENTRY_POINT_ACTIONS[entryPoint] || []
  return (notices || []).filter(notice => notice?.locks?.some(action => actions.includes(action)))
}

// A resource's notices lookup (useResourceNoticeLookup) from what it has stored: the notices of the resource asked
// about, never another's, and whether its answer is still awaited. A failed request, or a server without the route,
// stores none, so it settles with no lock.
export const readNoticeLookup = (stored, resourceURL) => stored.resourceURL === resourceURL ?
  {notices: stored.notices, pending: false} :
  {notices: [], pending: Boolean(resourceURL)}

// When the resource asked about changes, an answer stored for another one is dropped, so a resource selected again (A,
// then B, then A) waits for its own new answer instead of passing as settled on its old one
export const forgetOtherAnswer = (stored, resourceURL) =>
  !stored.resourceURL || stored.resourceURL === resourceURL ? stored : {resourceURL: null, notices: []}

// Only the latest request may answer. start() begins one and returns its check, which stays true until another
// start() or an invalidate() (a cache hit, a change of user or language, an unmount).
export const createRequestGuard = () => {
  let latest = 0
  return {
    start: () => {
      const id = ++latest
      return () => id === latest
    },
    invalidate: () => {
      latest += 1
    },
  }
}

// Calls onReturn once each time the person comes back to this page from another tab or window: once it's shown and
// focused again, after it was hidden or lost focus. Returns the function that stops watching.
export const watchReturns = (win, doc, onReturn) => {
  let away = doc.visibilityState === 'hidden' || !doc.hasFocus()
  const leave = () => {
    away = true
  }
  // back once the page is both shown and focused: shown in a window that isn't focused yet, it waits for the focus
  const back = () => {
    if(!away || doc.visibilityState === 'hidden' || !doc.hasFocus())
      return
    away = false
    onReturn()
  }
  const onVisibilityChange = () => doc.visibilityState === 'hidden' ? leave() : back()
  win.addEventListener('blur', leave)
  win.addEventListener('focus', back)
  doc.addEventListener('visibilitychange', onVisibilityChange)
  return () => {
    win.removeEventListener('blur', leave)
    win.removeEventListener('focus', back)
    doc.removeEventListener('visibilitychange', onVisibilityChange)
  }
}

// A resource's notices lookup without React (useResourceNoticeLookup keeps its answer in state, through onChange): it
// asks the notices route about the resource and language given to ask(), again on refresh() (they may have changed),
// and again each time the person comes back to the page while it shows notices (watchReturns): a notice's link can
// send them to another tab, where they may change what it says. Only the latest request answers (createRequestGuard).
export const createResourceNoticeLookup = ({fetchNotices, isLoggedIn, onChange, win, doc}) => {
  const guard = createRequestGuard()
  let asked = {resourceURL: null, lang: null}
  let stored = {resourceURL: null, notices: []}
  let stopWatching = null

  const unwatch = () => {
    if(stopWatching)
      stopWatching()
    stopWatching = null
  }

  const store = next => {
    stored = next
    onChange(stored)
    if(!readNoticeLookup(stored, asked.resourceURL).notices.length)
      unwatch()
    else if(!stopWatching)
      stopWatching = watchReturns(win, doc, refresh)
  }

  const refresh = () => {
    const isLatest = guard.start()
    const { resourceURL, lang } = asked
    if(!resourceURL || !isLoggedIn()) {
      store({resourceURL, notices: []})
      return
    }
    fetchNotices({resource: resourceURL, lang}).then(({ notices }) => isLatest() && store({resourceURL, notices}))
  }

  return {
    ask: (resourceURL, lang) => {
      asked = {resourceURL, lang}
      store(forgetOtherAnswer(stored, resourceURL))
      refresh()
    },
    refresh,
    stop: () => {
      guard.invalidate()
      unwatch()
    },
  }
}
