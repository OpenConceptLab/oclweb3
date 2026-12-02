import React from 'react';
import { Stack, Tooltip, Typography } from '@mui/material';
import {
  AutoModeOutlined as EvaluatedIcon,
  LockOutlined as LockIcon,
  TouchAppOutlined as ExplicitIcon
} from '@mui/icons-material';
import { useTranslation } from 'react-i18next';

import RepoChip from './RepoChip';
import { getExpansionRepoVersions } from './expansionRepoVersions';

const ICON_SX = { width: 16, height: 16, color: 'secondary.main' };

const Flag = ({ title, Icon, sx }) => (
  <Tooltip title={title} arrow>
    <Icon sx={{ ...ICON_SX, ...sx }} />
  </Tooltip>
);

// An expansion's repo versions as small chips: explicit first, then evaluated, locked ones first in each
const RepoVersionChips = ({ expansion, emptyLabel }) => {
  const { t } = useTranslation();
  const items = getExpansionRepoVersions(expansion);
  if (!items.length)
    return <Typography sx={{ fontSize: '12px', color: 'secondary.main' }}>{emptyLabel || t('common.none')}</Typography>;

  return (
    <Stack spacing={0.5} sx={{ minWidth: 0 }}>
      {items.map(item => (
        <Stack key={item.key} direction="row" spacing={0.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0, minWidth: '32px' }}>
            {item.explicit && <Flag title={t('repo.repo_version_explicit_tooltip')} Icon={ExplicitIcon} />}
            {item.evaluated && <Flag title={t('repo.repo_version_evaluated_tooltip')} Icon={EvaluatedIcon} />}
          </Stack>
          <RepoChip repo={item.version} size="small" hideType sx={{ maxWidth: '100%', minWidth: 0 }} />
          {item.locked && <Flag title={t('repo.repo_version_locked_tooltip')} Icon={LockIcon} sx={{ color: 'primary.main' }} />}
        </Stack>
      ))}
    </Stack>
  );
};

export default RepoVersionChips;
