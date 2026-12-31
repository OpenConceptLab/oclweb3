import React from 'react';
import { useTranslation } from 'react-i18next'
import { Menu, ListItemText, ListItemIcon, Divider, Tooltip} from '@mui/material'
import CopyIcon from '@mui/icons-material/ContentCopy';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import ActionMenuItem from '../common/ActionMenuItem';
import { LockMark, LOCKABLE_LIST } from '../common/NoticeLocks';

const ReferenceManagementList = ({ anchorEl, open, onClose, id, onClick, canDelete=true, deleteLocked=false, deleteDisabledReason='' }) => {
  const { t } = useTranslation()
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
      <ActionMenuItem id='copyExpression' onClick={() => onClick('copyExpression')} sx={{padding: '8px 12px'}}>
        <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px'}}>
          <CopyIcon />
        </ListItemIcon>
        <ListItemText primary={t('reference.copy_expression')} />
      </ActionMenuItem>
      <ActionMenuItem id='copyExpression' onClick={() => onClick('copyURL')} sx={{padding: '8px 12px'}}>
        <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px'}}>
          <CopyIcon />
        </ListItemIcon>
        <ListItemText primary={t('reference.copy_url')} />
      </ActionMenuItem>
      <Divider />
      <Tooltip title={deleteDisabledReason}>
        <span style={{display: 'block'}}>
          <ActionMenuItem disabled={!canDelete} aria-description={deleteDisabledReason || undefined} id='delete' onClick={() => onClick('delete')} sx={{padding: '8px 12px', color: 'error.main'}}>
            <ListItemIcon sx={{minWidth: 'auto', marginRight: '12px', color: 'error.main'}}>
              <DeleteForeverIcon />
            </ListItemIcon>
            <ListItemText primary={t('common.delete_label')} />
            {deleteLocked && <LockMark />}
          </ActionMenuItem>
        </span>
      </Tooltip>
    </Menu>
  )
}

export default ReferenceManagementList;
