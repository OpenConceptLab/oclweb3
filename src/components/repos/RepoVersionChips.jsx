import React from 'react';
import { Badge, Stack, Tooltip, Typography } from '@mui/material';
import {
  AutoModeOutlined as EvaluatedIcon,
  LockOutlined as LockIcon,
  TouchAppOutlined as ExplicitIcon
} from '@mui/icons-material';
import { useTranslation } from 'react-i18next';

import { OperationsContext } from '../app/LayoutContext';
import RepoChip from './RepoChip';
import { getExpansionRepoVersions } from './expansionRepoVersions';

const ICON_SX = { width: 16, height: 16, color: 'secondary.main' };

const LOCK_BADGE_SX = {
  bottom: '50%', width: 16, minWidth: 16, height: 16, p: 0, borderRadius: '50%', backgroundColor: 'grey.300'
};

const LOCK_TOOLTIPS = {
  kept: 'repo.repo_version_lock_kept_tooltip',
  until_rebuild: 'repo.repo_version_locked_tooltip'
};

const Flag = ({ title, Icon, sx }) => (
  <Tooltip title={title} arrow>
    <span role="img" aria-label={title} style={{ display: 'inline-flex' }}>
      <Icon sx={{ ...ICON_SX, ...sx }} />
    </span>
  </Tooltip>
);

// What the lock on a repo version does is in its tooltip
export const RepoVersionLock = ({ lock }) => {
  const { t } = useTranslation();
  return <Flag title={t(LOCK_TOOLTIPS[lock])} Icon={LockIcon} sx={{ width: 12, height: 12 }} />;
};

// An expansion's repo versions as small chips: explicit first, then evaluated, locked ones first in each
const RepoVersionChips = ({ expansion }) => {
  const { t } = useTranslation();
  const { toggles } = React.useContext(OperationsContext) || {};
  const items = getExpansionRepoVersions(expansion, Boolean(toggles?.EXPANSION_LOCKED_REPO_VERSION_TOGGLE));
  if (!items.length)
    return <Typography sx={{ fontSize: '12px', color: 'secondary.main' }}>{t('common.none')}</Typography>;

  return (
    <Stack spacing={0.5} sx={{ minWidth: 0 }}>
      {items.map(item => (
        <Stack key={item.key} direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
            {item.explicit && <Flag title={t('repo.repo_version_explicit_tooltip')} Icon={ExplicitIcon} />}
            {item.evaluated && <Flag title={t('repo.repo_version_evaluated_tooltip')} Icon={EvaluatedIcon} />}
          </Stack>
          <Badge
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            badgeContent={item.lock && <RepoVersionLock lock={item.lock} />}
            sx={{ minWidth: 0, maxWidth: '100%', '& .MuiBadge-badge': LOCK_BADGE_SX }}
          >
            <RepoChip repo={item.version} size="small" hideType sx={{ maxWidth: '100%', minWidth: 0 }} />
          </Badge>
        </Stack>
      ))}
    </Stack>
  );
};

export default RepoVersionChips;
