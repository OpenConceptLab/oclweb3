import React from 'react'
import { Badge } from '@mui/material'
import {
  AutoModeOutlined as EvaluatedIcon,
  FolderOutlined as RepoIcon,
  LockOutlined as LockIcon,
  NewReleasesOutlined as NewsIcon,
} from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

import BaseEntityChip from '../common/BaseEntityChip'
import InfoTip from '../common/InfoTip'
import { getRepoVersionKind } from './expansionRepoVersions'

// A repo version an expansion uses, as TBv3's repo chip (BaseEntityChip, small), with two things inside its border
// (the chip says how the collection is authored; an expansion is made from its parameters, and nothing says
// OCL locks it):
// - its kind (getRepoVersionKind), as badges on its right border (KIND_BADGES): the lock for a repo version a versioned
//   reference names (the reference pins it), the evaluated icon for one unversioned references resolved to (and
//   resolve to again in a new expansion), both for both; the chip's own icon is the repo's, as main's repo chips;
// - `news`, that a new release of its repo is available, as the "!" new-release badge at its end.
// Its words are in its InfoTip: the news when there's some ({statement, line, action}), else what its kind means. The
// chip links to its repo version, so on a phone, where a tap opens the words, they lead there too.

// What the kind adds to the chip: a small circle badge on its right border for each way the repo version came in
// (as Sunny's lock badge on main's chips): the lock when a versioned reference names it, the evaluated icon when
// unversioned references resolved to it, both when both
export const KIND_BADGES = { explicit: ['lock'], evaluated: ['evaluated'], both: ['lock', 'evaluated'] }

const BADGE_SIZE = 16
const BADGE_ICONS = { lock: LockIcon, evaluated: EvaluatedIcon }
const badgeSx = top => ({
  '& .MuiBadge-badge': {
    top, right: 0, transform: 'translate(50%, -50%)', width: BADGE_SIZE, minWidth: BADGE_SIZE, height: BADGE_SIZE, p: 0,
    borderRadius: '50%', backgroundColor: 'grey.300', border: '1px solid white', boxSizing: 'content-box', zIndex: 1,
  },
  display: 'inline-flex', minWidth: 0, maxWidth: '100%',
})

const parts = url => (url || '').split('/').filter(Boolean)
// React escapes what it shows already
const UNESCAPED = { interpolation: { escapeValue: false } }

// The news inside the chip, at its end
const NewsMark = () => (
  <span className='news' style={{ display: 'inline-flex', marginLeft: '6px', marginRight: '8px', flexShrink: 0 }}>
    <NewsIcon sx={{ fontSize: '16px !important', color: 'primary.main !important' }} />
  </span>
)

const RepoVersionTag = ({ item, news }) => {
  const { t } = useTranslation()
  const version = item.version
  const repo = version.short_code || version.id || parts(version.url)[3]
  const versionName = version.version || parts(version.version_url)[4] || 'HEAD'
  const kind = getRepoVersionKind(item)
  const badges = KIND_BADGES[kind]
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
  const chip = (
    <BaseEntityChip
      entity={version}
      icon={<RepoIcon />}
      label={label}
      size='small'
      data-kind={kind}
      sx={{ maxWidth: '100%', minWidth: 0 }}
    />
  )
  // one badge sits at the middle of the right border; two, one above the other at its upper and lower part
  const badged = badges.reduceRight((inner, name, index) => {
    const Icon = BADGE_ICONS[name]
    const top = badges.length === 1 ? '50%' : (index === 0 ? '25%' : '75%')
    return (
      <Badge
        overlap='circular'
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        sx={{ ...badgeSx(top), maxWidth: '100%' }}
        badgeContent={<Icon sx={{ width: 11, height: 11, color: 'secondary.main' }} data-badge={name} />}
        slotProps={{ badge: { 'aria-label': t(`repo.repo_version_${name === 'lock' ? 'explicit' : 'evaluated'}_tooltip`), 'data-badge': name } }}
      >
        {inner}
      </Badge>
    )
  }, chip)
  return (
    <InfoTip statement={words.statement} line={words.line} action={words.action} link={link}>
      {/* the chip passes no ref on, so the tooltip holds on to a span around it */}
      <span style={{ display: 'inline-flex', maxWidth: '100%', minWidth: 0, marginRight: BADGE_SIZE / 2 }} data-repo-version={version.version_url}>
        {badged}
      </span>
    </InfoTip>
  )
}

export default RepoVersionTag
