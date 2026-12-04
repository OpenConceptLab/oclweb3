// The API gives version_url, prev_version_url and source only for an ID that several sources share.
const isOlderSide = section => ['removed', 'changed_retired'].includes(section)

// The compared revision, asked through the compared version or expansion: its source may be private
const getRevisionURL = (change, revisionURL = '', resource, baseURL, encode = id => id) => {
  const memberURL = `${change.source}${resource}/${change.id}/`
  const revision = revisionURL.startsWith(memberURL) ? revisionURL.slice(memberURL.length) : ''
  return `${baseURL}${resource}/${encode(change.id)}/${revision}?uri=${change.source}`
}

// The API orders the pair by age, whichever was picked first
export const getBaseURLs = (changelog, pickedURL1, pickedURL2) => [
  changelog?.meta?.version1?.uri || pickedURL1, changelog?.meta?.version2?.uri || pickedURL2
]

export const getViewURL = (change, section, resource, baseURL1, baseURL2) => {
  if(!change.source)
    return `${isOlderSide(section) ? baseURL1 : baseURL2}${resource}/${encodeURIComponent(change.id)}/`
  // a removed row has only its older revision, as version_url
  const olderURL = section === 'removed' ? change.version_url : change.prev_version_url
  return section === 'removed' || (isOlderSide(section) && olderURL) ?
    getRevisionURL(change, olderURL, resource, baseURL1, encodeURIComponent) :
    getRevisionURL(change, change.version_url, resource, baseURL2, encodeURIComponent)
}

// Nothing to compare when a shared ID has no older revision: its ID alone names members of other sources too
export const getCompareURL = (change, resource, baseURL1, baseURL2) => {
  if(change.source) {
    if(!change.version_url || !change.prev_version_url)
      return undefined
    const lhs = getRevisionURL(change, change.prev_version_url, resource, baseURL1)
    const rhs = getRevisionURL(change, change.version_url, resource, baseURL2)
    return `/concepts/compare?lhs=${encodeURIComponent(lhs)}&rhs=${encodeURIComponent(rhs)}`
  }
  const path = `${resource}/${change.id}/`
  return `/concepts/compare?lhs=${baseURL1}${path}&rhs=${baseURL2}${path}`
}

export const getSourceLabel = change => {
  if(!change.source)
    return undefined
  const parts = change.source.split('/')
  return `${parts[2]} / ${parts[4]}`
}
