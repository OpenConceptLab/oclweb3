import React from 'react'
import {
  AutoModeOutlined as EvaluatedIcon,
  LockOutlined as LockIcon,
  NewReleasesOutlined as NewsIcon,
} from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

import BaseEntityChip from '../common/BaseEntityChip'
import InfoTip from '../common/InfoTip'
import { getRepoVersionKind } from './expansionRepoVersions'

// A repo version an expansion uses, as TBv3's repo chip (BaseEntityChip, small), with two things inside its border
// (Jonathan's chip 2, Dec 11: the chip says how the collection is authored; Dec 15: an expansion is made from its
// parameters, and nothing says OCL locks it):
// - its kind, as the chip's icon (getRepoVersionKind): an explicit repo version (a versioned reference names it, so
//   the reference pins it) has the lock icon he chose; an evaluated one (unversioned references resolved to it, and
//   resolve again in a new expansion) has TBv3's "evaluated" icon;
// - `news`, that a new release of its repo is available, as the "!" new-release badge at its end.
// Its words are in its InfoTip: the news when there's some ({statement, line, action}), else what its kind means. The
// chip links to its repo version, so on a phone, where a tap opens the words, they lead there too.

// The kind's icon
export const KIND_ICONS = { explicit: LockIcon, evaluated: EvaluatedIcon, both: LockIcon }

const parts = url => (url || '').split('/').filter(Boolean)
// React escapes what it shows already
const UNESCAPED = { interpolation: { escapeValue: false } }

// The news inside the chip, at its end
const NewsMark = () => (
  <span className='news' style={{ display: 'inline-flex', marginLeft: '6px', flexShrink: 0 }}>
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
    // an evaluated one the parameters name (system-version) stays in a new expansion with the same parameters
    // (sources only: system-version doesn't reach a collection version)
    line: t(`repo.repo_version_kind.${kind === 'evaluated' && item.lock === 'kept' && !String(version.version_url || version.url).includes('/collections/') ? 'evaluated_named' : kind}_line`, { repo, ...UNESCAPED }),
  }
  // where the chip itself leads (BaseEntityChip's href)
  const href = version.version_url || version.url
  const link = href ? { href, label: t('repo.repo_version_kind.open', { repo, version: versionName, ...UNESCAPED }) } : null
  const label = (
    <span style={{ display: 'flex', alignItems: 'center' }} className='entity-label'>
      <span className='entity-id'><b>{repo}</b></span>
      <span className='divider-span' />
      <span className='entity-type' style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{versionName}</span>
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
