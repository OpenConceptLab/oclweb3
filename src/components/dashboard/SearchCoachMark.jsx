import React from 'react';
import { useTranslation } from 'react-i18next';
import { Joyride, EVENTS } from 'react-joyride'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import { WHITE } from '../../common/colors'
import { closeSearchCoachMark, showsSearchCoachMark } from '../../common/firstSteps'
import { HTML_TOOLTIP_STYLE } from '../common/HTMLTooltip'
import CloseIconButton from '../common/CloseIconButton'
import FirstStepButton from '../common/FirstStepButton'

// The header's search box
const getSearchBox = () => document.getElementById('search-input')?.closest('.MuiTextField-root') || null

// react-joyride draws the arrow; the rest is the app's rich tooltip. It's a hint, so it's a labeled region, not
// react-joyride's alert dialog.
const CoachMarkTooltip = ({ step, closeProps }) => (
  <Box role='region' aria-labelledby='search-coach-mark-title' sx={{...HTML_TOOLTIP_STYLE, position: 'relative', width: '285px', maxWidth: 'calc(100vw - 32px)', boxSizing: 'border-box', paddingRight: '40px'}}>
    <CloseIconButton {...closeProps} size='small' sx={{position: 'absolute', top: '6px', right: '6px', fontSize: '18px'}} />
    <Typography id='search-coach-mark-title' component='h2' sx={{fontSize: '16px', fontWeight: 'bold', color: 'surface.dark'}}>{step.title}</Typography>
    <Typography sx={{fontSize: '14px', color: 'default.light', margin: '4px 0 12px'}}>{step.content}</Typography>
    <FirstStepButton size='small' step='search_for_repo' place='home_coach_mark' href='/search/?type=repos' onClick={step.data.onSearch}>
      {step.data.searchLabel}
    </FirstStepButton>
  </Box>
)

// A new account's first visit: the home page points at the search box, once
const SearchCoachMark = ({ account }) => {
  const { t } = useTranslation()
  const [closed, setClosed] = React.useState(false)
  const close = () => {
    setClosed(true)
    closeSearchCoachMark(localStorage, account)
  }
  if(closed || !showsSearchCoachMark(localStorage, account))
    return null

  return (
    <Joyride
      run
      steps={[{
        target: getSearchBox,
        title: t('dashboard.first_steps'),
        content: t('dashboard.first_steps_hint'),
        data: {onSearch: close, searchLabel: t('dashboard.search_for_repo')},
        placement: 'bottom',
      }]}
      tooltipComponent={CoachMarkTooltip}
      locale={{close: t('common.close')}}
      // A hint, not a dialog: the page stays in use and keeps its focus, and the header doesn't scroll. It sits below
      // the app's drawers (1202), the search box's among them: react-joyride draws it one above zIndex.
      options={{skipBeacon: true, hideOverlay: true, disableFocusTrap: true, isFixed: true, skipScroll: true, arrowColor: WHITE, arrowBase: 16, arrowSize: 8, zIndex: 1200}}
      onEvent={data => data.type === EVENTS.TOUR_END && close()}
    />
  )
}

export default SearchCoachMark
