import React from 'react';
import { Box, Chip, Stack, Tooltip } from '@mui/material';
import {
  ErrorOutlineOutlined as ProblemIcon,
  InfoOutlined as InfoIcon,
  Sync as PendingIcon,
  History as NotCurrentIcon
} from '@mui/icons-material';
import { visuallyHidden } from '@mui/utils';
import { useTranslation } from 'react-i18next';

import { FRESHNESS_KEYS, getHealthChips } from './expansionHealth';

const getChipLabel = (t, chip) => chip.label || t(chip.key, { count: chip.count, code: chip.code });

// The named problems and neutral facts of a stored health, marked when out of date; nothing when it checks out
const ExpansionHealthChip = ({ status, health, onClick }) => {
  const { t } = useTranslation();
  const chips = getHealthChips(status, health);
  if (!chips.length) return null;

  const freshness = status.state && FRESHNESS_KEYS[status.freshness] ? t(FRESHNESS_KEYS[status.freshness]) : null;
  const FreshnessIcon = status.freshness === 'pending' ? PendingIcon : NotCurrentIcon;
  const tooltip = [freshness, onClick ? t('repo.expansion_health.view_details') : null].filter(Boolean).join(' · ');

  return (
    <Stack component="span" direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, alignItems: 'center' }}>
      {chips.map(chip => {
        const label = getChipLabel(t, chip);
        const Icon = chip.checking ? PendingIcon : (chip.problem ? ProblemIcon : InfoIcon);
        return (
          <Tooltip key={chip.id} title={tooltip}>
            <Chip
              size="small"
              variant="outlined"
              color={chip.problem ? 'warning' : 'default'}
              icon={<Icon sx={{ fontSize: '14px !important' }} />}
              label={freshness ? (
                <Stack component="span" direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                  <span>{label}</span>
                  <FreshnessIcon sx={{ fontSize: '14px' }} aria-hidden />
                  <Box component="span" sx={visuallyHidden}>{freshness}</Box>
                </Stack>
              ) : label}
              aria-label={onClick ? [`${t('repo.expansion_health.title')}: ${label}`, freshness].filter(Boolean).join(', ') : undefined}
              onClick={onClick ? event => {
                event.stopPropagation();
                onClick(event);
              } : undefined}
              sx={{ height: '22px', fontWeight: 600, ...(freshness ? { borderStyle: 'dashed' } : {}) }}
            />
          </Tooltip>
        );
      })}
    </Stack>
  );
};

export default ExpansionHealthChip;
