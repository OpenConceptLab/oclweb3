import React from 'react'
import { Chip, Stack, Tooltip, Typography } from '@mui/material'
import {
  CheckCircleOutlined as NoChangeIcon,
  ErrorOutlineOutlined as FailedIcon,
  InfoOutlined as AnsweredIcon,
  Sync as RunningIcon,
} from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

import { OperationsContext } from '../app/LayoutContext'
import InfoTip from '../common/InfoTip'
import ExpansionHealthChip from './ExpansionHealthChip'
import RepoVersionTag from './RepoVersionTag'
import { getDefaultExpansionHealthStatus } from './expansionHealth'
import { getExpansionRepoVersions } from './expansionRepoVersions'
import { getMarkWords } from './markWords'
import { getNewsItems, getReleaseName, getShownRepoVersions } from './releaseExpansion'

// The chips on an expansion's line, each saying what it means in its InfoTip rather than in a dialog:
// - RepoVersionTags: its repo versions (RepoVersionTag), the news of a newer release inside the one it's about;
// - MarkChip: its one mark (ExpansionHealthChip), with the mark's words (markWords.js) and its action;
// - ComparisonChip: on a new expansion made for newer releases, how it compares with the default expansion.
// What they say about newer releases comes from useReleaseExpansion (`release` below); the words are all here.

const UNESCAPED = { interpolation: { escapeValue: false } }
const chipSx = { height: '22px', fontWeight: 600 }
const iconSx = { fontSize: '14px !important' }

// A list as the language says one: "CIEL, LOINC and SNOMED"
const formatList = (items, language) => {
  try {
    return new Intl.ListFormat(language, { style: 'long', type: 'conjunction' }).format(items.map(String))
  } catch(_) {
    return items.join(', ')
  }
}

// A phrase ({key, values}, as markWords gives them) in words: a list is said as one, {concepts, mappings} as members
export const sayPhrase = (t, i18n, phrase) => {
  if(!phrase) return null
  const values = Object.fromEntries(Object.entries(phrase.values || {}).map(([name, value]) => {
    if(Array.isArray(value)) return [name, formatList(value, i18n?.language)]
    if(name === 'members') return [name, formatList([
      value.concepts && t('repo.expansion_marks.concepts', { count: value.concepts }),
      value.mappings && t('repo.expansion_marks.mappings', { count: value.mappings }),
    ].filter(Boolean), i18n?.language)]
    return [name, value]
  }))
  return t(phrase.key, { ...values, ...UNESCAPED })
}

// The one name of the action that opens the New Expansion screen, wherever it appears: never with a repo or version in it
export const getNewExpansionLabel = t => t('repo.new_expansion')

// Why an action that writes to HEAD waits, in words: its lock's, or its processing's, or HEAD's notices being read
export const getWaitReason = (t, writeState) => writeState?.lock ||
  { processing: t('repo.action_disabled_while_processing'), pending: t('repo.release_expansion.waits_for_notices') }[writeState?.reason] ||
  undefined

// The news' action, as a tooltip or menu takes it: New Expansion…, which opens the screen (`open`), or null while a new
// expansion for the news is being built or once it's made
export const getNewExpansionAction = (t, release, open) => open && release?.phase && ['offered', 'failed'].includes(release.phase) ?
  { label: getNewExpansionLabel(t), onClick: open } : null

// What the news on a repo version chip says: that a new release of its repo is available, then what this expansion uses
const getNewsWords = (t, release, releaseURL, item, open) => {
  const lines = {
    creating: t('repo.release_expansion.news_being_built'),
    running: t('repo.release_expansion.news_being_built'),
    answered: t('repo.release_expansion.news_made', { mnemonic: release.expansion?.mnemonic, ...UNESCAPED }),
  }
  const repo = item.version.short_code || item.version.id || getReleaseName(releaseURL).split(' ')[0]
  return {
    statement: t('repo.release_expansion.news', { repo, ...UNESCAPED }),
    line: lines[release.phase] || t('repo.release_expansion.news_resolved_to', {
      version: item.version.version, release: getReleaseName(releaseURL).split(' ').slice(1).join(' '), ...UNESCAPED,
    }),
    action: getNewExpansionAction(t, release, open),
  }
}

