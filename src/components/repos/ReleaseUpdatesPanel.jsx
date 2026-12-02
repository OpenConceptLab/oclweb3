import React from 'react';
import { Box, Button as MuiButton, Stack, Tooltip, Typography } from '@mui/material';
import {
  InfoOutlined as InfoIcon,
  OpenInNew as OpenInNewIcon,
  WarningAmberOutlined as WarningIcon
} from '@mui/icons-material';
import { useTranslation } from 'react-i18next';

import { dropVersion } from '../../common/utils';
import {
  getCompareExpansionsURL,
  getComparableExpansion,
  getDeletedLocks,
  getReleaseNotice,
  isReleasedCollectionVersion
} from './releaseUpdates';

const labelFromVersionUrl = url => {
  const parts = url.split('/').filter(Boolean);
  // URL form: /<orgs|users>/<owner>/<sources|collections>/<short_code>/<version>/
  if (parts.length >= 5) return `${parts[1]} / ${parts[3]}:${parts[4]}`;
  if (parts.length === 4) return `${parts[1]} / ${parts[3]}:HEAD`;
  return url;
};

const linkSx = {
  '& a': { color: 'primary.main', textDecoration: 'none' },
  '& a:hover': { textDecoration: 'underline' }
};

// an inline icon, so text around it keeps its own spacing
const iconSx = fontSize => ({ fontSize, verticalAlign: 'middle', ml: '2px' });

// a disabled button gets no hover, so the span carries the reason; always rendered, so the button never remounts
const WhileProcessing = ({ processing, children }) => {
  const { t } = useTranslation();
  return (
    <Tooltip title={processing ? t('repo.action_disabled_while_processing') : ''}>
      <span style={{ display: 'inline-flex' }}>{children}</span>
    </Tooltip>
  );
};

const lineSx = { fontSize: '12px', mt: 0.5, display: 'flex', alignItems: 'center', gap: 0.5, flexWrap: 'wrap', ...linkSx };

// React escapes the text already, and version labels hold a slash
const UNESCAPED = { interpolation: { escapeValue: false } };

const versionName = url => url.split('/').filter(Boolean)[4] || 'HEAD';
const repoName = url => url.split('/').filter(Boolean)[3] || url;

const VersionLink = ({ url, label }) => (
  <a href={url} target="_blank" rel="noreferrer">{label || labelFromVersionUrl(url)}</a>
);

const CompareLink = ({ update, label }) => {
  const { t } = useTranslation();
  const url = `${dropVersion(update.newURL)}compare-versions?${new URLSearchParams({ version1: update.newURL, version2: update.oldURL }).toString()}`;
  return (
    <a href={url} target="_blank" rel="noreferrer" style={{ whiteSpace: 'nowrap' }}>
      ({label || t('common.compare')}<OpenInNewIcon sx={iconSx('12px')} />)
    </a>
  );
};

const Arrow = ({ update }) => (
  <>
    <VersionLink url={update.oldURL} />
    {' → '}
    <VersionLink url={update.newURL} />
    <CompareLink update={update} />
  </>
);

