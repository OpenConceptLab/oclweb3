import React from 'react';
import { useTranslation } from 'react-i18next';
import Button from './Button'
import Dialog from './Dialog'
import DialogTitle from './DialogTitle'
import { Tooltip } from '@mui/material'
import { CloudUpload as UploadIcon } from '@mui/icons-material';
import { last } from 'lodash';
import { currentUserHasAccess } from '../../common/utils';
import ImageUploader from './ImageUploader';
import './HeaderLogo.scss';

// title says what the button changes, in its tooltip and on the window it opens
const HeaderLogo = ({ logoURL, onUpload, defaultIcon, isCircle, shrink, className, style, title, canEdit=currentUserHasAccess(), disabled }) => {
  const { t } = useTranslation()
  const [base64, setBase64] = React.useState(null);
  const [open, setOpen] = React.useState(false);
  const onLogoUpload = (base64, name) => {
    setOpen(false);
    setBase64(base64)
    onUpload(base64, name)
  }
  const getExistingLogoName = () => {
    if(!logoURL)
      return

    return last(logoURL.split('/'))
  }

  let containerClasses = 'logo-container flex-vertical-center'
  if(className)
    containerClasses += ` ${className}`
  else if(shrink)
    containerClasses += ' small'

  const logo = base64 || logoURL

  return (
    <React.Fragment>
      <div className={containerClasses} style={style}>
        {
          logo ?
          <img className='header-logo' src={logo} /> :
          defaultIcon
        }
      </div>
      {
        canEdit &&
          <Tooltip arrow describeChild title={title}>
            <Button
              onClick={() => setOpen(true)}
              disabled={disabled}
              label={t('common.upload')}
              icon={<UploadIcon fontSize='small' />}
              variant='outlined'
              sx={{marginLeft: '16px'}}
            />
          </Tooltip>
      }
      <Dialog onClose={() => setOpen(false)} open={open} fullWidth>
        <DialogTitle>{title}</DialogTitle>
        <ImageUploader onUpload={onLogoUpload} onCancel={() => setOpen(false)} defaultImg={logoURL} defaultName={getExistingLogoName()} isCircle={isCircle} />
      </Dialog>
    </React.Fragment>
  );
}

export default HeaderLogo;
