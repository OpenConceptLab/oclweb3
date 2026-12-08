const toCount = value => Number.isInteger(value) ? value : false

// `false` means not known yet. Until the full summary arrives, a source shows the active count it came with;
// a collection's line counts its retired members too, so it waits.
export const getResourceCounts = (repo, summary, resource) => {
  if(summary) {
    const active = summary[resource]?.active || 0
    const retired = summary[resource]?.retired || 0
    return {active, retired, total: active + retired}
  }
  const isCollection = (repo?.type || '').startsWith('Collection')
  return {active: isCollection ? false : toCount(repo?.summary?.[`active_${resource}`]), retired: false, total: false}
}

const getStoredTotal = (summary, resource) => {
  const counts = summary?.[resource]
  if(!counts || !Number.isInteger(counts.active))
    return false
  return counts.active + (counts.retired || 0)
}

export const hasCountedNewItem = (before, after, resource) => {
  const previous = getStoredTotal(before, resource)
  const current = getStoredTotal(after, resource)
  if(previous === false)
    return true
  return current !== false && current > previous
}
