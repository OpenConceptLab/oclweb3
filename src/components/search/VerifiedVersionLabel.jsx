import React from 'react';
import { useTranslation } from 'react-i18next';
import Typography from '@mui/material/Typography';
import VerifiedIcon from '@mui/icons-material/GppGoodOutlined';
import { VERIFIED_COLORS } from '../repos/verifiedColors';

// The small Verified mark. With a `version` it names it ("Verified · <version>"), for use beside a repository's name.
export const VerifiedMark = ({ version }) => {
  const { t } = useTranslation();
  return (
    <Typography component='span' variant='caption' sx={{display: 'inline-flex', alignItems: 'center', gap: '3px', whiteSpace: 'nowrap', color: VERIFIED_COLORS.dark, fontWeight: 'fontWeightMedium'}}>
      <VerifiedIcon sx={{fontSize: '14px', color: VERIFIED_COLORS.main, alignSelf: 'center'}} />
      {version ? t('search.verified_version', {version}) : t('repo.verification.verified')}
    </Typography>
  );
};

// A concept result's version with the Verified mark inside it. It sits in the repository button, so it isn't
// a link of its own.
const VerifiedVersionLabel = ({ version }) => (
  <span style={{display: 'inline-flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap'}}>
    {version}
    <VerifiedMark />
  </span>
);

export default VerifiedVersionLabel;