// An expansion's repo versions, at most `max`; the rest are counted, and named in the tooltip. `release`, on the
// default expansion of HEAD only, puts the news inside the chip of each repository with a newer release; its action
// opens the New Expansion screen (`onNewExpansion`).
export const RepoVersionTags = ({ expansion, release, onNewExpansion, max = 3 }) => {
  const { t } = useTranslation()
  const { toggles } = React.useContext(OperationsContext) || {}
  const items = getExpansionRepoVersions(expansion, Boolean(toggles?.EXPANSION_LOCKED_REPO_VERSION_TOGGLE))
  if(!items.length)
    return <Typography component='span' sx={{ fontSize: '12px', color: 'secondary.main' }}>{t('repo.no_repo_versions')}</Typography>
  const newsItems = getNewsItems(items, release?.news?.releases || [])
  const { shown, rest } = getShownRepoVersions(items, newsItems, max)
  return (
    <Stack component='span' direction='row' sx={{ flexWrap: 'wrap', alignItems: 'center', columnGap: 0.75, rowGap: 0.5, minWidth: 0 }}>
      {shown.map(item => (
        <RepoVersionTag
          key={item.key}
          item={item}
          news={newsItems.has(item) ? getNewsWords(t, release, newsItems.get(item), item, onNewExpansion) : null}
        />
      ))}
      {rest.length > 0 && (
        <Tooltip title={rest.map(item => `${item.version.short_code || item.version.id} ${item.version.version}`).join(', ')}>
          <Typography component='span' tabIndex={0} sx={{ fontSize: '12px', color: 'secondary.main', whiteSpace: 'nowrap' }}>
            {t('repo.more_repo_versions', { count: rest.length })}
          </Typography>
        </Tooltip>
      )}
    </Stack>
  )
}

// The expansion's one mark (getMarkWords), with its words and, for an editor, its action. `actions` maps a mark's action
// (markWords: NEW_EXPANSION, REFERENCES, SIMILAR) to {label, onClick, disabled, reason}, or to nothing when it isn't
// offered here. `options`: getMarkWords' {released, isHead, canEdit, isStaff}.
export const MarkChip = ({ expansion, options, actions = {} }) => {
  const { t, i18n } = useTranslation()
  const status = getDefaultExpansionHealthStatus(expansion)
  const words = status ? getMarkWords(status, expansion, options) : null
  if(!words) return null
  return (
    <ExpansionHealthChip
      one
      isStaff={options?.isStaff}
      status={status}
      health={expansion.health}
      words={{
        mark: words.mark,
        statement: sayPhrase(t, i18n, words.statement),
        line: sayPhrase(t, i18n, words.line),
        action: (words.action && actions[words.action]) || null,
      }}
    />
  )
}

const COMPARISON_ICONS = { none: NoChangeIcon, running: RunningIcon, creating: RunningIcon, failed: FailedIcon }

// What the comparison's line says: which releases (when it knows them), and what they change
const getChangesLine = (t, i18n, release) => {
  const names = formatList((release.releases || []).map(getReleaseName), i18n?.language)
  const unnamed = names ? '' : '_unnamed'
  if(!release.changes?.length) return t(`repo.release_expansion.no_changes${unnamed}`, { release: names, ...UNESCAPED })
  const changes = release.changes.flatMap(({ resource, ...counts }) => ['added', 'removed', 'retired', 'changed']
    .filter(change => counts[change])
    .map(change => t(`repo.release_expansion.${resource}_${change}`, { count: counts[change] })))
  return t(`repo.release_expansion.changes${unnamed}`, { release: names, changes: formatList(changes, i18n?.language), ...UNESCAPED })
}

