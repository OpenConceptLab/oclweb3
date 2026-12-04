import React from 'react';
import { useTranslation } from 'react-i18next'
import { Menu, ListItemText, ListItemIcon, Divider} from '@mui/material'
import EditIcon from '@mui/icons-material/Edit';
import RetireIcon from '@mui/icons-material/Delete';
import UnretireIcon from '@mui/icons-material/RestoreFromTrash';
import CloneIcon from '@mui/icons-material/ControlPointDuplicate';
import ActionMenuItem from '../common/ActionMenuItem';
import { LockableMenuItem, LOCKABLE_LIST, useNoticeLocks } from '../common/NoticeLocks';
import { SwitchResourceToHeadItem } from '../repos/SwitchToHeadItem';

const ConceptManagementList = ({ anchorEl, open, onClose, id, onClick, concept, hasAccess, canClone, headOf }) => {
  const { t } = useTranslation()
  const lockFor = useNoticeLocks()
  return (
    <Menu
      anchorEl={anchorEl}
      open={open}
      onClose={onClose}
      slotProps={{
        list: {
          'aria-labelledby': id,
          ...LOCKABLE_LIST,
        },
      }}
      sx={{'.MuiMenu-list': {padding: 0, minWidth: '200px'}}}
    >
      {headOf && [
        <SwitchResourceToHeadItem key='switchToHead' repoURL={headOf} tab='concepts' id={concept.id} onClick={onClose} />,
        <Divider key='switchToHeadDivider' />
      ]}
      {hasAccess && [
        <LockableMenuItem key='editConcept' lock={lockFor('editConcept')} id='editConcept' onClick={() => onClick('editConcept')} sx={{padding: '8px 12px'}}>
          <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px'}}>
            <EditIcon />
          </ListItemIcon>
          <ListItemText primary={t('concept.edit_concept')} />
        </LockableMenuItem>,
        <Divider key='editConceptDivider' />
      ]}
      {canClone && [
        <ActionMenuItem key='cloneToSource' id='cloneToSource' onClick={() => onClick('cloneToSource')} sx={{padding: '8px 12px'}}>
          <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px'}}>
            <CloneIcon />
          </ListItemIcon>
          <ListItemText primary={t('cloneToSource.clone_to_source')} />
        </ActionMenuItem>,
        hasAccess ? <Divider key='cloneToSourceDivider' /> : null
      ]}
      {hasAccess && (
        <LockableMenuItem lock={lockFor('retireConcept')} id='retireConcept' onClick={() => onClick('retireConcept')} sx={{padding: '8px 12px', color: 'error.main'}}>
          <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px', color: 'error.main'}}>
            {concept?.retired ? <UnretireIcon /> : <RetireIcon />}
          </ListItemIcon>
          <ListItemText primary={concept?.retired ? t('common.unretire') : t('common.retire')} />
        </LockableMenuItem>
      )}
    </Menu>
  )
}

export default ConceptManagementList;
