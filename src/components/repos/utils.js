import {
  isEmpty, compact, map, find, reject, orderBy, uniqBy, filter, get, keys, isEqual, has
} from 'lodash';

import {
  getAPIURL, getCurrentUserUsername, hasAccessToURL, isCurrentUserMemberOf, isLoggedIn, originOf, toAPIOrigin, toParentURI
} from '../../common/utils';
import { OWNER_TYPES, REPO_TYPES } from '../../common/constants';
import { toHeadPath } from '../../common/repoRoute';
import { getResourceURL, getStoredId } from '../../common/uri';
import APIService from '../../services/APIService';

export const sortValuesBySourceSummary = (data, summary, summaryField, isLocale) => {
  if(isEmpty(compact(data)) || !summary)
    return data
  let _data = compact(data).map(d => {
    d.resultType = 'Ordered'
    return d
  })
  const summaryValues = get(summary, summaryField)
  let suggested = []
  if(summaryValues) {
    const usedValues = map(summaryValues, value => value[0])
    usedValues.forEach(used => {
      const _used = find(_data, _d => {
        const id = _d?.id?.toLowerCase()?.replace('-', '')?.replace('_', '')?.replace(' ', '')
        const _used = used?.toLowerCase()?.replace('-', '')?.replace('_', '')?.replace(' ', '')
        return _used === id
      })
      if(_used) {
        suggested.push({..._used, resultType: 'Suggested'})
        _data = reject(_data, {id: _used?.id})
      }
    })
  }

  let values = [...suggested, ...orderBy(_data, 'name', 'asc')]

  if(isLocale) {
    values = uniqBy(
      [
        {...find(values, {id: summary.default_locale}), resultType: 'Suggested'},
        ...filter(
            values,
            val => (summary.supported_locales || []).includes(val.id)
        ).map(val => ({...val, resultType: 'Suggested'})),
        ...values
      ],
      'id'
    )
  }

  return reject(values, value => isEqual(keys(value), ['resultType']))
}

// The source whose HEAD a version's concepts and mappings can be edited on. A collection's are edited in their source.
// Access is to the source itself, as a search shows a concept on a page of its own. There, repo is still the last
// concept's source until this one's has loaded.
export const getEditableHead = (repo, resource) =>
  has(repo, 'source_type') && Boolean(repo.version) && repo.version !== 'HEAD' &&
  toParentURI(resource?.url) === repo.url && hasAccessToURL(repo.url) && repo.url

// A version keeps a concept or mapping that has left HEAD since. HEAD's list is the way there then.
export const findOnHead = (repoURL, tab, item, get) => {
  const id = getStoredId(item, tab)
  const resource = {tab, resource: id}
  return get(getResourceURL(repoURL, tab, id)) // the panel on HEAD asks for the same
    .then(answer => toHeadPath(repoURL, answer?.response?.status === 404 ? {tab} : resource))
}

export const parseRepoURL = url => {
  if(!url || typeof url !== 'string')
    return false

  let value = url.trim()
  if(!value)
    return false

  let origin = ''
  if(/^https?:\/\//i.test(value)) {
    let parsed
    try {
      parsed = new URL(value)
    } catch {
      return false
    }
    origin = parsed.origin
    value = parsed.hash ? parsed.hash.replace(/^#/, '') : parsed.pathname
  } else if(value.includes('://')) {
    return false
  } else {
    value = value.replace(/^#/, '')
  }

  value = value.split(/[?#]/)[0]
  if(!value.startsWith('/'))
    value = '/' + value

  const uri = toParentURI(value)
  const [, ownerType, owner, repoType, repo] = uri.split('/')
  if(!OWNER_TYPES.includes(ownerType) || !REPO_TYPES.includes(repoType) || !owner || !repo)
    return false

  const external = isExternalOrigin(origin)

  return {
    ownerType,
    owner,
    repoType,
    repo,
    uri,
    isExternal: external,
    fetchURL: external ? toAPIOrigin(origin) + uri : uri
  }
}

// The API answers 202 when it saved a change of visibility and is still indexing the repository's content for it
export const isRepoSaved = response => [200, 201, 202].includes(response?.status)

const isExternalOrigin = origin => {
  if(!origin)
    return false
  const ours = compact([window.location.origin, originOf(getAPIURL())]).map(toAPIOrigin)
  return !ours.includes(toAPIOrigin(origin))
}

export const createSimilarRepoHref = repo => {
  const username = getCurrentUserUsername()
  if(!username || !repo?.url)
    return false
  const isOrg = repo?.owner_type === 'Organization'
  const canUseRepoOwner = isOrg ? isCurrentUserMemberOf(repo?.owner) : repo?.owner === username
  const ownerURL = canUseRepoOwner ?
                   (repo?.owner_url || `/${isOrg ? 'orgs' : 'users'}/${repo.owner}/`) :
                   `/users/${username}/`
  return `${ownerURL}repos/new?copyFrom=${encodeURIComponent(repo.url)}`
}

// The API shows a person's record to signed-in people only, and a private organization's to its members. Anyone else gets
// what the repository says of its owner.
export const fetchOwner = repo => {
  const isPerson = repo.owner_type === 'User'
  const owner = {type: repo.owner_type, [isPerson ? 'username' : 'id']: repo.owner, url: repo.owner_url}
  if(isPerson && !isLoggedIn())
    return Promise.resolve(owner)
  return APIService.new().overrideURL(repo.owner_url).get().then(response => response?.data || owner)
}

// True when the API gives no such version, so the repository's plain address is shown instead (whether an answer it gives
// is the page's own is for the page to check). An address that needs an account stays as it is, for signing in to come
// back to: for a visitor that's a 401, and while a token that was turned down is being renewed there's no answer at all.
export const isVersionMissing = (route, response) => {
  if(!route.version || !response || response.response?.status === 401)
    return false
  return response.status !== 200
}
