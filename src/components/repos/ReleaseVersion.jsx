import React from 'react';
import { useTranslation, Trans } from 'react-i18next'
import DialogContent from '@mui/material/DialogContent'
import DialogActions from '@mui/material/DialogActions'
import Button from '../common/Button';
import Dialog from '../common/Dialog'
import DialogTitle from '../common/DialogTitle'
import { LockTooltip } from '../common/NoticeLocks'

// releaseWait: why releasing waits on the version (getReleaseWait), or null
const ReleaseVersion = ({ onSubmit, onClose, open, repo, releaseWait }) => {
  const { t } = useTranslation()
  const repoType = repo.type
  const repoId = `${repo.short_code} [${repo.version}]`
  const isReleased = repo.released

  return (
    <Dialog open={Boolean(open)} onClose={onClose}>
      <DialogTitle>
        <Trans
          i18nKey={'repo.version.update_dialog.title'}
          values={{resourceType: repoType, resourceId: repoId}}
        />
      </DialogTitle>
      <DialogContent sx={{padding: '16px 0 0 0 !important'}}>
        <p style={{fontSize: '1rem'}}>
          <Trans
            i18nKey='repo.version.update_dialog.message'
            values={{
              resourceType: repoType.toLowerCase(),
              repoId: repoId,
              action: isReleased ? t('common.unrelease') : t('common.release')
            }}
          />
        </p>
      </DialogContent>
      <DialogActions sx={{padding: '24px 0 0 0'}}>
        <Button color='default' label={t('common.cancel')} onClick={onClose} />
        <LockTooltip title={releaseWait} placement='top-start' display='inline-block'>
          <Button
            color='primary'
            label={t('common.submit')}
            onClick={onSubmit}
            disabled={Boolean(releaseWait)}
          />
        </LockTooltip>
      </DialogActions>
    </Dialog>
  )
}

export default ReleaseVersion;
