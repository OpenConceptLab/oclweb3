import isEqual from 'lodash/isEqual'

// What a version's expansions/ read asks for: every expansion, with its summary and repo versions. The API lists 25 by
// default; the tab lists every expansion of a version.
// limit 100: no version comes near 100 expansions (production's most has 11), and 100 is the most a list read should ask for.
export const EXPANSIONS_QUERY = { includeSummary: true, verbose: true, limit: 100 }

// What a version's expansions/ read leaves in {loaded, failed}, both by version key. A read that brought no list isn't
// taken as "no expansions": it's remembered as failed, so the version says its expansions couldn't be loaded and offers
// a retry, and isn't read again in a loop; a failed refresh keeps what's cached, and says so too. A list clears the
// failure. onlyIfChanged: a list with nothing new leaves the cache alone, so nothing that was closed opens again.
export const applyExpansionsRead = (reads, versionKey, data, onlyIfChanged = false) => {
  const { loaded = {}, failed = {} } = reads || {}
  if(!Array.isArray(data))
    return failed[versionKey] ? reads : { loaded, failed: { ...failed, [versionKey]: true } }
  const stillFailed = { ...failed }
  delete stillFailed[versionKey]
  if(onlyIfChanged && isEqual(loaded[versionKey], data)) return failed[versionKey] ? { loaded, failed: stillFailed } : reads
  return { loaded: { ...loaded, [versionKey]: data }, failed: stillFailed }
}

// A new expansion, as its create answered (no list read needed to know it), added to its version's cached list: listed
// from then on, even if the read that follows fails. `now` stands in for its created_on when the answer has none, so it
// counts as the newest. A version whose list isn't cached, or that lists it already, is left alone.
export const withCreatedExpansion = (reads, versionKey, expansion, now) => {
  const list = reads?.loaded?.[versionKey]
  if(!expansion?.url || !Array.isArray(list) || list.some(item => item?.url === expansion.url)) return reads
  return { ...reads, loaded: { ...reads.loaded, [versionKey]: [...list, { ...expansion, created_on: expansion.created_on || now }] } }
}

// Whether a version's expansions are read now: always when forced (a refresh or a retry), else only once, and not again
// after a failed read until it's retried
export const shouldReadExpansions = (reads, loading, versionKey, force = false) =>
  Boolean(versionKey) && (force || !(loading?.[versionKey] || reads?.loaded?.[versionKey] || reads?.failed?.[versionKey]))

// HEAD's expansions as New Version reads them: loading, failed (a rejected read, a refusal, or no list), or loaded,
// even when empty, so a failed read is never taken as HEAD having no default to start from
export const HEAD_READ = { loading: 'loading', failed: 'failed', loaded: 'loaded' }
// HEAD's default as New Version reads it when its screen opens, so one set since the page loaded is the one shown;
// undefined when the read failed
export const getHeadExpansionURLRead = response => (
  response?.status >= 200 && response?.status < 300 && response?.data && typeof response.data === 'object' && 'expansion_url' in response.data ?
    (response.data.expansion_url || null) : undefined
)
export const getHeadExpansionsRead = response => (
  response?.status >= 200 && response?.status < 300 && Array.isArray(response?.data) ?
    { state: HEAD_READ.loaded, expansions: response.data } : { state: HEAD_READ.failed, expansions: null }
)

// A list page can leave out HEAD's known default (the 101st expansion on): it's then read by its URL, and a read that
// doesn't answer with it fails as the list's would
export const isHeadDefaultMissing = (read, headExpansionURL) => read?.state === HEAD_READ.loaded && Boolean(headExpansionURL) &&
  !read.expansions.some(expansion => expansion?.url === headExpansionURL)
export const withHeadDefaultRead = (read, response, headExpansionURL) => (
  response?.status >= 200 && response?.status < 300 && response?.data?.url === headExpansionURL ?
    { state: HEAD_READ.loaded, expansions: [...read.expansions, response.data] } : { state: HEAD_READ.failed, expansions: null }
)
