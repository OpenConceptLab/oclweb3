import React from 'react'
import { Box, Button, Drawer, Typography } from '@mui/material'
import useMediaQuery from '@mui/material/useMediaQuery'

import HTMLTooltip from './HTMLTooltip'

// What a chip or an icon says, on it, instead of in a dialog: one bold statement, at most one more line, and at most one
// action as a text button. On a desktop it's TBv3's HTMLTooltip. A phone has no hover, so a tap opens the same words in
// a sheet at the bottom of the screen, over the page rather than instead of it.
// `action`: {label, onClick, disabled, reason}; while it waits, `reason` says why under it.
export const InfoTipWords = ({ statement, line, action, onDone }) => (
  <Box data-testid='info-tip'>
    <Typography component='p' sx={{ fontSize: '14px', fontWeight: 600, lineHeight: 1.35, color: 'surface.dark', m: 0 }}>
      {statement}
    </Typography>
    {line && (
      <Typography component='p' sx={{ fontSize: '13px', lineHeight: 1.4, color: 'surface.contrastText', mt: 0.5, mb: 0 }}>
        {line}
      </Typography>
    )}
    {action && (
      <>
        <Button
          size='small'
          disabled={Boolean(action.disabled)}
          onClick={event => {
            event.stopPropagation()
            onDone?.()
            action.onClick()
          }}
          sx={{ textTransform: 'none', mt: 0.75, ml: '-6px', p: '2px 6px', fontWeight: 600 }}
        >
          {action.label}
        </Button>
        {action.disabled && action.reason && (
          <Typography component='p' sx={{ fontSize: '12px', color: 'secondary.main', m: 0 }}>{action.reason}</Typography>
        )}
      </>
    )}
  </Box>
)

// `children` is one element that takes a ref (wrap one that doesn't in a span)
const InfoTip = ({ statement, line, action, children }) => {
  const isPhone = useMediaQuery(theme => theme.breakpoints.down('sm'))
  const [open, setOpen] = React.useState(false)
  if(!statement) return children
  if(isPhone) return (
    <>
      {/* caught before the child's own click, so a chip that's a link opens the sheet rather than its page */}
      {React.cloneElement(children, {
        onClickCapture: event => {
          event.preventDefault()
          event.stopPropagation()
          setOpen(true)
        },
      })}
      <Drawer anchor='bottom' open={open} onClose={() => setOpen(false)} PaperProps={{ sx: { borderRadius: '16px 16px 0 0' } }}>
        <Box sx={{ px: 2.5, pt: 2.5, pb: 3 }}>
          <InfoTipWords statement={statement} line={line} action={action} onDone={() => setOpen(false)} />
        </Box>
      </Drawer>
    </>
  )
  return (
    <HTMLTooltip
      title={<InfoTipWords statement={statement} line={line} action={action} />}
      placement='bottom-start'
      enterDelay={150}
      leaveDelay={200}
      describeChild
    >
      {children}
    </HTMLTooltip>
  )
}

export default InfoTip
