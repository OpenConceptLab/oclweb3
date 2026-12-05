import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';

import { buildRepoPath } from '../../common/repoRoute';
import { getLoginURL, isLoggedIn } from '../../common/utils';
import Link from '../common/Link';
import Error404 from '../errors/Error404';
import NetworkError from '../errors/NetworkError';
import { asksForVersion, getAskedName, UNAVAILABLE } from './loadProblem';

// Brings the person back to this address
const onSignIn = () => getLoginURL(window.location.href).then(url => { window.location.href = url })

// In place of a repository's content, when it or the version its address names can't be shown (loadProblem.js)
const RepoNotShown = ({ problem, route, repo, onRetry }) => {
  const { t } = useTranslation()
  const name = getAskedName(route)
  const getTitle = (key, unnamedKey) => (
    <Box component='span' sx={{fontWeight: 600, overflowWrap: 'anywhere'}}>
      {name ? t(key, {name, interpolation: {escapeValue: false}}) : t(unnamedKey)}
    </Box>
  )

  if(problem === UNAVAILABLE)
    return (
      <Error404
        nested
        message={getTitle('repo.unavailable', 'repo.version_unavailable_unnamed')}
        description={t(isLoggedIn() ? 'repo.unavailable_detail' : 'repo.unavailable_detail_signed_out')}
        action={
          <Box sx={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 2, rowGap: 1, maxWidth: '100%'}}>
            {!isLoggedIn() && <Button variant='contained' onClick={onSignIn} sx={{textTransform: 'none'}}>{t('auth.sign_in')}</Button>}
            {/* the same tab without a version, which opens as any address without one does */}
            {
              repo &&
                <Link
                  component={RouterLink}
                  to={buildRepoPath(route, {version: '', expansion: '', resource: ''})}
                  sx={{fontSize: '14px', overflowWrap: 'anywhere'}}
                  label={t('repo.go_to', {name: repo.short_code, interpolation: {escapeValue: false}})}
                />
            }
          </Box>
        }
      />
    )

  return (
    <NetworkError
      nested
      message={getTitle('repo.failed', asksForVersion(route) ? 'repo.version_failed_unnamed' : 'repo.repository_failed_unnamed')}
      description={t('repo.failed_detail')}
      action={<Button variant='contained' onClick={onRetry} sx={{textTransform: 'none'}}>{t('common.try_again')}</Button>}
    />
  )
}

export default RepoNotShown
