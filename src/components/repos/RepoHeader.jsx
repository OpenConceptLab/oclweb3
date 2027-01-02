import React from 'react';
import { useTranslation } from 'react-i18next';
import Paper from '@mui/material/Paper'
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import DownIcon from '@mui/icons-material/ArrowDropDown';
import { has } from 'lodash'
import RepoVersionChip from './RepoVersionChip';
import ProcessingFlag from './ProcessingFlag';
import RepoChip from './RepoChip'
import OwnerChip from '../common/OwnerChip';
import { copyURL, currentUserHasAccess, toFullAPIURL } from '../../common/utils';
import { getRepoPinOwner, getRepoPinTarget } from '../../common/pins';
import usePins, { canActOnPins } from '../../hooks/usePins';
import RepoManagementList from './RepoManagementList';
import { createSimilarRepoHref } from './utils';
import FollowActionButton from '../common/FollowActionButton'
import { OperationsContext } from '../app/LayoutContext';

// `version` is for a version the address names that isn't the one in `repo`
const RepoHeader = ({repo, version = repo, owner, versions, versionsLoading, previewVersions, hasMoreVersions, onLoadMoreVersions, onVersionChange, repoHref, onCreateConceptClick, onCreateMappingClick, onVersionEditClick, onCreateVersionClick, onDeleteRepoClick, isVersion, onReleaseVersionClick, releaseWait, onActionsOpen, hideActions, squareTop}) => {
  const { t } = useTranslation()
  const { setAlert } = React.useContext(OperationsContext)
  const [menu, setMenu] = React.useState(false)
  const [menuAnchorEl, setMenuAnchorEl] = React.useState(false)
  const onMenuOpen = event => {
    setMenuAnchorEl(event.currentTarget)
    setMenu(true)
    onActionsOpen?.()
  }
  const onMenuClose = () => {
    setMenuAnchorEl(false)
    setMenu(false)
  }

  // Pins highlight the repo on its owner's overview, for those who can pin for that owner.
  const pinOwner = hideActions ? false : getRepoPinOwner(repo)
  const { pins, canPin, findPin, togglePin } = usePins(canActOnPins(pinOwner) ? pinOwner : false)
  const pinTarget = getRepoPinTarget(repo)
  const pinned = Boolean(findPin(pinTarget))
  const onPinToggle = () => togglePin(pinTarget).then(saved => {
    if(saved)
      setAlert({severity: 'success', message: t(pinned ? 'bookmarks.unpinned_from_owner_overview' : 'bookmarks.pinned_to_owner_overview', {owner: pinOwner.id, interpolation: {escapeValue: false}})})
  })

  const onManageOptionClick = option => {
    onMenuClose()
    if(option === 'addConcept')
      onCreateConceptClick()
    if(option === 'addMapping')
      onCreateMappingClick()
    else if (option === 'createVersion')
      onCreateVersionClick()
    else if (option === 'delete')
      onDeleteRepoClick()
    else if (option === 'editVersion')
      onVersionEditClick()
    else if (option === 'release')
      onReleaseVersionClick()
    else if (option === 'copyURL')
      copyURL(toFullAPIURL(repo.url))
    else if (option === 'pin')
      onPinToggle()
  }

  const hasAccess = currentUserHasAccess()
  const isRepo = has(repo, 'source_type') || has(repo, 'collection_type')
  const createSimilarHref = isVersion ? false : createSimilarRepoHref(repo)

  return (
    <Paper component="div" className='col-xs-12' sx={{backgroundColor: 'surface.main', boxShadow: 'none', padding: '16px', borderRadius: squareTop ? 0 : '10px 10px 0 0'}}>
      <div className='col-xs-12 padding-0' style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', overflow: 'auto'}}>
        <span style={{display: 'flex', alignItems: 'center'}}>
          <OwnerChip owner={owner} sx={{background: 'transparent', borderColor: 'surface.light'}} hideType />
          <RepoChip repo={{...repo, type: repo?.type?.replace(' Version', '')}} sx={{marginLeft: '12px', background: 'transparent', borderColor: 'surface.light'}} onChange={onVersionChange} {...(repoHref ? {href: repoHref} : {})} />
          {
            onVersionChange &&
              <RepoVersionChip checkbox version={version} versions={versions} versionsLoading={versionsLoading} previewVersions={previewVersions} hasMoreVersions={hasMoreVersions} onLoadMoreVersions={onLoadMoreVersions} sx={{marginLeft: '8px', borderRadius: '4px'}} onChange={onVersionChange} />
          }
          <ProcessingFlag entity={version} sx={{marginLeft: '8px'}} />
        </span>
        {
          !hideActions &&
            <span style={{display: 'flex', alignItems: 'center', marginLeft: '16px'}}>
              <FollowActionButton iconButton entity={repo} />
              {
                Boolean(isRepo && (hasAccess || !isVersion)) &&
                  <React.Fragment>
                    <Button endIcon={<DownIcon fontSize='inherit' />} variant='text' sx={{textTransform: 'none', color: 'surface.contrastText'}} onClick={onMenuOpen} id='repo-actions'>
                      {t('common.actions')}
                    </Button>
                    <RepoManagementList isVersion={isVersion} hasAccess={hasAccess} createSimilarHref={createSimilarHref} anchorEl={menuAnchorEl} open={menu} onClose={onMenuClose} id='repo-actions' onClick={onManageOptionClick} repo={repo} pin={(canPin && pins !== false) ? {owner: pinOwner.id, pinned} : false} releaseWait={releaseWait} />
                  </React.Fragment>
              }
            </span>
        }
      </div>
      <div className='col-xs-12 padding-0' style={{margin: '8px 0 -8px 0'}}>
        <Typography component='span' sx={{fontSize: '28px', color: 'surface.dark', fontWeight: 600}}>{repo.name}</Typography>
        {
          repo?.canonical_url &&
            <Typography component='span' sx={{marginLeft: '8px', fontSize: '14px', color: 'secondary.main'}}>{repo.canonical_url}</Typography>
        }
      </div>
    </Paper>
  )
}

export default RepoHeader;
