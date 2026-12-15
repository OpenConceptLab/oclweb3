// What an expansion's one mark says, in its tooltip: one bold statement, at most one more line, and one action. Each is
// a phrase, {key, values}, that the page translates (sayPhrase in ExpansionChips): a value that's a list is said as one,
// and {concepts, mappings} as counted members. An editor gets the action; a released version has none, because it stays
// as it is.
import { getHeadResolvedRepositories, getHealthReasons, getMark, namesHead } from './expansionHealth.js'
import { getReleaseName } from './releaseExpansion.js'
import { getRepoName } from './releaseUpdates.js'

// What a mark's action does: New Expansion… from this expansion, with the latest released versions (NEW_EXPANSION) or its
// parameters as they are, to change them (SIMILAR); or the version's references (REFERENCES)
export const NEW_EXPANSION = 'new_expansion', REFERENCES = 'references', SIMILAR = 'similar'

const KEY = 'repo.expansion_marks'
const phrase = (key, values = {}) => ({ key: `${KEY}.${key}`, values })

const getMembers = (health, memberClass) => {
  const [concepts, mappings] = ['concepts', 'mappings'].map(type => Number(health?.members?.[type]?.[memberClass]) || 0)
  return { count: concepts + mappings, members: { concepts, mappings } }
}

const RELATIONS = ['explicit_source_versions', 'evaluated_source_versions', 'explicit_collection_versions', 'evaluated_collection_versions']
const getVersions = (expansion, repoURL) => {
  const recorded = RELATIONS.flatMap(relation => expansion?.[relation] || []).filter(version => version?.url === repoURL)
  return [...new Map(recorded.map(version => [version.version_url, version])).values()]
}
// one repository: how many of its versions it uses; several: which
const usesSeveral = (expansion, reason) => reason.urls.length === 1 ?
  phrase('inconsistent_resolution.statement', { count: getVersions(expansion, reason.urls[0]).length, repo: getRepoName(reason.urls[0]) }) :
  phrase('inconsistent_resolution.statement_several', { repos: reason.urls.map(getRepoName) })

// an unreleased version a reference names: a new expansion leaves it where it is
const getNamedUnreleased = expansion => ['explicit_source_versions', 'explicit_collection_versions']
  .flatMap(relation => expansion?.[relation] || []).filter(version => version?.released === false)

const SEE_NEWEST = phrase('see_newest')
const SEE_LINED_UP = phrase('see_lined_up')
const NOTHING_TO_FIX = phrase('nothing_to_fix')

// [statement, line, action] for each mark
const WORDS = {
  unresolved_references: ({ reason }) => [phrase('unresolved_references.statement', { count: reason.count }), phrase('correct_or_remove'), REFERENCES],
  filter_not_applied: ({ reason }) => [
    phrase('filter_not_applied.statement', { count: reason.count }), phrase('filter_not_applied.line', { count: reason.count }), REFERENCES,
  ],
  value_set_without_expansion: ({ reason, health }) => {
    // the API names the value set versions: the line names it when there's one
    const listed = (health?.reasons || []).find(item => item.code === 'value_set_without_expansion')?.value_sets || []
    const versions = listed.flatMap(item => item?.version_urls || [])
    const line = versions.length === 1 ?
      phrase('value_set_without_expansion.line_named', { valueSet: getReleaseName(versions[0]) }) :
      phrase('value_set_without_expansion.line')
    return [phrase('value_set_without_expansion.statement', { count: reason.count }), line, REFERENCES]
  },
  system_version_unresolved: () => [phrase('system_version_unresolved.statement'), phrase('system_version_unresolved.line'), SIMILAR],
  unattributed_members: ({ health }) => [
    phrase('unattributed_members.statement', getMembers(health, 'unattributed')), phrase('see_left_out'), NEW_EXPANSION,
  ],
  inconsistent_resolution: ({ expansion, reason }) => [usesSeveral(expansion, reason), phrase('see_one_release'), NEW_EXPANSION],
  duplicate_repo_versions: ({ expansion, reason }) => [usesSeveral(expansion, reason), phrase('see_one_release'), NEW_EXPANSION],
  locked_version_deleted: ({ reason }) => [
    reason.urls.length ?
      phrase('locked_version_deleted.statement', { repos: [...new Set(reason.urls.map(getRepoName))] }) :
      phrase('locked_version_deleted.statement_unnamed'),
    phrase('locked_version_deleted.line'), NEW_EXPANSION,
  ],
  version_mismatches: ({ health }) => [phrase('version_mismatches.statement', getMembers(health, 'mismatch')), SEE_LINED_UP, NEW_EXPANSION],
  ambiguous_members: ({ health }) => [phrase('ambiguous_members.statement', getMembers(health, 'ambiguous')), SEE_LINED_UP, NEW_EXPANSION],
  interim_resource_versions: ({ health }) => [
    phrase('interim_resource_versions.statement', getMembers(health, 'interim')), SEE_NEWEST, NEW_EXPANSION,
  ],
  unreleased_versions: ({ health, expansion }) => {
    const statement = phrase('unreleased_versions.statement', getMembers(health, 'unreleased'))
    const named = getNamedUnreleased(expansion)
    // a new expansion can't move a version a reference names
    if(named.length) return [
      statement, phrase('unreleased_versions.line_named', { versions: named.map(version => `${version.short_code || version.id} ${version.version}`) }), REFERENCES,
    ]
    return [statement, SEE_NEWEST, NEW_EXPANSION]
  },
  head_resolved: ({ health }) => [
    phrase('head_resolved.statement', { repos: getHeadResolvedRepositories(health).map(getRepoName) }), NOTHING_TO_FIX,
  ],
  // deprecated, though they still work: the line recommends what to change them to, in References (where Convert is)
  resource_versioned_references: ({ reason }) => [
    phrase('resource_versioned_references.statement', { count: reason.count }),
    phrase('resource_versioned_references.line', { count: reason.count }), REFERENCES,
  ],
  no_members: () => [phrase('no_members.statement'), NOTHING_TO_FIX],
  checking: () => [phrase('checking.statement'), phrase('checking.line')],
}

// {mark, statement, line, action: NEW_EXPANSION, REFERENCES, SIMILAR or null, problem}, or null without a mark.
// isHead: the version is HEAD; a new expansion is offered on HEAD only. isStaff: the back end's marks count too.
export const getMarkWords = (status, expansion, { released = false, isHead = false, canEdit = false, isStaff = false } = {}) => {
  const health = expansion?.health
  // a release's HEAD is OCL's build unless a reference names HEAD: not a mark for an owner
  const [mark] = getMark(status, health, isStaff, released && !isStaff && !namesHead(expansion) ? ['head_resolved'] : [])
  if(!mark) return null
  const words = WORDS[mark.id]
  if(!words) return { mark, statement: phrase('unknown.statement'), line: null, action: null, problem: Boolean(mark.problem) }
  const reason = getHealthReasons(health).find(item => item.code === mark.id) || { count: 0, urls: [] }
  const [statement, line, action] = words({ expansion, health, reason })
  // a mark that isn't a problem has no action, but for deprecated references an editor can change in HEAD
  if(!mark.problem) return { mark, statement, line, action: action === REFERENCES && canEdit && isHead && !released ? action : null, problem: false }
  if(released) return { mark, statement, line: phrase('released_line'), action: null, problem: true }
  if(!canEdit) return { mark, statement, line: null, action: null, problem: true }
  if(!isHead && action === NEW_EXPANSION) return { mark, statement, line: phrase('fix_head_line'), action: null, problem: true }
  return { mark, statement, line, action, problem: true }
}
