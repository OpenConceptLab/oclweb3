import React from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Tooltip from '@mui/material/Tooltip'
import AccessIcon from './AccessIcon'

// The lock of a private repository in a list. A public one has none, and neither has one whose access the API didn't send.
const PrivateLock = ({ public_access, sx }) => {
  const { t } = useTranslation()
  return public_access?.toLowerCase() === 'none' ? (
    <Tooltip title={t('common.private')}>
      <Box component='span' role='img' sx={{display: 'inline-flex', marginLeft: '4px', ...sx}}>
        <AccessIcon public_access={public_access} sx={{width: 17, height: 17}} />
      </Box>
    </Tooltip>
  ) : null
}

export default PrivateLock
