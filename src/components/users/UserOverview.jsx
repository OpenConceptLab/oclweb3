import React from 'react';
import { useTranslation } from 'react-i18next';
import Bookmarks from '../common/Bookmarks';
import EmptyOverview from '../common/EmptyOverview'
import Events from '../common/Events';
import FirstStepButton from '../common/FirstStepButton'
import { hasNoContent } from '../../common/firstSteps'
import useEmptyAccount from '../../hooks/useEmptyAccount'

const UserOverview = ({ user, bookmarks, events, height, onLoadMoreEvents, canPin, onBookmarkDelete }) => {
  const { t } = useTranslation()
  const repos = (user?.public_sources || 0) + (user?.public_collections || 0)
  const emptyAccount = useEmptyAccount(user)
  const offersFirstRepo = hasNoContent(emptyAccount) && Array.isArray(events) && !bookmarks?.length

  return (
    <div className='col-xs-12 padding-0' style={{height: height || '100%' }}>
      <div className='col-xs-9' style={{padding: '0 16px', height: '100%', overflow: 'auto', width: '100%'}}>
        <Bookmarks bookmarks={bookmarks} canPin={canPin} onDelete={onBookmarkDelete} style={{marginTop: '16px'}} />
        {
          Boolean(events?.length) &&
            <Events user={user} events={events} height={height} onLoadMore={onLoadMoreEvents} />
        }
        {
          offersFirstRepo &&
            <div className='col-xs-12' style={{marginTop: '10%', marginBottom: '16px'}}>
              <EmptyOverview
                title={t('user.first_repo')}
                label={t('user.first_repo_hint')}
                actions={<FirstStepButton step='create_repository' place='profile_overview' href={`${user.url}repos/new`}>{t('repo.create_a_repo')}</FirstStepButton>}
              />
            </div>
        }
        {
          Boolean(user?.url && repos == 0 && events?.length === 0 && !offersFirstRepo) &&
            <div className='col-xs-12' style={{marginTop: '15%', marginBottom: '16px'}}>
              <EmptyOverview label={`${user.name} ${t('user.user_has_not_created_public_repos_suffix')}`} />
            </div>
        }
      </div>
    </div>
  )
}

export default UserOverview
