import React from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Dialog from '@mui/material/Dialog'
import DialogTitle from '@mui/material/DialogTitle'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import { CloudUpload as UploadIcon, DeleteOutlined as DeleteIcon } from '@mui/icons-material'

import Button from '../common/Button'
import ImageUploader from '../common/ImageUploader'

export const BANNER_WIDTH = 2400
export const BANNER_HEIGHT = 400

const OrgBannerField = ({ bannerURL, onUpload, onRemove }) => {
  const { t } = useTranslation()
  const [open, setOpen] = React.useState(false)

  const onBannerUpload = (base64, name) => {
    setOpen(false)
    onUpload(base64, name)
  }

  return (
    <>
      <Box
        sx={{
          width: '100%',
          height: '200px',
          borderRadius: '6px',
          border: '1px solid',
          borderColor: 'surface.nv80',
          backgroundColor: 'surface.n90',
          backgroundImage: bannerURL ? `url(${bannerURL})` : 'none',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat'
        }}
      />
      <Typography component='p' sx={{fontSize: '12px', color: 'secondary.main', margin: '8px 0 12px 0'}}>
        {t('org.banner_hint')}
      </Typography>
      <Box sx={{display: 'flex', gap: '8px'}}>
        <Button
          onClick={() => setOpen(true)}
          label={t('common.upload')}
          icon={<UploadIcon fontSize='small' />}
          variant='outlined'
        />
        {
          bannerURL &&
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
        <DialogContent>
          <ImageUploader onUpload={onBannerUpload} aspect={BANNER_WIDTH / BANNER_HEIGHT} maxOutputWidth={BANNER_WIDTH} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} label={t('common.cancel')} />
        </DialogActions>
      </Dialog>
    </>
  )
}

export default OrgBannerField
