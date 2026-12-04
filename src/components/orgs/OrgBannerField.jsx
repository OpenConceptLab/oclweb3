import React from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import { CloudUpload as UploadIcon, DeleteOutlined as DeleteIcon } from '@mui/icons-material'

import Button from '../common/Button'
import Dialog from '../common/Dialog'
import DialogTitle from '../common/DialogTitle'
import ImageUploader from '../common/ImageUploader'
import LimitNotice from '../common/LimitNotice'
import OrgBanner from './OrgBanner'

const BANNER_WIDTH = 2400
const BANNER_HEIGHT = 400

// The banner on the organization's edit form. With the notice that locks it (useResourceNoticeLookup), the banner can
// still be removed, but not replaced.
const OrgBannerField = ({ image, lockedBy, onUpload, onRemove }) => {
  const { t } = useTranslation()
  const [open, setOpen] = React.useState(false)

  const onBannerUpload = base64 => {
    setOpen(false)
    onUpload(base64)
  }

  return (
    <>
      {image && <OrgBanner image={image} />}
      {
        lockedBy ?
          <LimitNotice size='inline' notice={lockedBy} sx={{margin: image ? '12px 0' : 0}} /> :
          <Typography component='p' sx={{fontSize: '12px', color: 'secondary.main', margin: image ? '8px 0 12px 0' : '0 0 12px 0'}}>
            {t('org.banner_hint')}
          </Typography>
      }
      <Box sx={{display: 'flex', gap: '8px'}}>
        {
          !lockedBy &&
            <Button
              onClick={() => setOpen(true)}
              label={t('common.upload')}
              icon={<UploadIcon fontSize='small' />}
              variant='outlined'
            />
        }
        {
          image &&
            <Button
              onClick={onRemove}
              label={t('common.remove')}
              icon={<DeleteIcon fontSize='small' />}
              variant='outlined'
              color='error'
            />
        }
      </Box>
      <Dialog onClose={() => setOpen(false)} open={open} fullWidth maxWidth='md'>
        <DialogTitle>{t('common.banner')}</DialogTitle>
        <DialogContent sx={{padding: '16px 0 !important'}}>
          <ImageUploader onUpload={onBannerUpload} aspect={BANNER_WIDTH / BANNER_HEIGHT} maxOutputWidth={BANNER_WIDTH} />
        </DialogContent>
        <DialogActions sx={{p: 0}}>
          <Button onClick={() => setOpen(false)} label={t('common.cancel')} />
        </DialogActions>
      </Dialog>
    </>
  )
}

export default OrgBannerField
