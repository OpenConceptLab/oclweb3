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
import { OperationsContext } from './LayoutContext'

// The signed-in person's account notices (OpenConceptLab/ocl_online#702), under the app bar on every page while they
// last. The announcement banner, the deployment's news for everyone, is above it. One that can be closed comes back the
// next day, and says so. One shows, and any others wait behind one line. index.scss takes --account-notice-height off
// --app-height. Opened, they take at most 40% of the viewport and scroll within it, so the page stays usable.
const AccountNotices = () => {
  const { t } = useTranslation()
  const { setAlert } = React.useContext(OperationsContext)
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

  const onDismiss = notice => {
    close(notice)
    setAlert({message: t('notice.hidden_until_tomorrow'), severity: 'info', duration: 4000})
  }

  // keyed by what it says, so a closed strip's button doesn't carry over to the next one
  const strip = notice => (
    <LimitNotice key={getNoticeKey(notice)} size='strip' notice={notice} onDismiss={() => onDismiss(notice)} sx={{pl: {xs: 2, sm: 3}}} />
  )

  // the line stays after the first, so what it opens comes next
  return (
    <Box ref={ref} sx={{maxHeight: '40vh', overflowY: 'auto'}}>
      {strip(notices[0])}
      {
        others > 0 &&
          <Box sx={{backgroundColor: 'primary.95', borderBottom: '1px solid', borderColor: 'primary.80', pl: {xs: 2, sm: 3}}}>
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
      }
      {showAll && notices.slice(1).map(strip)}
    </Box>
  )
}

export default AccountNotices
