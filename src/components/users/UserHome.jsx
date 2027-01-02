import React from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useHistory, useLocation } from 'react-router-dom'
import Paper from '@mui/material/Paper'
import { getCurrentUser, refreshCurrentUserCache } from '../../common/utils'
import usePins from '../../hooks/usePins'
import useStackedPage, { STACKED_PAGE_STYLE, STACKED_COLUMN_STYLE } from '../../hooks/useStackedPage'
import { COLORS } from '../../common/colors'
import APIService from '../../services/APIService'
import CommonTabs from '../common/CommonTabs';
import Search from '../search/Search';
import useDefaultFiltersOpen, { PROFILE_LIST_MIN_WIDTH } from '../../hooks/useDefaultFiltersOpen';
import Error40X from '../errors/Error40X';
import UserOverview from './UserOverview';
import UserSummary from './UserSummary'
import UserProfile, { UserProfileHeader, UserProfileDetails } from './UserProfile'
import useProfileTabs from '../../hooks/useProfileTabs'
import ProfileTabContent from '../common/ProfileTabContent'
import EmptyRepositories from './EmptyRepositories'
import { isOnePathPart, isOwnUser } from '../../common/ownAnswer';

// On a narrow page the tabs share the width while their names fit, and scroll when they don't
const STACKED_TABS_SX = {'.MuiTab-root': {flex: '1 1 auto', minWidth: 'min-content', padding: '12px 8px'}}
// On a short window, such as a phone on its side, a stacked page scrolls rather than squeeze a tab's content
const STACKED_TAB_MIN_HEIGHT = 400
// Beside open filters a narrow tab scrolls sideways, to a list this wide
const STACKED_LIST_MIN_WIDTH = 280

