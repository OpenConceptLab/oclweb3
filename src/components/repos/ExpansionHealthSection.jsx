import React from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';

import { formatDate, isStaffUser } from '../../common/utils';
import ExpansionHealthChip from './ExpansionHealthChip';
import RepoChip from './RepoChip';
import { getRepoFromURL } from './expansionRepoVersions';
import {
  FRESHNESS_KEYS,
  getDefaultExpansionHealthStatus,
  getHealthDescriptionKey,
  getHeadResolvedRepositories,
  getHealthReasons,
  getMemberClassCounts,
  getMultipleNamedVersions,
  isShownTo
} from './expansionHealth';

const RESOURCE_TYPES = ['concepts', 'mappings'];
const MEMBER_CLASSES = ['release', 'head', 'unreleased', 'interim', 'mismatch', 'ambiguous', 'unattributed'];
// i18next would otherwise escape the slashes in a formatted date
const UNESCAPED = { interpolation: { escapeValue: false } };

// a deleted version has no page to link to
const URLList = ({ urls }) => urls.length ? (
  <Box component="ul" sx={{ pl: 2.5, mt: 0.5, mb: 0 }}>
    {urls.map(url => (
      <li key={url}>
        <Typography component="span" sx={{ fontSize: '13px', wordBreak: 'break-word' }}>{url}</Typography>
      </li>
    ))}
  </Box>
) : null;

// Repositories the health names, as small repo chips; a HEAD-resolved one is marked HEAD
const RepoChipList = ({ urls, version }) => urls.length ? (
  <Stack spacing={0.5} sx={{ mt: 0.5, alignItems: 'flex-start' }}>
    {urls.map(url => {
      const repo = getRepoFromURL(url, version);
      return repo ? (
        <RepoChip key={url} repo={repo} size="small" hideType sx={{ maxWidth: '100%', minWidth: 0 }} />
      ) : (
        <Typography key={url} component="span" sx={{ fontSize: '13px', wordBreak: 'break-word' }}>{url}</Typography>
      );
    })}
  </Stack>
) : null;

const SubHeading = ({ children }) => (
  <Typography sx={{ fontSize: '13px', fontWeight: 700, color: 'surface.contrastText', mt: 1.5 }}>
    {children}
  </Typography>
);

const ReasonList = ({ reasons }) => {
  const { t } = useTranslation();
  return reasons.length ? (
    <Box component="ul" sx={{ pl: 2.5, mt: 0.5, mb: 0 }}>
      {reasons.map(reason => (
        <li key={reason.code}>
          <Typography sx={{ fontSize: '13px' }}>
            {t(reason.key, { count: reason.count, code: reason.code })}
          </Typography>
          {(reason.headConcepts > 0 || reason.headMappings > 0) && (
            <Typography sx={{ fontSize: '12px', color: 'secondary.main' }}>
              {t('repo.expansion_health.head_objects', { concepts: reason.headConcepts, mappings: reason.headMappings })}
            </Typography>
          )}
          {reason.code === 'locked_version_deleted' ? <URLList urls={reason.urls} /> : <RepoChipList urls={reason.urls} />}
          {reason.hiddenCount > 0 && (
            <Typography sx={{ fontSize: '12px', color: 'secondary.main' }}>
              {t('repo.expansion_health.hidden_versions', { count: reason.hiddenCount })}
            </Typography>
          )}
        </li>
      ))}
    </Box>
  ) : null;
};

// The stored health of an expansion: its named problems and how its members were judged
const ExpansionHealthSection = ({ expansion }) => {
  const { t } = useTranslation();
  const status = getDefaultExpansionHealthStatus(expansion);
  if (!status) return null;

  // owners see their marks only; staff see the back end's too
  const isStaff = isStaffUser();
  const health = isStaff || !expansion.health ? expansion.health :
    { ...expansion.health, reasons: (expansion.health.reasons || []).filter(reason => isShownTo(reason?.code)) };
  const reasons = getHealthReasons(health);
  const headResolved = getHeadResolvedRepositories(health);
  const multipleNamed = getMultipleNamedVersions(health);
  const memberCounts = getMemberClassCounts(health);
  const problems = reasons.filter(reason => reason.problem);
  const information = reasons.filter(reason => !reason.problem);
  const description = getHealthDescriptionKey(status, reasons, headResolved.length > 0);

  return (
    <Box sx={{ mb: 2 }} data-testid="expansion-health">
      <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
        <Typography sx={{ fontSize: '15px', fontWeight: 700, color: 'surface.contrastText' }}>
          {t('repo.expansion_health.title')}
        </Typography>
        <ExpansionHealthChip status={status} health={health} />
      </Stack>
      {status.state && FRESHNESS_KEYS[status.freshness] && (
        <Typography sx={{ fontSize: '13px', color: 'warning.main', mt: 0.5 }}>
          {t(FRESHNESS_KEYS[status.freshness])}
        </Typography>
      )}
      <Typography sx={{ fontSize: '13px', color: 'secondary.main', mt: 0.5 }}>
        {t(description)}
      </Typography>

      <ReasonList reasons={problems} />
      {information.length > 0 && (
        <>
          <SubHeading>{t('repo.expansion_health.information')}</SubHeading>
          <ReasonList reasons={information} />
        </>
      )}

      {headResolved.length > 0 && (
        <>
          <SubHeading>{t('repo.expansion_health.head_resolved_repositories')}</SubHeading>
          <RepoChipList urls={headResolved} version="HEAD" />
        </>
      )}
      {multipleNamed.length > 0 && (
        <Typography sx={{ fontSize: '13px', color: 'secondary.main', mt: 1.5 }}>
          {t('repo.expansion_health.multiple_named_versions', { count: multipleNamed.length })}
        </Typography>
      )}
      {Object.keys(memberCounts).length > 0 && (
        <>
          <SubHeading>{t('repo.expansion_health.members')}</SubHeading>
          {RESOURCE_TYPES.filter(resourceType => memberCounts[resourceType]).map(resourceType => (
            <Box key={resourceType} sx={{ mt: 0.5 }}>
              <Typography sx={{ fontSize: '13px', fontWeight: 600 }}>
                {t(`repo.expansion_health.members_${resourceType}`)}
              </Typography>
              <Box component="ul" sx={{ pl: 2.5, mt: 0.25, mb: 0 }}>
                {MEMBER_CLASSES.filter(memberClass => memberCounts[resourceType][memberClass]).map(memberClass => (
                  <li key={memberClass}>
                    <Typography sx={{ fontSize: '13px' }}>
                      {t(`repo.expansion_health.member_${memberClass}`)}: {memberCounts[resourceType][memberClass].toLocaleString()}
                    </Typography>
                  </li>
                ))}
              </Box>
            </Box>
          ))}
        </>
      )}
      {health?.computed_at && (
        <Typography sx={{ fontSize: '12px', color: 'secondary.main', mt: 1 }}>
          {t('repo.expansion_health.checked_at', { date: formatDate(health.computed_at), ...UNESCAPED })}
        </Typography>
      )}
    </Box>
  );
};

export default ExpansionHealthSection;