// States which repo versions have newer releases, and offers a comparison before a rebuild
const ReleaseUpdatesPanel = ({ expansion, version, expansions, repoUpdates, processing, onCreateSimilar, onRebuild }) => {
  const { t } = useTranslation();
  const notice = getReleaseNotice(expansion, repoUpdates);
  const deletedLocks = getDeletedLocks(expansion);
  if (!notice.count && !deletedLocks) return null;

  const released = isReleasedCollectionVersion(version);
  const comparable = getComparableExpansion(expansion, expansions);
  const versionURL = version?.version_url || version?.url;
  const compareURL = getCompareExpansionsURL(versionURL, expansion, comparable);
  const neutralSx = { ...lineSx, color: 'secondary.main' };

  return (
    <Box sx={{ mt: 1, p: 1.25, borderRadius: '8px', backgroundColor: 'rgba(2, 136, 209, 0.06)' }} data-testid="release-updates">
      {notice.newer.map(group => (
        <Typography key={group.repoURL} component="div" sx={lineSx}>
          <InfoIcon sx={{ width: 14, height: 14, color: 'info.main' }} />
          <Box component="span" sx={{ fontWeight: 700, color: 'info.main' }}>
            {t('repo.release_updates.newer_available', { repo: group.name, ...UNESCAPED })}
          </Box>
          {group.updates.map(update => (
            <React.Fragment key={update.oldURL}>
              <VersionLink url={update.newURL} label={versionName(update.newURL)} />
              <CompareLink update={update} label={t('repo.release_updates.compare_with_version', { version: versionName(update.oldURL), ...UNESCAPED })} />
            </React.Fragment>
          ))}
        </Typography>
      ))}
      {notice.head.map(update => (
        <Typography key={update.oldURL} component="div" sx={lineSx}>
          <Box component="span" sx={{ fontWeight: 700, color: 'info.main' }}>{t('repo.release_updates.case_head')}</Box>
          <Arrow update={update} />
        </Typography>
      ))}
      {notice.unreleased.map(update => (
        <Typography key={update.oldURL} component="div" sx={neutralSx}>
          {t('repo.release_updates.not_released', { version: labelFromVersionUrl(update.oldURL), ...UNESCAPED })}
        </Typography>
      ))}
      {notice.retired.map(update => (
        <Typography key={update.oldURL} component="div" sx={neutralSx}>
          {t('repo.release_updates.retired_since_built', { repo: repoName(update.oldURL), version: versionName(update.oldURL), ...UNESCAPED })}
        </Typography>
      ))}
      {notice.named.length > 0 && (
        <Typography component="div" sx={neutralSx}>
          <span>{t('repo.release_updates.from_naming_references')}</span>
          {notice.named.map((url, index) => (
            <React.Fragment key={url}>
              <VersionLink url={url} />{index < notice.named.length - 1 ? ',' : ''}
            </React.Fragment>
          ))}
        </Typography>
      )}

      {deletedLocks && (
        <Box sx={{ mt: notice.count ? 1 : 0 }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
            <WarningIcon sx={{ width: 14, height: 14, color: 'warning.main' }} />
            <Typography sx={{ fontSize: '12px', fontWeight: 700, color: 'warning.main' }}>
              {t('repo.expansion_health.reason_locked_version_deleted', { count: deletedLocks.count })}
            </Typography>
          </Stack>
          {deletedLocks.urls.map(url => (
            <Typography key={url} sx={lineSx}>{labelFromVersionUrl(url)}</Typography>
          ))}
          {deletedLocks.hiddenCount > 0 && (
            <Typography sx={{ fontSize: '12px', mt: 0.5, color: 'secondary.main' }}>
              {t('repo.expansion_health.hidden_versions', { count: deletedLocks.hiddenCount })}
            </Typography>
          )}
        </Box>
      )}

      <Typography sx={{ fontSize: '12px', mt: 1 }}>
        {t('repo.release_updates.compare_first')}
      </Typography>
      {released && (
        <Typography sx={{ fontSize: '12px', mt: 0.5, fontWeight: 700 }}>
          {t('repo.release_updates.released_nudge')}
        </Typography>
      )}

      <Stack direction="row" spacing={2} sx={{ mt: 0.5, alignItems: 'center', flexWrap: 'wrap', ...linkSx }}>
        <WhileProcessing processing={processing}>
          <MuiButton
            size="small"
            variant="text"
            sx={{ minWidth: 0, p: 0, textTransform: 'none', fontWeight: 700 }}
            disabled={processing}
            onClick={() => onCreateSimilar(expansion)}
          >
            {t('repo.create_similar')}
          </MuiButton>
        </WhileProcessing>
        {compareURL && (
          <Typography component="span" sx={{ fontSize: '13px', fontWeight: 700 }}>
            <a href={compareURL} target="_blank" rel="noreferrer">
              {t('repo.release_updates.compare_with', { mnemonic: comparable.mnemonic, ...UNESCAPED })}<OpenInNewIcon sx={iconSx('13px')} />
            </a>
          </Typography>
        )}
        <WhileProcessing processing={processing}>
          <MuiButton
            size="small"
            variant="text"
            sx={{ minWidth: 0, p: 0, textTransform: 'none', fontWeight: 700 }}
            disabled={processing}
            onClick={() => onRebuild(expansion)}
          >
            {t('repo.rebuild')}
          </MuiButton>
        </WhileProcessing>
      </Stack>
    </Box>
  );
};

export default ReleaseUpdatesPanel;
