import React from 'react'
import { useTranslation } from 'react-i18next'
import Typography from '@mui/material/Typography'
import { OperationsContext } from '../app/LayoutContext'
import { RepoVersionLock } from '../repos/RepoVersionChips'
import { getLockedRepoVersion } from '../repos/expansionRepoVersions'

// What each expression names is in the repo (version) at baseURL. Unpinned, it can't name a concept's or mapping's own
// version: the API looks for that one in the repo's other versions too
const isInRepo = (expressions, baseURL, pinned) => {
  const path = pinned ? /^(concepts|mappings)(\/|\?|$)/ : /^(concepts|mappings)(\/[^/?]*)?\/?(\?.*)?$/
  return expressions.every(expression => expression.startsWith(baseURL) && path.test(expression.slice(baseURL.length)))
}

// The version of the repo new references resolve to: the one they're pinned to, else the one the collection's
// expansion is locked to, else the latest release, else HEAD. expansion is undefined until it's read and null when it
// can't be, and its locks change while it's processing. releases is newest first, and null when they can't be read;
// releasesFor is the url of the repo they belong to, so a pick whose versions haven't started loading isn't taken for
// a repo with no release. pinning is the pin being on: a pin wins over a lock, so until its version is known the lock
// isn't the answer
const ReferenceVersionHint = ({ repo, pinned, expressions, releases, releasesFor, loading, pinning, expansion }) => {
  const { t } = useTranslation()
  const { toggles } = React.useContext(OperationsContext) || {}
  if(!isInRepo(expressions, repo.url + (pinned ? `${pinned}/` : ''), pinned))
    return null
  if(!pinned && (expansion === null || expansion?.is_processing))
    return null

  const versionsPending = loading || releasesFor !== repo.url
  const lockPending = !pinned && pinning && versionsPending
  const locked = pinned || lockPending ?
    null :
    getLockedRepoVersion(expansion, repo, Boolean(toggles?.EXPANSION_LOCKED_REPO_VERSION_TOGGLE))
  const getLatest = () => {
    if(versionsPending || !expansion) return '…'
    return releases ? releases[0] || 'HEAD' : t('reference.latest_released')
  }

  return (
    <Typography
      variant="caption"
      sx={{ color: 'text.secondary', mt: -1, display: 'flex', alignItems: 'center', gap: 0.5 }}
    >
      {t('reference.resolves_to', { version: pinned || (lockPending ? '…' : locked?.version.version) || getLatest() })}
      {locked && <RepoVersionLock lock={locked.lock} />}
    </Typography>
  )
}

export default ReferenceVersionHint
