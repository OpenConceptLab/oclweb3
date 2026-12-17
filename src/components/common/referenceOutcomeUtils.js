const ERROR = 'error'
const WARNING = 'warning'
const INFO = 'info'
const NEUTRAL = 'default'
const SUCCESS = 'success'

const outcome = (key, color, attention) => ({
  key,
  color,
  attention,
  labelKey: `referenceOutcome.${key}`,
  definitionKey: `referenceOutcome.${key}_definition`,
})

// Attention first: the order chips and rows are shown in
export const ADD_OUTCOMES = [
  outcome('invalid_reference', ERROR, true),
  outcome('save_failed', ERROR, true),
  outcome('repository_not_found', WARNING, true),
  outcome('not_found', WARNING, true),
  outcome('concept_version_not_found', WARNING, true),
  outcome('not_in_release', WARNING, true),
  outcome('valueset_not_expanded', WARNING, true),
  outcome('filter_not_applied', WARNING, true),
  outcome('saved_no_members', WARNING, true),
  outcome('filtered_by_parameters', INFO, false),
  outcome('already_in_collection', NEUTRAL, false),
  outcome('excluded', NEUTRAL, false),
  outcome('included', SUCCESS, false),
]

export const TRANSFORM_OUTCOMES = [
  outcome('change_incomplete', ERROR, true),
  outcome('save_failed', ERROR, true),
  outcome('cant_transform', WARNING, true),
  outcome('already_unversioned', NEUTRAL, false),
  outcome('transformed', SUCCESS, false),
]

const ADD_REASONS = ADD_OUTCOMES.map(item => item.key)

const errorEntries = message => {
  if(!message || typeof message !== 'object')
    return []
  if(Array.isArray(message.errors))
    return message.errors
  return Object.values(message).flatMap(value => {
    if(value && Array.isArray(value.errors))
      return value.errors
    return value && typeof value === 'object' ? [value] : []
  })
}

const isDuplicate = item => errorEntries(item.message).some(
  entry => entry?.conflicting_references?.length && !entry.conflicting_concept_url
)

const hasErrors = item => (typeof item.message === 'string' && item.message.trim()) || errorEntries(item.message).length

// The outcome key for one item of an add-references response, `exclude` when the request added exclusions
export const getAddOutcomeKey = (item, { exclude = false } = {}) => {
  if(!item?.added) {
    if(isDuplicate(item))
      return 'already_in_collection'
    return hasErrors(item) ? 'invalid_reference' : 'save_failed'
  }
  if(exclude)
    return 'excluded'
  if(item.resolved !== false)
    return 'included'
  return ADD_REASONS.includes(item.reason) ? item.reason : 'saved_no_members'
}

// Rows grouped by outcome, in the order given, with only the outcomes that have rows
export const groupOutcomes = (rows, outcomes) => outcomes
  .map(definition => ({ ...definition, rows: rows.filter(row => row.key === definition.key) }))
  .filter(group => group.rows.length)

export const getAddOutcomes = (results, options) => groupOutcomes(
  (Array.isArray(results) ? results : []).map(item => ({ key: getAddOutcomeKey(item, options), item })),
  ADD_OUTCOMES
)

export const formatAddSummary = (results, t, { collection } = {}) => {
  const list = Array.isArray(results) ? results : []
  const added = list.filter(item => item.added).length
  const already = list.filter(item => !item.added && isDuplicate(item)).length
  const failed = list.length - added - already
  if(already && !added && !failed)
    return collection ?
      t('referenceOutcome.all_already_in_named_collection', { count: already, collection, interpolation: { escapeValue: false } }) :
      t('referenceOutcome.all_already_in_collection', { count: already })
  const parts = [
    added && t('referenceOutcome.added_count', { count: added }),
    already && t('referenceOutcome.already_in_collection_count', { count: already }),
    failed && t('referenceOutcome.not_saved_count', { count: failed }),
  ].filter(Boolean)
  return t('referenceOutcome.add_summary', { count: list.length, parts: parts.join(t('referenceOutcome.separator')) })
}

// "5 transformed, 2 unchanged"
export const formatTransformSummary = (rows, t) => {
  const transformed = rows.filter(row => row.key === 'transformed').length
  const incomplete = rows.filter(row => row.key === 'change_incomplete').length
  const unchanged = rows.length - transformed - incomplete
  return [
    transformed && t('referenceOutcome.transformed_count', { count: transformed }),
    unchanged && t('referenceOutcome.unchanged_count', { count: unchanged }),
    incomplete && t('referenceOutcome.incomplete_count', { count: incomplete }),
  ].filter(Boolean).join(t('referenceOutcome.separator'))
}

// What a row shows on demand: the API's own text where no reason code names the outcome, else the versions looked in
export const getAddDetail = (row, t, formatError) => {
  const { key, item } = row
  if(key === 'saved_no_members')
    return typeof item.message === 'string' ? item.message : null
  if(['invalid_reference', 'save_failed'].includes(key))
    return item.message ? formatError(item.message) : null
  if(item.repo_versions?.length)
    return t('referenceOutcome.looked_in', { versions: item.repo_versions.join(', '), interpolation: { escapeValue: false } })
  return null
}

// The API's reason for a failure as plain lines, from its text or its error entries
export const describeError = message => {
  if(typeof message === 'string')
    return message.trim() || null
  const lines = errorEntries(message).map(entry => (typeof entry === 'string' ? entry : entry?.description)).filter(Boolean)
  return lines.length ? lines.join('\n') : null
}

export const getAddActions = ({ done, error }) => {
  if (done) return ['close']
  if (error) return ['close', 'add']
  return ['add']
}
