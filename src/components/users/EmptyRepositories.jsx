import React from 'react';
import { useTranslation } from 'react-i18next';
import EmptyOverview from '../common/EmptyOverview'
import FirstStepButton from '../common/FirstStepButton'

const EmptyRepositories = ({ user, isCurrentUser, height }) => {
  const { t } = useTranslation()
  return isCurrentUser ?
    <EmptyOverview
      sx={{height}}
      title={t('repo.no_repos_yet')}
      label={t('repo.no_repos_yet_hint')}
      actions={<FirstStepButton step='create_repository' place='profile_repositories' href={`${user.url}repos/new`}>{t('repo.create_a_repo')}</FirstStepButton>}
    /> :
    // an account may have no display name
    <EmptyOverview sx={{height}} label={`${user.name?.trim() || user.username} ${t('user.user_has_not_created_public_repos_suffix')}`} />
}

export default EmptyRepositories
