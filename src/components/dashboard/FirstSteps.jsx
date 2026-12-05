import React from 'react';
import { useTranslation } from 'react-i18next';
import { getEmptyFeedReason } from '../../common/firstSteps'
import EmptyOverview from '../common/EmptyOverview'
import FirstStepButton from '../common/FirstStepButton'

const SearchForRepo = ({ place }) => {
  const { t } = useTranslation()
  return <FirstStepButton step='search_for_repo' place={place} href='/search/?type=repos'>{t('dashboard.search_for_repo')}</FirstStepButton>
}

export const EmptyFeed = ({ scope, account }) => {
  const { t } = useTranslation()
  const reason = getEmptyFeedReason(scope, account)
  if(reason === 'orgs')
    return (
      <EmptyOverview
        title={t('dashboard.no_orgs')}
        label={t('dashboard.no_orgs_hint')}
        actions={<FirstStepButton step='create_organization' place='home_organizations' href='/orgs/new'>{t('org.create_an_org')}</FirstStepButton>}
      />
    )
  if(reason === 'following')
    return <EmptyOverview title={t('dashboard.no_following')} label={t('dashboard.no_following_hint')} actions={<SearchForRepo place='home_following' />} />
  if(reason === 'all')
    return <EmptyOverview title={t('dashboard.no_updates')} label={t('dashboard.no_updates_hint')} actions={<SearchForRepo place='home_all' />} />
  return <EmptyOverview label={t('dashboard.no_events')} />
}
