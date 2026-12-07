// A versioned URI ends <resource type>/<id>/<version>/, e.g. /orgs/CIEL/sources/CIEL/v1/. Its version is
// cut by position: a version's id can repeat an earlier segment, as in /orgs/CIEL/collections/C1/C1/.
export const dropVersion = uri => {
  if(!uri)
    return uri

  const parts = uri.split('/')

  if (parts.length <= 4)
    return uri

  const [resource, name, version] = parts.slice(-4, -1)
  if (['concepts', 'mappings', 'sources', 'collections'].includes(resource) && name && version)
    return parts.slice(0, -2).join('/') + '/'

  return uri

}

export const toParentURI = uri => (uri || '').split('/').splice(0, 5).join('/') + '/';

// The ID and version are the stored ones: each is encoded here, and only once
export const getResourceURL = (parentURL, resourceType, id, version) =>
  `${encodeURI(parentURL)}${resourceType}/${encodeURIComponent(id)}/` + (version ? `${encodeURIComponent(version)}/` : '')

// The ID as the API stored it, from the item's own URL: its id field is decoded, so "a:b" is stored as a%3Ab
export const getStoredId = (item, resourceType) => {
  const parts = (item?.url || item?.version_url || '').split('/')
  return (parts[5] === resourceType && parts[6]) || item?.id
}

// Extracts the trailing id from a `.../<resourceType>/<id>/` URL
export const getResourceIdFromUrl = (url, resourceType) => {
  const match = (url || '').replace(/\/$/, '').match(new RegExp(`/${resourceType}/([^/]+)$`))
  return match ? decodeURIComponent(match[1]) : undefined
}
