import React from 'react';
import Typography from '@mui/material/Typography'
import useStackedPage from '../../hooks/useStackedPage'
import OCLEmptyGraphic from './OCLEmptyGraphic'

// A stacked page scrolls, so there it starts at the top and takes the height it needs
// long names break rather than push the page sideways
const STACKED_STYLE = {height: 'auto', padding: '24px 16px', overflowWrap: 'anywhere'}

// A list or page with nothing in it. With a title and actions it says what goes there and how to start. With only a
// label it's laid out by the page around it, as it always was.
const EmptyOverview = ({ title, label, actions, sx }) => {
  const isStacked = useStackedPage()
  if(!title && !actions && !sx)
    return (
      <>
        <OCLEmptyGraphic />
        <Typography sx={{fontSize: '14px', color: 'default.light', marginTop: '16px'}}>
          {label}
        </Typography>
      </>
    )
  return (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 16px', ...sx, ...(isStacked ? STACKED_STYLE : {})}}>
      <OCLEmptyGraphic />
      {
        title &&
          <Typography component='h3' sx={{fontSize: '18px', fontWeight: 'bold', color: 'surface.dark', marginTop: '16px'}}>
            {title}
          </Typography>
      }
      <Typography sx={{fontSize: '14px', color: 'default.light', marginTop: title ? '4px' : '16px'}}>
        {label}
      </Typography>
      {
        actions &&
          <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px', marginTop: '16px'}}>
            {actions}
          </div>
      }
    </div>
  )
}

export default EmptyOverview
