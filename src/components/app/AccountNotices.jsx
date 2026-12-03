import React from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'

import LimitNotice from '../common/LimitNotice'
import { getNoticeKey } from '../common/limitNoticePayload'
import { useAccountNotices } from '../common/useNotices'
import usePublishedHeight from '../common/usePublishedHeight'

// The signed-in person's account notices (OpenConceptLab/ocl_online#702), fixed under the announcement banner and above
// the app bar on every page while they last, or until the person closes one that can be closed. One shows, and any others
// wait behind one line. Header moves the app bar down by --account-notice-height, and index.scss takes it off
// --app-height. Opened, they take at most 40% of the viewport and scroll within it, so the app bar and the page stay usable.
const AccountNotices = () => {
  const { t } = useTranslation()
  const { notices, close } = useAccountNotices()
  const [showAll, setShowAll] = React.useState(false)
  const others = notices.length - 1
  const ref = usePublishedHeight('--account-notice-height', notices.length > 0)

  // any that come later wait behind the line again
  React.useEffect(() => {
    if(others < 1)
      setShowAll(false)
  }, [others])

  if(!notices.length)
    return null

  const strips = (showAll ? notices : notices.slice(0, 1)).map(notice => (
    <LimitNotice key={getNoticeKey(notice)} size='strip' notice={notice} onDismiss={() => close(notice)} sx={{pl: {xs: 2, sm: 3}}} />
  ))
  // after the first, so it stays put and what it opens comes next; in the same list, so a strip that moves up stays as it is
  if(others > 0)
    strips.splice(1, 0, (
      <Box key='others' sx={{backgroundColor: 'primary.95', borderBottom: '1px solid', borderColor: 'primary.80', pl: {xs: 2, sm: 3}}}>
        <Button
          variant='text'
          size='small'
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
          endIcon={showAll ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          sx={{textTransform: 'none', ml: '25px', px: 1, py: 0, fontSize: '12.5px', '.MuiButton-endIcon': {ml: 0.25}}}
        >
          {t('notice.more', {count: others})}
        </Button>
      </Box>
    ))

  // mui-fixed lets MUI's scroll lock pad it like the app bar when a modal opens
  return (
    <Box
      ref={ref}
      className='mui-fixed'
      sx={{position: 'fixed', top: 'var(--announcement-height, 0px)', left: 0, right: 0, zIndex: theme => theme.zIndex.drawer + 1, maxHeight: '40vh', overflowY: 'auto'}}
    >
      {strips}
    </Box>
  )
}

export default AccountNotices
