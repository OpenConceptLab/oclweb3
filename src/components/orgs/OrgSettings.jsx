import React from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import { getCurrentUser } from '../../common/utils'
import APIService from '../../services/APIService';
import useOrgSettings from '../../hooks/useOrgSettings'
import Breadcrumbs from '../common/Breadcrumbs'
import Error40X from '../errors/Error40X';

// An organization's settings: a section at a time, as in UserSettings. Its sections say who they're for.
const OrgSettings = () => {
  const { t } = useTranslation()
  const params = useParams()
  const [org, setOrg] = React.useState({})
  const [status, setStatus] = React.useState(false)
  const sections = useOrgSettings(org)
  const section = params.section ? sections?.find(({ key }) => key === params.section) : sections?.[0]

  // another organization starts over, and an earlier one's answer that comes in late is dropped
  React.useEffect(() => {
    let current = true
    setOrg({})
    setStatus(false)
    APIService.orgs(params.org).get(null, null, null, true).then(response => {
      if(!current)
        return
      setStatus(response?.status || response?.response?.status)
      setOrg(response?.data || {})
    })
    return () => { current = false }
  }, [params.org])

  if(status && status !== 200)
    return <Error40X status={status} />
  if(!sections)
    return null
  if(!section)
    return <Error40X status={404} />

  return (
    // the page scrolls in here, as UserSettings does: on a phone all of it, and beside the list the section alone
    <Box sx={{display: 'flex', flexDirection: {xs: 'column', md: 'row'}, height: 'calc(var(--app-height) - 100px)', overflowY: {xs: 'auto', md: 'hidden'}}}>
      <Box sx={{width: {md: '20%'}, flexShrink: 0, overflowY: {md: 'auto'}, padding: {xs: '8px', md: '24px 24px 24px 8px'}}}>
        <Breadcrumbs owner={org.id} ownerType='Organization' ownerURL={org.url} />
        <Typography component="div" sx={{padding: '16px 0', fontSize: '18px', fontWeight: 500, lineHeight: 1.5, letterSpacing: '0.15px', color: 'secondary.main'}}>
          {t('common.settings')}
        </Typography>
        <List>
          {
            sections.map(({ key, label, icon }) => (
              <ListItemButton key={key} component={Link} to={`${org.url}settings/${key}`} className='no-anchor-styles' sx={{p: 2, borderRadius: '100px'}} selected={key === section.key}>
                <ListItemIcon sx={{minWidth: 'auto', paddingRight: '14px'}}>
                  {icon}
                </ListItemIcon>
                <ListItemText sx={{'.MuiListItemText-primary': {fontWeight: 'bold'}}} primary={label} />
              </ListItemButton>
            ))
          }
        </List>
      </Box>
      <Paper component='div' sx={{flexGrow: 1, flexShrink: {xs: 0, md: 1}, minWidth: 0, alignSelf: {md: 'flex-start'}, maxHeight: {md: '100%'}, overflowY: {md: 'auto'}, padding: {xs: '16px', md: '24px'}, backgroundColor: 'info.contrastText', borderRadius: '10px', boxShadow: 'none', border: 'solid 0.3px', borderColor: 'surface.nv80'}}>
        <section.Component key={org.id} org={org} currentUser={getCurrentUser()} APIService={APIService} />
      </Paper>
    </Box>
  )
}

export default OrgSettings;
