import has from 'lodash/has'
import { buildRepoPath, parseRepoPath } from '../../common/repoRoute'
import { hasAccessToURL } from '../../common/utils'

export const toHeadPath = (path, overrides) =>
  buildRepoPath({...parseRepoPath(path), version: 'HEAD', expansion: '', resource: '', ...overrides})

// The source whose HEAD a version's concepts and mappings can be edited on. A collection's are edited in their source.
// Access is to the source itself, as a search shows a concept on a page of its own.
export const getEditableHead = repo =>
  has(repo, 'source_type') && Boolean(repo.version) && repo.version !== 'HEAD' && hasAccessToURL(repo.url) && repo.url

// A version keeps a concept or mapping that has left HEAD since. HEAD's list is the way there then.
export const findOnHead = (repoURL, tab, id, get) => {
  const resource = {tab, resource: id}
  return get(encodeURI(toHeadPath(repoURL, {...resource, version: ''}) + '/')) // the panel on HEAD asks for the same
    .then(answer => toHeadPath(repoURL, answer?.response?.status === 404 ? {tab} : resource))
}
