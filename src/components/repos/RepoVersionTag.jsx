import React from 'react'
import {
  LockOutlined as LockIcon,
  NewReleasesOutlined as NewsIcon,
  TouchAppOutlined as ExplicitIcon,
} from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

import BaseEntityChip from '../common/BaseEntityChip'
import InfoTip from '../common/InfoTip'
import { getRepoVersionKind } from './expansionRepoVersions'

// A repo version an expansion uses, as TBv3's repo chip (BaseEntityChip, small), with two things inside its border:
// - its kind, as the chip's icon (getRepoVersionKind): an explicit repo version (a reference names it) has TBv3's
//   "explicit" icon; an evaluated one (unversioned references resolved to it) has the lock, because version locking
//   keeps them on it: it's the glossary's locked repo version;
// - `news`, the news that a newer release is now the latest released version, as the new-release icon at its end.
// Its words are in its InfoTip: the news when there's some ({statement, line, action}), else what its kind means. The
// chip links to its repo version, so on a phone, where a tap opens the words, they lead there too.

// The kind's icon
export const KIND_ICONS = { explicit: ExplicitIcon, evaluated: LockIcon, both: LockIcon }

const parts = url => (url || '').split('/').filter(Boolean)
// React escapes what it shows already
const UNESCAPED = { interpolation: { escapeValue: false } }

// The news inside the chip, at its end
const NewsMark = () => (
  <span className='news' style={{ display: 'inline-flex', marginLeft: '6px' }}>
    <NewsIcon sx={{ fontSize: '16px !important', color: 'primary.main !important' }} />
  </span>
)

const RepoVersionTag = ({ item, news }) => {
  const { t } = useTranslation()
  const version = item.version
  const repo = version.short_code || version.id || parts(version.url)[3]
  const versionName = version.version || parts(version.version_url)[4] || 'HEAD'
  const kind = getRepoVersionKind(item)
  const KindIcon = KIND_ICONS[kind]
  const words = news || {
    statement: t(`repo.repo_version_kind.${kind}_statement`, { repo, version: versionName, ...UNESCAPED }),
    line: t(`repo.repo_version_kind.${kind}_line`, { repo, ...UNESCAPED }),
  }
  // where the chip itself leads (BaseEntityChip's href)
  const href = version.version_url || version.url
  const link = href ? { href, label: t('repo.repo_version_kind.open', { repo, version: versionName, ...UNESCAPED }) } : null
  const label = (
    <span style={{ display: 'flex', alignItems: 'center' }} className='entity-label'>
      <span className='entity-id'><b>{repo}</b></span>
      <span className='divider-span' />
      <span className='entity-type'>{versionName}</span>
      {news && <NewsMark />}
    </span>
  )
  return (
    <InfoTip statement={words.statement} line={words.line} action={words.action} link={link}>
      {/* the chip passes no ref on, so the tooltip holds on to a span around it */}
      <span style={{ display: 'inline-flex', maxWidth: '100%', minWidth: 0 }} data-repo-version={version.version_url}>
        <BaseEntityChip
          entity={version}
          icon={<KindIcon />}
          label={label}
          size='small'
          data-kind={kind}
          sx={{ maxWidth: '100%', minWidth: 0 }}
        />
      </span>
    </InfoTip>
  )
}

export default RepoVersionTag
