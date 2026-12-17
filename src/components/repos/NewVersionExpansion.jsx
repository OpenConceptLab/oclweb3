import React from 'react'
import { Button, CircularProgress, Dialog, DialogActions, DialogContent, Stack, Typography } from '@mui/material'
import { WarningAmber as WarningIcon } from '@mui/icons-material'
import { useTranslation } from 'react-i18next'

import APIService from '../../services/APIService'
import { dropVersion } from '../../common/utils'
import NewExpansion from './NewExpansion'
import { EXPANSIONS_QUERY, HEAD_READ, getHeadExpansionsRead, isHeadDefaultMissing, withHeadDefaultRead } from './expansionReads'
import { getNewVersionScreen } from './newExpansionPresets'

export const HeadReadDialog = ({ open, read, onRetry, onClose }) => {
  const { t } = useTranslation()
  const failed = read?.state === HEAD_READ.failed
  return (
    <Dialog open={Boolean(open)} onClose={onClose} maxWidth='xs' fullWidth aria-label={t('repo.new_expansion_screen.title')}>
      <DialogContent data-testid='new-version-head-read'>
        <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
          {failed ? <WarningIcon sx={{ fontSize: '18px', color: 'warning.main' }} /> : <CircularProgress size={16} />}
          <Typography sx={{ fontSize: '14px' }}>
            {t(failed ? 'repo.new_expansion_screen.head_expansions_not_loaded' : 'common.loading')}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ textTransform: 'none' }}>{t('common.cancel')}</Button>
        {failed && <Button variant='contained' onClick={onRetry} sx={{ textTransform: 'none' }}>{t('common.try_again')}</Button>}
      </DialogActions>
    </Dialog>
  )
}

export const readWithHeadDefault = (headURL, headExpansionURL) => Promise.resolve()
  .then(() => APIService.new().overrideURL(headURL).appendToUrl('expansions/').get(null, null, EXPANSIONS_QUERY))
  .then(response => {
    const read = getHeadExpansionsRead(response)
    if(!isHeadDefaultMissing(read, headExpansionURL)) return read
    return APIService.new().overrideURL(headExpansionURL).get().then(answer => withHeadDefaultRead(read, answer, headExpansionURL))
  })
  .catch(() => getHeadExpansionsRead(null))

const NewVersionExpansion = ({ open, head, versionID, onClose, onCreate }) => {
  const { t } = useTranslation()
  const [read, setRead] = React.useState({ state: HEAD_READ.loading, expansions: null })
  const headURL = head?.url ? `${dropVersion(head.url)}HEAD/` : null
  const headExpansionURL = head?.expansion_url || null
  const readID = React.useRef(0)

  const readHeadExpansions = React.useCallback(() => {
    if(!headURL) return
    const id = ++readID.current
    setRead({ state: HEAD_READ.loading, expansions: null })
    readWithHeadDefault(headURL, headExpansionURL).then(next => id === readID.current && setRead(next))
  }, [headURL, headExpansionURL])

  React.useEffect(() => {
    readHeadExpansions()
    return () => { readID.current += 1 }
  }, [readHeadExpansions])

  const screen = getNewVersionScreen(read, headExpansionURL)

  return (
    <>
      <HeadReadDialog open={Boolean(open) && !screen} read={read} onRetry={readHeadExpansions} onClose={onClose} />
      <NewExpansion
        open={Boolean(open) && Boolean(screen)}
        onClose={onClose}
        version={null}
        versionLabel={versionID}
        line={t('repo.new_expansion_screen.line_new_version', { version: versionID, interpolation: { escapeValue: false } })}
        copyFrom={screen?.copyFrom || []}
        headDefault={screen?.headDefault || null}
        start={screen?.start}
        submitLabel={t('repo.create_version')}
        onCreate={payload => Promise.resolve(onCreate(payload)).then(Boolean)}
      />
    </>
  )
}

export default NewVersionExpansion