const UserHome = () => {
  const { t } = useTranslation()
  const isStacked = useStackedPage()
  const params = useParams()
  const history = useHistory()
  const location = useLocation()
  const [tab, setTab] = React.useState(findTab || 'overview')
  const [defaultFiltersOpen, onFiltersOpenChange, listRef] = useDefaultFiltersOpen(PROFILE_LIST_MIN_WIDTH)
  const [user, setUser] = React.useState({})
  const [status, setStatus] = React.useState(false)
  const { pins: bookmarks, canPin, deletePin } = usePins(params?.user ? {type: 'user', id: params.user} : false)
  const [events, setEvents] = React.useState(false)
  const [eventsPage, setEventsPage] = React.useState(0)
  const [haveMoreEvents, setHaveMoreEvents] = React.useState(false)
  const height = 'calc(var(--app-height) - 95px)'
  const getTabHeight = toSubtract => `max(${isStacked ? STACKED_TAB_MIN_HEIGHT : 0}px, calc(var(--app-height) - ${toSubtract}px))`
  const extraTabs = useProfileTabs('users', params?.user)
  const TABS = [
    {key: 'overview', label: t('common.overview')},
    {key: 'repos', label: t('repo.repos')},
    ...extraTabs.map(({key, label}) => ({key, label}))
  ]
  const TAB_KEYS = TABS.map(tab => tab.key)
  const findTab = () => TAB_KEYS.includes(params?.tab) ? params.tab : 'overview'
  const currentUser = getCurrentUser()
  const isCurrentUser = Boolean(currentUser?.username && currentUser?.username == params.user)
  // The page is keyed by person (App.jsx); a late answer for a profile that's gone doesn't touch the next one's page
  const mounted = React.useRef(true)
  React.useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const reset = () => {
    setEvents(false)
    setEventsPage(0)
    setUser({})
    fetchUser(true)
  }

  const fetchUser = reset => {
    if(isCurrentUser) {
      setStatus(200)
      setUser(getCurrentUser())
      fetchEvents(reset)
      refreshCurrentUserCache(response => {
        if(mounted.current && response?.data?.username === params.user)
          setUser(response.data)
      })
    } else {
      if(!isOnePathPart(params.user)) {
        setStatus(404)
        return
      }
      APIService.users(params.user).get(null, null, {includeSubscribedOrgs: true, includeFollowing: true}, true).then(response => {
        const newStatus = response?.status || response?.response?.status
        const data = response?.data || response?.response?.data || {}
        const isOwn = newStatus === 200 && isOwnUser(params.user, data)
        setStatus(newStatus === 200 && !isOwn ? 404 : newStatus)
        if(isOwn) {
          setUser(data)
          fetchEvents(reset)
        }
      })
    }
  }

  const fetchEvents = reset => {
    if(params?.user) {
      const isReset = reset === true
      APIService.users(params?.user).appendToUrl('events/').get(null, null, {limit: 5, page: isReset ? 1 : (eventsPage + 1)}).then(response => {
        if(!mounted.current)
          return
        setEvents([...(isReset ? [] : events || []), ...(response?.data?.length ? response.data : [])])
        setEventsPage(response?.headers?.page_number ? parseInt(response.headers.page_number) : 0)
        setHaveMoreEvents(Boolean(response?.headers?.next))
        setTimeout(() => {
          const el = mounted.current && document.getElementById('events-timeline')
          if(el) {
            el.scrollTop = el.scrollHeight
          }
        }, 50)
      })
    }
  }

  // The stacked page scrolls, and the summary's links open a tab from below it, even the one that's already open
  const pageRef = React.useRef(null)
  const tabsRef = React.useRef(null)
  React.useEffect(() => {
    if(!isStacked || !tabsRef.current)
      return
    const above = tabsRef.current.getBoundingClientRect().top - pageRef.current.getBoundingClientRect().top
    if(above < 0)
      pageRef.current.scrollTop += above
  }, [location.key])

  const onTabChange = (event, newTab) => {
    if(newTab) {
      setTab(newTab)
      let URL = user.url
      if(newTab !== 'overview') {
        URL += '/' + newTab
      }
      history.push(URL.replace('//', '/'))
    }
  }



  React.useEffect(
    () => {
      reset()
    }, [params.user]
  )
  // A tab this viewer doesn't get (someone else's Mapping Projects) shows Overview instead
  React.useEffect(() => { setTab(findTab()) }, [params.tab, TAB_KEYS.join()])

  const baseHeightToDeduct = 150
  return (
    <div ref={pageRef} className='col-xs-12 padding-0' style={isStacked ? STACKED_PAGE_STYLE : {}}>
      {
        user?.url &&
          <React.Fragment>
            <div className='col-xs-3' style={{height: height, padding: '24px 24px 24px 8px', maxWidth: '20%', overflow: 'auto', ...(isStacked ? {...STACKED_COLUMN_STYLE, padding: '12px 8px'} : {})}}>
              {isStacked ? <UserProfileHeader user={user} /> : <UserProfile user={user} />}
            </div>
            <div ref={tabsRef} className='col-xs-10 padding-0' style={{backgroundColor: COLORS.primary.contrastText, borderRadius: '10px', height: height, maxWidth: '80%', border: `1px solid ${COLORS.surface.nv80}`, borderTop: 'none', ...(isStacked ? STACKED_COLUMN_STYLE : {})}}>
              <div ref={listRef} className='padding-0 col-xs-12' style={{width: isStacked ? '100%' : 'calc(100% - 272px)'}}>
                <CommonTabs TABS={TABS} value={tab} onChange={onTabChange} variant={isStacked ? 'scrollable' : 'fullWidth'} sx={{borderTopLeftRadius: '10px', ...(isStacked ? STACKED_TABS_SX : {})}} />
                {
                  tab === 'repos' && defaultFiltersOpen !== null &&
                    <Search
                      resource='repos'
                      url={user?.url + 'repos/'}
                      nested
                      noTabs
                      filtersHeightToSubtract={baseHeightToDeduct}
                      resultContainerStyle={{height: getTabHeight(baseHeightToDeduct + 88), overflow: 'auto'}}
                      containerStyle={{padding: 0, ...(isStacked ? {overflowX: 'auto'} : {})}}
                      minResultsWidth={isStacked ? STACKED_LIST_MIN_WIDTH : undefined}
                      defaultFiltersOpen={defaultFiltersOpen}
                      onFiltersOpenChange={onFiltersOpenChange}
                      resultSize='medium'
                      excludedColumns={['owner']}
                      emptyState={<EmptyRepositories user={user} isCurrentUser={isCurrentUser} height={getTabHeight(baseHeightToDeduct)} />}
                    />
                }
                {
                  extraTabs.filter(extra => extra.key === tab).map(extra => (
                    <ProfileTabContent key={extra.key} tab={extra} ownerType='users' owner={params.user} height={getTabHeight(baseHeightToDeduct)} minHeight={isStacked ? STACKED_TAB_MIN_HEIGHT : undefined} />
                  ))
                }
                {
                  tab === 'overview' &&
                    <UserOverview user={user} bookmarks={bookmarks} events={events} height={isStacked ? 'auto' : height} onLoadMoreEvents={haveMoreEvents ? fetchEvents : false} canPin={canPin} onBookmarkDelete={deletePin} />
                }
              </div>

              <Paper component='div' className='col-xs-12' sx={{height: isStacked ? 'auto' : 'calc(var(--app-height) - 96px)', width: isStacked ? '100%' : '272px !important', borderLeft: isStacked ? 'none' : '0.5px solid', borderTop: '0.5px solid', borderColor: 'surface.nv80', borderRadius: isStacked ? '0 0 10px 10px' : '0 10px 10px 0', boxShadow: 'none', padding: '16px', overflow: 'auto', backgroundColor: 'surface.n96'}}>
                <UserSummary user={user} />
              </Paper>
            </div>
            {
              isStacked &&
                <div className='col-xs-12' style={{padding: '8px'}}>
                  <UserProfileDetails user={user} />
                </div>
            }
          </React.Fragment>
      }
      {
        !user?.url && status && status !== 200 && <Error40X status={status} />
      }
    </div>
  )
}

export default UserHome
