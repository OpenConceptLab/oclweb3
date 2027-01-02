import React from 'react';
import { useHistory } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import moment from 'moment'

import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card';
import CardHeader from '@mui/material/CardHeader';
import CardContent from '@mui/material/CardContent';
import Avatar from '@mui/material/Avatar';
import Skeleton from '@mui/material/Skeleton'
import HighlightIcon from '@mui/icons-material/CampaignOutlined';

import isEmpty from 'lodash/isEmpty'

import { WHITE } from '../../common/colors'
import { getSiteTitle } from '../../common/utils'
import useStackedPage from '../../hooks/useStackedPage'
import EntityIcon from '../common/EntityIcon';
import EntityChip from '../common/EntityChip';
import Link from '../common/Link'
import EmptyOverview from '../common/EmptyOverview'

const EventCard = ({ event, highlight }) => {
  const history = useHistory()
  const { t } = useTranslation()
  const isStacked = useStackedPage()
  const getTitle = (event, object, includeSubtitle) => {
    let title = object?.id || object?.username || object?.name
    const eventType = event?.event_type?.toLowerCase()
    const translatedEventType = t(`common.event_types.${eventType}`, { defaultValue: eventType }).toLowerCase();
    let subTitle
    if(event?.referenced_object?.type)
      subTitle = t(`common.event_object_types.${event.referenced_object.type}`, { defaultValue: event.referenced_object.type.toLowerCase() })
    else
      subTitle = getSiteTitle()
    return (
      // On a phone the name and what they did wrap, so the type the chip leaves out stays in view
      <span style={{display: 'flex', alignItems: 'center', ...(isStacked ? {flexWrap: 'wrap', columnGap: '4px'} : {})}}>
        <Typography component='span' sx={{fontWeight: 'bold', ...(isStacked ? {minWidth: 0} : {})}}>
          <Link label={title} href={object.url} sx={{color: 'secondary.main', fontSize: '16px', fontWeight: 'bold', minWidth: 'auto', ...(isStacked ? {overflowWrap: 'anywhere', textAlign: 'left'} : {})}} />
        </Typography>
        {
          includeSubtitle &&
            <Typography component='span' sx={{marginLeft: isStacked ? 0 : '4px'}}>
              {translatedEventType} {subTitle}
            </Typography>
        }
      </span>
    )
  }
  return (
    <Card sx={[{
      boxShadow: 'none',
      border: '1px solid',
      borderColor: 'surface.nv80',
      borderRadius: '10px'
    }, highlight ? {
      margin: '0 0 16px 0'
    } : {
      margin: '8px 0 16px 0'
    }]}>
      <CardHeader
        avatar={
          <Avatar sx={{width: '45px', height: '45px', backgroundColor: event.object?.logo_url ? 'transparent' : 'primary.60', cursor: 'pointer'}} onClick={() => history.push(event.object?.version_url || event.object?.url)}>
            <EntityIcon noLink strict entity={event.object} sx={{color: WHITE}} />
          </Avatar>
        }
        title={getTitle(event, event.object, true)}
        subheader={moment(event.created_at).fromNow()}
      />
      {
        event?.referenced_object?.type &&
          <CardContent sx={{backgroundColor: 'surface.main', margin: '0 16px 16px 16px', borderRadius: '10px', padding: '16px !important', display: 'flex', borderColor: 'surface.main', ...(isStacked ? {'& > *': {minWidth: 0}} : {})}}>
            {/* The title says its type, and a phone has no room for it twice */}
            <EntityChip entity={event.referenced_object} hideType={isStacked} sx={{color: WHITE, cursor: 'pointer'}} onClick={() => history.push(event.referenced_object?.version_url || event.referenced_object?.url)} />
          </CardContent>
      }
    </Card>
  );
}
const HighlightCard = props => {
  const { t } = useTranslation()
  return (
    <Card variant="outlined" sx={{backgroundColor: 'surface.main', marginBottom: '16px', borderRadius: '10px'}}>
      <CardHeader
        sx={{
          color: 'surface.contrastText',
          padding: '16px 16px 12px 16px'
        }}
        avatar={
          <Avatar sx={{backgroundColor: 'transparent'}}>
            <HighlightIcon fontSize='large' sx={{color: 'surface.contrastText'}} />
          </Avatar>
        }
        title={
          <Typography sx={{color: 'surface.contrastText', fontSize: '16px', fontWeight: '500'}}>
            {t('common.highlights')}
          </Typography>
        }
      />
      <CardContent sx={{padding: '0 16px', paddingBottom: '0 !important'}}>
        {props.children}
      </CardContent>
    </Card>
  )
}

// Both home-page columns: below the header to 8px above the footer
// (--app-height already leaves out the banner and a stacked footer)
export const DASHBOARD_COLUMN_STYLE = {height: 'calc(var(--app-height) - 102px)', display: 'flex', flexDirection: 'column'}
// Scrolls when its cards can't all fit at their minimum heights
export const DASHBOARD_SIDE_COLUMN_STYLE = {...DASHBOARD_COLUMN_STYLE, minWidth: '360px', overflowY: 'auto'}

const DashboardEvents = ({ events, highlight, sx, isLoading, empty }) => {
  const { t } = useTranslation()
  const isStacked = useStackedPage()
  const containerStyle = {flex: 1, minHeight: 0, overflow: 'auto', ...sx}
  const loadingStyle = isLoading ? {display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '8px', overflow: 'hidden'} : {}
  return (
    <div className='col-xs-12 padding-0' style={{...containerStyle, ...loadingStyle}}>
      {
        isLoading ?
          <>
            <Skeleton sx={{flex: '1 1 0', minHeight: '120px', height: 'auto', margin: 0, '-webkit-transform': 'none', 'transform': 'none'}} />
            <Skeleton sx={{flex: '1 1 0', minHeight: '120px', height: 'auto', margin: 0, '-webkit-transform': 'none', 'transform': 'none'}} />
            <Skeleton sx={{flex: '1 1 0', minHeight: '120px', height: 'auto', margin: 0, '-webkit-transform': 'none', 'transform': 'none'}} />
            <Skeleton sx={{flex: '1 1 0', minHeight: '120px', height: 'auto', margin: 0, '-webkit-transform': 'none', 'transform': 'none'}} />
            <Skeleton sx={{flex: '1 1 0', minHeight: '120px', height: 'auto', margin: 0, '-webkit-transform': 'none', 'transform': 'none'}} />
            </>
            :
        (
          isEmpty(events) ?
            <div className='col-xs-12 padding-0' style={{height: isStacked ? 'auto' : '40vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column'}}>
              {empty || <EmptyOverview label={t('dashboard.no_events')} />}
            </div> :
          (
            events.map(event => (
              highlight ?
                <HighlightCard key={event.id}>
                  <EventCard event={event} highlight={highlight} />
                </HighlightCard> :
              <EventCard key={event.id} event={event} highlight={highlight} />
            ))

          )
        )
      }
    </div>
  )
}

export default DashboardEvents
