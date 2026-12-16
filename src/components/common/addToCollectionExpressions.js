import { compact, uniq } from 'lodash'
import { dropVersion } from '../../common/uri'

const toExpression = url => dropVersion(url) || url

export const getAddToCollectionExpressions = (resources, { fromConcepts = false, toConcepts = false } = {}) => uniq(compact(
  (resources || []).flatMap(resource => [
    resource?.url,
    fromConcepts && resource?.from_concept_url,
    toConcepts && resource?.to_concept_url,
  ]).filter(Boolean).map(toExpression)
))

export const getExpressionLabel = expression => {
  if (!expression) return expression
  const parts = expression.replace(/\/$/, '').split('/')
  const index = Math.max(parts.lastIndexOf('concepts'), parts.lastIndexOf('mappings'))
  return index !== -1 && parts[index + 1] ? parts[index + 1] : expression
}
