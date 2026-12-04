import has from 'lodash/has'
import { buildRepoPath, parseRepoPath } from '../../common/repoRoute'

export const toHeadPath = (path, overrides) =>
  buildRepoPath({...parseRepoPath(path), version: 'HEAD', expansion: '', resource: '', ...overrides})

// A collection's concepts and mappings are edited in their source, so only a source's version has a HEAD to edit them on
export const hasEditableHead = repo => has(repo, 'source_type') && Boolean(repo.version) && repo.version !== 'HEAD'

// A version keeps a concept or mapping that has left HEAD since. HEAD's list is the way there then.
export const findOnHead = (repoURL, tab, id, get) => {
  const resource = {tab, resource: id}
  return get(encodeURI(toHeadPath(repoURL, {...resource, version: ''}) + '/')) // the panel on HEAD asks for the same
    .then(answer => toHeadPath(repoURL, answer?.response?.status === 404 ? {tab} : resource))
}
