import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';

import { buildRepoPath } from '../../common/repoRoute';
import { getLoginURL, isLoggedIn } from '../../common/utils';
import Error404 from '../errors/Error404';
import NetworkError from '../errors/NetworkError';
import { asksForVersion, getAskedVersion, UNAVAILABLE } from './loadProblem';

const BUTTON_SX = {textTransform: 'none', maxWidth: '100%', overflowWrap: 'anywhere', '&, &:hover, &:focus': {color: 'primary.contrastText', textDecoration: 'none'}}

// Brings the person back to this address
const onSignIn = () => getLoginURL(window.location.href).then(url => { window.location.href = url })

// In place of a repository's content, when it or the version its address names can't be shown (loadProblem.js)
const RepoNotShown = ({ problem, route, repo, latestRelease, onRetry }) => {
  const { t } = useTranslation()
  const version = getAskedVersion(route)
  const tVersion = (key, name) => t(`repo.${key}`, {version: name, interpolation: {escapeValue: false}})
  const toTitle = text => <Box component='span' sx={{fontWeight: 600, overflowWrap: 'anywhere'}}>{text}</Box>

  if(problem === UNAVAILABLE)
    return (
      <Error404
        nested
        message={toTitle(version ? tVersion('version_unavailable', version) : t('repo.version_unavailable_unnamed'))}
        description={t(isLoggedIn() ? 'repo.version_unavailable_detail' : 'repo.version_unavailable_detail_signed_out')}
        action={
          <Box sx={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 1, maxWidth: '100%'}}>
            {/* a concept, mapping or tab in the address stays, so the button opens the same one there */}
            <Button variant='contained' component={Link} to={buildRepoPath(route, {version: latestRelease || 'HEAD', expansion: ''})} sx={BUTTON_SX}>
              {latestRelease ? tVersion('open_latest_release', latestRelease) : t('repo.open_head')}
            </Button>
            {!isLoggedIn() && <Button variant='text' onClick={onSignIn} sx={{textTransform: 'none'}}>{t('auth.sign_in')}</Button>}
          </Box>
        }
      />
    )

  const getFailedTitle = () => {
    if(!asksForVersion(route) && !repo)
      return t('repo.repository_failed')
    return version ? tVersion('version_failed', version) : t('repo.version_failed_unnamed')
  }
  return (
    <NetworkError
      nested
      message={toTitle(getFailedTitle())}
      description={t('repo.failed_detail')}
      action={<Button variant='contained' onClick={onRetry} sx={BUTTON_SX}>{t('common.try_again')}</Button>}
    />
  )
}

export default RepoNotShown
