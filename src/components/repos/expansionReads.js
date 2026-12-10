import isEqual from 'lodash/isEqual'

// What a version's expansions/ read leaves in {loaded, failed}, both by version key. A read that brought no list isn't
// taken as "no expansions": a failed first read is remembered as failed, so the version says its expansions couldn't be
// loaded and offers a retry, and isn't read again in a loop; a failed refresh keeps what's cached. A list clears the
// failure. onlyIfChanged: a list with nothing new leaves the cache alone, so nothing that was closed opens again.
export const applyExpansionsRead = (reads, versionKey, data, onlyIfChanged = false) => {
  const { loaded = {}, failed = {} } = reads || {}
  if(!Array.isArray(data))
    return loaded[versionKey] || failed[versionKey] ? reads : { loaded, failed: { ...failed, [versionKey]: true } }
  const stillFailed = { ...failed }
  delete stillFailed[versionKey]
  if(onlyIfChanged && isEqual(loaded[versionKey], data)) return failed[versionKey] ? { loaded, failed: stillFailed } : reads
  return { loaded: { ...loaded, [versionKey]: data }, failed: stillFailed }
}

// Whether a version's expansions are read now: always when forced (a refresh or a retry), else only once, and not again
// after a failed read until it's retried
export const shouldReadExpansions = (reads, loading, versionKey, force = false) =>
  Boolean(versionKey) && (force || !(loading?.[versionKey] || reads?.loaded?.[versionKey] || reads?.failed?.[versionKey]))
