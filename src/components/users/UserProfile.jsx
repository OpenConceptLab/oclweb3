import React from 'react';
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Typography from '@mui/material/Typography'
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Divider from '@mui/material/Divider';
import LocationIcon from '@mui/icons-material/LocationOnOutlined';
import CompanyIcon from '@mui/icons-material/Business';
import EmailIcon from '@mui/icons-material/EmailOutlined';
import LinkIcon from '@mui/icons-material/LinkOutlined';
import PersonOutlineOutlinedIcon from '@mui/icons-material/PersonOutlineOutlined';
import CopyIcon from '@mui/icons-material/ContentCopyOutlined';
import { formatWebsiteLink, formatDate, canEditUser, sortOrgs, copyToClipboard, getCurrentUser } from '../../common/utils'
import UserIcon from './UserIcon';
import OrgChip from '../orgs/OrgChip'
import Link from '../common/Link'
import { OperationsContext } from '../app/LayoutContext';
import APIService from '../../services/APIService';
import FollowActionButton from '../common/FollowActionButton'
import { loadUserProfileExtension } from '../../common/plugins/loader'

// eslint-disable-next-line no-undef, no-process-env
const ANALYTICS_URL = window.ANALYTICS_API || process.env.ANALYTICS_API

const UserProperty = ({icon, value, label}) => {
  return value ? (
    <ListItem disablePadding>
      <ListItemIcon sx={{minWidth: 0, marginRight: '8px'}}>
        {icon}
      </ListItemIcon>
      <ListItemText
        primary={label || value}
        sx={{
          '.MuiTypography-root': {
            fontSize: '12px',
            whiteSpace: 'nowrap',
            textOverflow: 'ellipsis',
            overflow: 'hidden'
          }}}
      />
    </ListItem>
  ) : null
}

// What an optional package adds to their profile, and how to reach them
const UserAbout = ({ user }) => {
  const { t } = useTranslation()
  const [ProfileExtension, setProfileExtension] = React.useState(null)
  const iconStyle = {fontSize: '20px', color: 'secondary.main'}
  React.useEffect(() => {
    loadUserProfileExtension().then(component => component && setProfileExtension(() => component))
  }, [])
  return (
    <React.Fragment>
      {
        ProfileExtension &&
          <ProfileExtension user={user} currentUser={getCurrentUser()} APIService={APIService} ANALYTICS_URL={ANALYTICS_URL} t={t} />
      }
      <List sx={{color: 'secondary.main', marginTop: '8px'}}>
        <UserProperty icon={<LocationIcon sx={iconStyle} />} value={user?.location} />
        <UserProperty icon={<CompanyIcon sx={iconStyle} />} value={user?.company} />
        <UserProperty icon={<EmailIcon sx={iconStyle} />} value={user?.email} />
        <UserProperty icon={<LinkIcon sx={iconStyle} />} value={user?.website} label={formatWebsiteLink(user?.website, {color: 'inherit'})} />
      </List>
    </React.Fragment>
  )
}

const UserMembership = ({ user }) => {
  const { t } = useTranslation()
  const userOrgs = sortOrgs(user?.subscribed_orgs || [])
  return (
    <React.Fragment>
      <Divider sx={{marginTop: '8px'}} />
      {
        userOrgs.length > 0 &&
          <React.Fragment>
            <Typography component='h2' sx={{marginTop: '16px', fontWeight: 'bold'}}>
              {t('org.orgs')}
              <div className='col-xs-12 padding-0' style={{marginTop: '8px', maxHeight: '300px', overflow: 'auto'}}>
                {
                  userOrgs.map(org => (
                    <OrgChip hideType key={org?.id} org={org} sx={{margin: '4px'}} tooltipProps={{spanStyle: {display: 'inline'}}} />
                  ))
                }
              </div>
            </Typography>
            <Divider sx={{marginTop: '16px', width: '100%', display: 'inline-block'}} />
          </React.Fragment>
      }
      <Typography component='h1' sx={{color: 'surface.light', marginTop: '16px', fontSize: '12px'}}>
        Joined {formatDate(user?.date_joined)}
      </Typography>
    </React.Fragment>
  )
}

