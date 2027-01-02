import React from 'react';
import { useTranslation } from 'react-i18next';
import Bookmarks from '../common/Bookmarks';
import EmptyOverview from '../common/EmptyOverview'
import Events from '../common/Events';
import useStackedPage from '../../hooks/useStackedPage'

const UserOverview = ({ user, bookmarks, events, height, onLoadMoreEvents, canPin, onBookmarkDelete }) => {
  const { t } = useTranslation()
  const isStacked = useStackedPage()
  const repos = (user?.public_sources || 0) + (user?.public_collections || 0)

  return (
    <div className='col-xs-12 padding-0' style={{height: height || '100%' }}>
      {/* A stacked page scrolls as a whole, so there the activity has no scroller of its own, and long names wrap */}
      <div className='col-xs-9' style={{padding: '0 16px', height: '100%', overflow: 'auto', width: '100%', ...(isStacked ? {overflowWrap: 'anywhere'} : {})}}>
        <Bookmarks bookmarks={bookmarks} canPin={canPin} onDelete={onBookmarkDelete} style={{marginTop: '16px'}} oneColumn={isStacked} />
        {
          Boolean(events?.length) &&
            <Events user={user} events={events} height={height} maxHeight={isStacked ? 'none' : undefined} onLoadMore={onLoadMoreEvents} />
        }
        {
          Boolean(user?.url && repos == 0 && events?.length === 0) &&
            <div className='col-xs-12' style={{marginTop: isStacked ? '24px' : '15%', marginBottom: '16px'}}>
              <EmptyOverview label={`${user.name} ${t('user.user_has_not_created_public_repos_suffix')}`} />
            </div>
        }
      </div>
    </div>
  )
}

export default UserOverview
