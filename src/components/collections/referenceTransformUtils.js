import { groupReferenceResults } from '../common/referenceResults.js'

const RESOURCE_SEGMENTS = ['concepts', 'mappings']
const REPO_SEGMENTS = ['sources', 'collections']

const hasRepoPin = reference => Boolean(reference?.version && String(reference.version).toUpperCase() !== 'HEAD')

const hasResourcePin = reference => Boolean(reference?.resource_version)

const splitExpression = expression => {
  const parts = String(expression || '').split('?')
  return {
    path: parts[0],
    query: parts.length > 1 ? parts.slice(1).join('?') : '',
  }
}

const getRelativePathParts = path => {
  const match = String(path || '').match(/^(.*?)(\/(?:orgs|users)\/.*)$/)
  if(!match)
    return null

  return {
    prefix: match[1],
    parts: match[2].split('/').filter(Boolean),
  }
}

export const buildNonVersionedReferenceExpression = reference => {
  const expression = reference?.expression
  if(!expression)
    return null

  const { path, query } = splitExpression(expression)
  const parsed = getRelativePathParts(path)
  if(!parsed)
    return null
  if(parsed.prefix)
    return null

  const parts = [...parsed.parts]
  const repoTypeIndex = parts.findIndex(part => REPO_SEGMENTS.includes(part))
  if(repoTypeIndex === -1)
    return null

  const afterRepoIndex = repoTypeIndex + 2
  if(hasRepoPin(reference) && parts[afterRepoIndex] && !RESOURCE_SEGMENTS.includes(parts[afterRepoIndex]))
    parts.splice(afterRepoIndex, 1)

  const resourceTypeIndex = parts.findIndex(part => RESOURCE_SEGMENTS.includes(part))
  const resourceVersionIndex = resourceTypeIndex + 2
  if(hasResourcePin(reference) && resourceTypeIndex !== -1 && parts[resourceVersionIndex])
    parts.splice(resourceVersionIndex, 1)

  const proposedPath = `${parsed.prefix}/${parts.join('/')}/`
  return query ? `${proposedPath}?${query}` : proposedPath
}

export const getReferenceTransformPreview = reference => {
  if(!reference?.id)
    return { reference, eligible: false, reasonKey: 'reference.unsupported_transform' }

  if(!hasRepoPin(reference) && !hasResourcePin(reference))
    return { reference, eligible: false, reasonKey: 'reference.already_non_versioned' }

  // resource-versioned references are converted server side, which shows what each conversion keeps
  if(hasResourcePin(reference))
    return { reference, eligible: false, reasonKey: 'reference.use_convert_resource_versioned' }

  const proposedExpression = buildNonVersionedReferenceExpression(reference)
  if(!proposedExpression || proposedExpression === reference.expression)
    return { reference, eligible: false, reasonKey: 'reference.unsupported_transform' }

  return {
    reference,
    eligible: true,
    proposedExpression,
  }
}

export const getTransformPreviewItems = references => (references || []).map(getReferenceTransformPreview)

export const getTransformAddGroups = previewItems => {
  const groups = {}
  previewItems.filter(item => item.eligible).forEach(item => {
    const reference = item.reference
    const include = reference.include !== false
    const key = JSON.stringify({
      reference_type: reference.reference_type,
      include,
      cascade: reference.cascade || null,
    })
    if(!groups[key]) {
      groups[key] = {
        include,
        cascade: reference.cascade || null,
        items: [],
      }
    }
    groups[key].items.push(item)
  })
  return Object.values(groups)
}

// For a transform's add response: the items whose replacement joined the collection, the expressions of
// replacements that were saved but resolved to nothing, to roll back, and the items not saved with the API's reason
export const getTransformOutcome = (response, items) => {
  if (![200, 201].includes(response?.status))
    return {
      addedItems: [],
      unresolvedExpressions: [],
      failedItems: items.map(item => ({ item, message: response?.detail || response?.error || null })),
    }
  if (!Array.isArray(response?.data))
    return { addedItems: items, unresolvedExpressions: [], failedItems: [] }
  const groups = groupReferenceResults(response.data)
  const addedExpressions = groups.added.map(result => result.expression)
  const unresolvedExpressions = groups.unresolved.map(result => result.expression)
  return {
    addedItems: items.filter(item => addedExpressions.includes(item.proposedExpression)),
    unresolvedExpressions,
    failedItems: items
      .filter(item => !addedExpressions.includes(item.proposedExpression) && !unresolvedExpressions.includes(item.proposedExpression))
      .map(item => ({ item, message: groups.failed.find(result => result.expression === item.proposedExpression)?.message || null })),
  }
}

// What happened to each reference sent, by reference id: `rollbackFailed` when the resolved-to-nothing replacements
// couldn't be removed, `deleteFailed` when the originals of the added ones couldn't be
export const getTransformResults = (outcomes, { rollbackFailed = false, deleteFailed = false } = {}) => {
  const results = {}
  outcomes.forEach(outcome => {
    outcome.failedItems.forEach(({ item, message }) => {
      results[item.reference.id] = { key: 'save_failed', message }
    })
    outcome.group.items
      .filter(item => outcome.unresolvedExpressions.includes(item.proposedExpression))
      .forEach(item => {
        results[item.reference.id] = rollbackFailed ?
          { key: 'change_incomplete' } :
          { key: 'cant_transform', detailKey: 'referenceOutcome.cant_transform_adds_nothing' }
      })
    outcome.addedItems.forEach(item => {
      results[item.reference.id] = { key: rollbackFailed || deleteFailed ? 'change_incomplete' : 'transformed' }
    })
  })
  return results
}

// One row per reference previewed, those not sent taking their outcome from the preview
export const getTransformResultRows = (previewItems, results) => (previewItems || []).map(item => {
  if(item.eligible)
    return { item, ...(results?.[item.reference.id] || { key: 'save_failed' }) }
  if(item.reasonKey === 'reference.already_non_versioned')
    return { item, key: 'already_unversioned' }
  return { item, key: 'cant_transform', detailKey: item.reasonKey }
})