const UserActions = ({ user, inline }) => {
  const { t } = useTranslation()
  const params = useParams()
  const [apiToken, setApiToken] = React.useState(undefined)
  const { setAlert } = React.useContext(OperationsContext);
  const canEdit = canEditUser(params?.user)
  const onCopyToken = () => {
    copyToClipboard(apiToken)
    setAlert({message: t('user.copy_token_success'), severity: 'success', duration: 2000})
  }
  React.useEffect(() => {
    if(canEdit && !apiToken)
      APIService.users().appendToUrl('api-token/').get().then(response => setApiToken(response?.data?.token))
  }, [params.user])
  const linkStyle = {fontSize: '12px', fontWeight: 'bold'}
  return canEdit ? (
    <div style={inline ? {display: 'flex', flexWrap: 'wrap', gap: '4px 16px', marginTop: '8px'} : {paddingLeft: '12px'}}>
      <Link
        label={t('user.edit_my_profile')}
        href={`${user.url}edit`}
        sx={{...linkStyle, marginTop: inline ? 0 : '16px'}}
        startIcon={<PersonOutlineOutlinedIcon fontSize='inherit' />}
      />
      {!inline && <br />}
      {
        apiToken &&
          <Link
            label={t('user.copy_api_token')}
            onClick={onCopyToken}
            sx={{...linkStyle, marginTop: inline ? 0 : '8px'}}
            startIcon={<CopyIcon fontSize='inherit' />}
          />
      }
    </div>
  ) : null
}

const canFollow = (user, params) => {
  const currentUser = getCurrentUser()
  return Boolean(currentUser?.username && currentUser.username != params.user && user?.name)
}

// On a narrow page: whose profile it is and what they can do sit above the tabs, and the rest goes below them
export const UserProfileHeader = ({ user }) => {
  const params = useParams()
  return (
    <React.Fragment>
      <div style={{display: 'flex', alignItems: 'center', gap: '12px'}}>
        <UserIcon noTooltip user={user} color='primary' sx={{fontSize: '40px', width: '40px', height: '40px'}} logoClassName='user-img-small' />
        <div style={{flex: 1, minWidth: 0}}>
          <Typography component='h2' sx={{color: 'surface.dark', fontWeight: 'bold', fontSize: '18px', lineHeight: 1.25, letterSpacing: 'normal', overflowWrap: 'anywhere'}}>
            {user?.name}
          </Typography>
          <Typography component='h3' sx={{color: 'surface.light', fontSize: '14px', overflowWrap: 'anywhere'}}>
            {user?.username}
          </Typography>
        </div>
        {canFollow(user, params) && <FollowActionButton iconButton entity={user} sx={{mr: 0}} />}
      </div>
      <UserActions inline user={user} />
    </React.Fragment>
  )
}

export const UserProfileDetails = ({ user }) => (
  <React.Fragment>
    <UserAbout user={user} />
    <UserMembership user={user} />
  </React.Fragment>
)

const UserProfile = ({ user }) => {
  const params = useParams()
  return (
    <React.Fragment>
      <UserIcon noTooltip user={user} color='primary' sx={{color: 'primary', fontSize: '100px'}} logoClassName='user-img-medium' />
      <Typography component='h2' sx={{marginTop: '16px', color: 'surface.dark', fontWeight: 'bold', fontSize: '24px', letterSpacing: 'normal'}}>
        {user?.name}
      </Typography>
      <Typography component='h3' sx={{color: 'surface.light', display: 'flex', alignItems: 'center'}}>
        {user?.username}
      </Typography>
      <UserAbout user={user} />
      {
        canFollow(user, params) &&
          <div style={{marginTop: '8px', marginBottom: '16px'}}>
            <FollowActionButton entity={user} />
          </div>
      }
      <UserMembership user={user} />
      <UserActions user={user} />
    </React.Fragment>
  )
}

export default UserProfile;
