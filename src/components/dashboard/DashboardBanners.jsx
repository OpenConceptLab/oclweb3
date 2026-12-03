import React from 'react';
import { useTranslation } from 'react-i18next'
import { WHITE, PRIMARY_COLORS } from '../../common/colors'
import { Chip, Typography } from '@mui/material'
import CategoryIcon from '@mui/icons-material/Category';
import WorkIcon from '@mui/icons-material/Workspaces';
import SquareIcon from '@mui/icons-material/Dashboard';
import ConceptIcon from '../concepts/ConceptIcon'

const BUTTON_SX = {minHeight: '40px', fontSize: '14px', fontWeight: '500', borderRadius: '100px', flex: 1}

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
      <div className='col-xs-12 padding-0' style={{display: 'flex', gap: '8px', marginTop: '16px'}}>
        <Chip component='a' clickable className='no-anchor-styles' href='/signup' sx={{...BUTTON_SX, backgroundColor: 'primary.80', '&.MuiChip-root, &.MuiChip-root:hover': {color: 'primary.20'}, '&:hover': {backgroundColor: 'primary.90'}}} label={t('auth.register')} />
        <Chip component='a' clickable className='no-anchor-styles' href='https://docs.openconceptlab.org' target='_blank' rel='noopener noreferrer' sx={{...BUTTON_SX, backgroundColor: 'transparent', '&.MuiChip-root, &.MuiChip-root:hover': {color: WHITE}, '&:hover': {backgroundColor: 'primary.40'}}} label={t('dashboard.read_docs')} />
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
