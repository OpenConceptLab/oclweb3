import React from 'react';
import { useTranslation } from 'react-i18next'
import { ListItemButton, ListItemIcon, ListItemText } from '@mui/material'
import VersionIcon from '@mui/icons-material/AccountTreeOutlined';
import APIService from '../../services/APIService'
import { findOnHead } from './switchToHead'

// In an Actions menu on a version that isn't HEAD: the way to the same thing on HEAD, where it can be edited
const SwitchToHeadItem = ({ href, onClick }) => {
  const { t } = useTranslation()
  return (
    <ListItemButton id='switchToHead' href={href} disabled={!href} onClick={onClick} sx={{padding: '8px 12px', '&:hover': {color: 'inherit'}, '&:focus': {outline: 'none', textDecoration: 'none', color: 'inherit'}}}>
      <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px'}}>
        <VersionIcon />
      </ListItemIcon>
      <ListItemText primary={t('repo.switch_to_head_to_edit')} />
    </ListItemButton>
  )
}

// A concept's or mapping's menu asks HEAD when it opens, and the line can be used once HEAD has answered
export const SwitchResourceToHeadItem = ({ repoURL, tab, id, onClick }) => {
  const [href, setHref] = React.useState()
  React.useEffect(() => {
    let shown = true
    findOnHead(repoURL, tab, id, url => APIService.new().overrideURL(url).get(null, null, null, true)).then(path => shown && setHref(path))
    return () => { shown = false }
  }, [repoURL, tab, id])
  return <SwitchToHeadItem href={href} onClick={onClick} />
}

export default SwitchToHeadItem;
