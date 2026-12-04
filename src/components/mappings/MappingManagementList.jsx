import React from 'react';
import { useTranslation } from 'react-i18next'
import { Menu, ListItemText, ListItemIcon, Divider} from '@mui/material'
import EditIcon from '@mui/icons-material/Edit';
import RetireIcon from '@mui/icons-material/Delete';
import UnretireIcon from '@mui/icons-material/RestoreFromTrash';
import { LockableMenuItem, LOCKABLE_LIST, useNoticeLocks } from '../common/NoticeLocks';
import { SwitchResourceToHeadItem } from '../repos/SwitchToHeadItem';

const MappingManagementList = ({ anchorEl, open, onClose, id, onClick, mapping, headOf }) => {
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
      {headOf ? <SwitchResourceToHeadItem repoURL={headOf} tab='mappings' id={mapping.id} onClick={onClose} /> : [
        <LockableMenuItem key='editMapping' lock={lockFor('editMapping')} id='editMapping' onClick={() => onClick('editMapping')} sx={{padding: '8px 12px'}}>
          <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px'}}>
            <EditIcon />
          </ListItemIcon>
          <ListItemText primary={t('mapping.edit_mapping')} />
        </LockableMenuItem>,
        <Divider key='editMappingDivider' />,
        <LockableMenuItem key='retireMapping' lock={lockFor('retireMapping')} id='retireMapping' onClick={() => onClick('retireMapping')} sx={{padding: '8px 12px', color: 'error.main'}}>
          <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px', color: 'error.main'}}>
            {mapping?.retired ? <UnretireIcon /> : <RetireIcon />}
          </ListItemIcon>
          <ListItemText primary={mapping?.retired ? t('common.unretire') : t('common.retire')} />
        </LockableMenuItem>
      ]}
    </Menu>
  )
}

export default MappingManagementList;
