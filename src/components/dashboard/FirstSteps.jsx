import React from 'react';
import { useTranslation } from 'react-i18next';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography'
import { getEmptyFeedReason } from '../../common/firstSteps'
import EmptyOverview from '../common/EmptyOverview'
import FirstStepButton from '../common/FirstStepButton'

const FindRepositories = ({ place }) => {
  const { t } = useTranslation()
  return <FirstStepButton step='find_repositories' place={place} href='/search/?type=repos'>{t('dashboard.find_repos')}</FirstStepButton>
}

// Above the Community feed, for someone who has nothing in OCL yet
export const FirstStepsCard = ({ user }) => {
  const { t } = useTranslation()
  return (
    <Card variant='outlined' sx={{borderRadius: '10px', borderColor: 'surface.nv80', flexShrink: 0, marginTop: '8px'}}>
      <CardContent sx={{padding: '16px !important', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px'}}>
        <div>
          <Typography component='h3' sx={{fontSize: '18px', fontWeight: 'bold', color: 'surface.dark'}}>{t('dashboard.first_steps')}</Typography>
          <Typography sx={{fontSize: '14px', color: 'default.light'}}>{t('dashboard.first_steps_hint')}</Typography>
        </div>
        <div style={{display: 'flex', flexWrap: 'wrap', gap: '8px'}}>
          <FindRepositories place='home' />
          <FirstStepButton secondary step='create_repository' place='home' href={`${user.url}repos/new`}>{t('repo.create_a_repo')}</FirstStepButton>
        </div>
      </CardContent>
    </Card>
  )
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
    return <EmptyOverview title={t('dashboard.no_following')} label={t('dashboard.no_following_hint')} actions={<FindRepositories place='home_following' />} />
  if(reason === 'all')
    return <EmptyOverview title={t('dashboard.no_updates')} label={t('dashboard.no_updates_hint')} actions={<FindRepositories place='home_all' />} />
  return <EmptyOverview label={t('dashboard.no_events')} />
}