// Why the comparison waits, in one line, or null: the default expansion's last build failed, so it waits for a rebuild
export const getComparisonWaitLine = (t, release) =>
  release?.compareWait === 'default_failed' ? t('repo.release_expansion.waits_for_default_rebuild') : null

// How a new expansion made for newer releases compares with the default expansion: while it's built and compared (or
// waits for the default expansion to be rebuilt), then one of the four answers, with Set as default and a link to
// Compare (both expansions side by side, in a new tab); or that it didn't finish
export const ComparisonChip = ({ release }) => {
  const { t, i18n } = useTranslation()
  if(!release?.expansion || !['running', 'failed', 'answered'].includes(release.phase)) return null
  const state = release.phase === 'answered' ? release.outcome : release.phase
  const Icon = COMPARISON_ICONS[state] || AnsweredIcon
  const waitLine = getComparisonWaitLine(t, release)
  const words = {
    running: { label: t('repo.release_expansion.comparing'), statement: t('repo.release_expansion.comparing_statement'), line: waitLine || t('repo.release_expansion.comparing_line') },
    failed: { label: t('repo.release_expansion.failed'), statement: t('repo.release_expansion.failed_statement'), line: t('repo.release_expansion.failed_line') },
  }[state] || {
    label: t(`repo.release_expansion.outcome_${state}`),
    statement: t(`repo.release_expansion.compared_${state}`),
    line: getChangesLine(t, i18n, release),
    action: {
      label: t('repo.set_as_default'),
      onClick: release.setDefault,
      disabled: release.settingDefault || Boolean(release.writeState?.disabled || release.writeState?.lock),
      reason: getWaitReason(t, release.writeState),
    },
    link: release.compareURL ?
      { label: t('repo.release_expansion.compare_with_default'), href: release.compareURL, always: true, newTab: true } : null,
  }
  return (
    <InfoTip statement={words.statement} line={words.line} action={words.action} link={words.link}>
      <Chip
        size='small'
        variant='outlined'
        icon={<Icon sx={{ ...iconSx, ...(state === 'running' && !waitLine ? { animation: 'ocl-spin 1.6s linear infinite' } : {}) }} />}
        label={words.label}
        data-comparison={state}
        tabIndex={0}
        sx={chipSx}
      />
    </InfoTip>
  )
}

// An expansion whose last build failed (its build_failed_at), for good rather than for the seconds the Processed chip
// shows: the same words as a comparison that didn't finish, and Rebuild, which opens the rebuild confirmation
// (`onRebuild`, left out for someone who can't edit). A finished build gets no chip: its counts are its "ready".
// Whether a row shows its failed build: not while a build of it runs or its rebuild request is out, whose outcome
// replaces it, and not by the Processed chip of the build that failed
export const showsBuildFailed = (expansion, { processingState, rebuilding } = {}) =>
  Boolean(expansion?.build_failed_at) && processingState !== 'processing' && !rebuilding

export const getBuildFailedWords = (t, onRebuild) => ({
  statement: t('repo.release_expansion.failed_statement'),
  line: t('repo.release_expansion.build_failed_line'),
  action: onRebuild ? { label: t('repo.rebuild'), onClick: onRebuild } : null,
})

// `failed`: whether it failed, as the tab last read it (its build_failed_at when it reads nothing newer)
export const BuildFailedChip = ({ expansion, failed = Boolean(expansion?.build_failed_at), onRebuild }) => {
  const { t } = useTranslation()
  if(!failed) return null
  return (
    <InfoTip {...getBuildFailedWords(t, onRebuild)}>
      <Chip
        size='small'
        variant='outlined'
        color='warning'
        icon={<FailedIcon sx={iconSx} />}
        label={t('repo.release_expansion.failed')}
        data-build-failed='true'
        tabIndex={0}
        sx={chipSx}
      />
    </InfoTip>
  )
}
