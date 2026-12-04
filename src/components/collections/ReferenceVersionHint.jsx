import React from 'react'
import { useTranslation } from 'react-i18next'
import Typography from '@mui/material/Typography'
import { OperationsContext } from '../app/LayoutContext'
import { RepoVersionLock } from '../repos/RepoVersionChips'
import { getLockedRepoVersion } from '../repos/expansionRepoVersions'

// The version of the repo a new reference resolves to: the one it's pinned to, else the one the collection's
// expansion is locked to, else the latest release, else HEAD. releases is newest first, or null when they can't be read
const ReferenceVersionHint = ({ repo, pinned, releases, loading, expansion }) => {
  const { t } = useTranslation()
  const { toggles } = React.useContext(OperationsContext) || {}
  const locked = pinned ?
    null :
    getLockedRepoVersion(expansion, repo, Boolean(toggles?.EXPANSION_LOCKED_REPO_VERSION_TOGGLE))
  const getLatest = () => {
    if(loading) return '…'
    return releases ? releases[0] || 'HEAD' : t('reference.latest_released')
  }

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
