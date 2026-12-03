// The API gives version_url, prev_version_url and source only for an ID that several sources share.
const isOlderSide = section => ['removed', 'changed_retired'].includes(section)

export const getViewURL = (change, section, resource, baseURL1, baseURL2) => {
  if(change.version_url)
    return (isOlderSide(section) && change.prev_version_url) || change.version_url
  return `${isOlderSide(section) ? baseURL1 : baseURL2}${resource}/${change.id}/`
}

export const getCompareURL = (change, resource, baseURL1, baseURL2) => {
  if(change.version_url && change.prev_version_url)
    return `/concepts/compare?lhs=${encodeURIComponent(change.prev_version_url)}&rhs=${encodeURIComponent(change.version_url)}`
  const path = `${resource}/${change.id}/`
  return `/concepts/compare?lhs=${baseURL1}${path}&rhs=${baseURL2}${path}`
}

export const getSourceLabel = change => {
  if(!change.source)
    return undefined
  const parts = change.source.split('/')
  return `${parts[2]} / ${parts[4]}`
}
