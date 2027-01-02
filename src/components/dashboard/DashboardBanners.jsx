import React from 'react';
import { useTranslation } from 'react-i18next'
import { WHITE, PRIMARY_COLORS } from '../../common/colors'
import { Chip, Typography } from '@mui/material'
import GAService from '../../services/GAService'
import CategoryIcon from '@mui/icons-material/Category';
import WorkIcon from '@mui/icons-material/Workspaces';
import SquareIcon from '@mui/icons-material/Dashboard';
import ConceptIcon from '../concepts/ConceptIcon'

const BUTTON_SX = {minHeight: '40px', fontSize: '14px', fontWeight: '500', borderRadius: '100px', flex: 1}
// The app's two-tone focus ring (buttonFocus.js), set off from the panel, in place of the chip's darker focus fill. Each
// keeps its own colors, which a link's focus style would otherwise change.
const FOCUS_RING = {boxShadow: `0 0 0 2px ${WHITE}, 0 0 0 4px ${PRIMARY_COLORS['30']}`}

const ICON_SX = {color: WHITE, width: '50px', height: '50px', flex: '0 1 50px', minWidth: 0}
const ICON_ROWS = [
  [ConceptIcon, WorkIcon, SquareIcon, CategoryIcon, ConceptIcon, WorkIcon],
  [WorkIcon, ConceptIcon, CategoryIcon, SquareIcon, WorkIcon, ConceptIcon],
]

const Item = () => {
  const { t } = useTranslation()
  return (
    <div style={{width: '100%', margin: '0 auto'}}>
      <Typography component='h3' sx={{fontSize: '24px', lineHeight: 1.25, fontWeight: 'bold'}}>{t('dashboard.sign_up_title')}</Typography>
      <Typography sx={{fontSize: '16px', margin: '4px 0 12px 0'}}>{t('dashboard.sign_up_hint')}</Typography>
      {
        ICON_ROWS.map((row, i) => (
          <div key={i} className='col-xs-12 padding-0' style={{display: 'flex'}}>
            {row.map((Icon, j) => <Icon key={j} {...(Icon === ConceptIcon ? {selected: true} : {})} sx={ICON_SX} />)}
          </div>
        ))
      }
      <div className='col-xs-12 padding-0' style={{display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px'}}>
        <Chip component='a' clickable className='no-anchor-styles' href='/signin' onClick={() => GAService.recordFirstStep('sign_in', 'home_signed_out')} variant='outlined' sx={{...BUTTON_SX, borderColor: WHITE, '&.MuiChip-root, &.MuiChip-root:hover': {color: WHITE}, '&.MuiChip-root:hover': {backgroundColor: 'primary.40'}, '&.MuiChip-root.Mui-focusVisible': {...FOCUS_RING, backgroundColor: 'primary.40', color: WHITE}}} label={t('auth.sign_in')} />
        <Chip component='a' clickable className='no-anchor-styles' href='/signup' onClick={() => GAService.recordFirstStep('sign_up', 'home_signed_out')} sx={{...BUTTON_SX, backgroundColor: 'primary.80', '&.MuiChip-root, &.MuiChip-root:hover': {color: 'primary.20'}, '&:hover': {backgroundColor: 'primary.90'}, '&.MuiChip-root.Mui-focusVisible': {...FOCUS_RING, backgroundColor: 'primary.80', color: 'primary.20'}}} label={t('auth.register')} />
      </div>
    </div>
  )
}

const DashboardBanners = () => {
  return (
    <div className='col-xs-12 flex-vertical-center' style={{minHeight: '340px', borderRadius: '10px', background: PRIMARY_COLORS.main, color: WHITE, padding: '16px'}}>
      <Item />
    </div>
  )
}

export default DashboardBanners
