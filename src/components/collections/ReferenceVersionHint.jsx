import React from 'react'
import { useTranslation } from 'react-i18next'
import Typography from '@mui/material/Typography'
import { OperationsContext } from '../app/LayoutContext'
import { RepoVersionLock } from '../repos/RepoVersionChips'
import { getLockedRepoVersion } from '../repos/expansionRepoVersions'

// Each expression is in basePath (the repo's concepts or mappings), and names no concept or mapping version, unless pinned:
// the API looks for that version in the repo's other versions too
const isInRepo = (expressions, basePath, pinned) => expressions.every(expression =>
  expression.startsWith(basePath) && (pinned || /^[^/?]*\/?(\?.*)?$/.test(expression.slice(basePath.length))))

// The version of the repo new references resolve to: the one they're pinned to, else the one the collection's
// expansion is locked to, else the latest release, else HEAD. releases is newest first, or null when they can't be read
const ReferenceVersionHint = ({ repo, pinned, basePath, expressions, releases, loading, expansion }) => {
  const { t } = useTranslation()
  const { toggles } = React.useContext(OperationsContext) || {}
  const locked = pinned ?
    null :
    getLockedRepoVersion(expansion, repo, Boolean(toggles?.EXPANSION_LOCKED_REPO_VERSION_TOGGLE))
  const getLatest = () => {
    if(loading) return '…'
    return releases ? releases[0] || 'HEAD' : t('reference.latest_released')
  }

  if(!isInRepo(expressions, basePath, pinned))
    return null

  return (
    <Typography
      variant="caption"
      sx={{ color: 'text.secondary', mt: -1, display: 'flex', alignItems: 'center', gap: 0.5 }}
    >
      {t('reference.resolves_to', { version: pinned || locked?.version.version || getLatest() })}
      {locked && <RepoVersionLock lock={locked.lock} />}
    </Typography>
  )
}

export default ReferenceVersionHint
