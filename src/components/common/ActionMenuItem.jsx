import React from 'react'
import MenuItem from '@mui/material/MenuItem'

// What a MenuItem has and a ListItemButton doesn't
const LIKE_A_LIST_BUTTON = {
  minHeight: 'auto',
  whiteSpace: 'normal',
  '& .MuiListItemIcon-root': {minWidth: 'auto'},
  '& .MuiListItemText-root': {marginTop: '4px', marginBottom: '4px'},
  '& .MuiListItemText-multiline': {marginTop: '6px', marginBottom: '6px'}, // eslint-disable-line spellcheck/spell-checker
  '& + .MuiDivider-root': {marginTop: 0, marginBottom: 0},
}

// An item of a Menu that looks like a ListItemButton. In a Menu, the arrow keys go through MenuItems only.
const ActionMenuItem = ({ sx, ...rest }) =>
  <MenuItem component={rest.href ? 'a' : 'li'} sx={{...LIKE_A_LIST_BUTTON, ...sx}} {...rest} />

export default ActionMenuItem
