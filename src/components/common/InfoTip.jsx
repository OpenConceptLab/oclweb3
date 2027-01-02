import React from 'react'
import { Box, Button, Drawer, Link, Typography } from '@mui/material'
import useMediaQuery from '@mui/material/useMediaQuery'

import HTMLTooltip from './HTMLTooltip'

// What a chip or an icon says, on it, instead of in a dialog: one bold statement, at most one more line, and at most one
// action as a text button. On a desktop it's TBv3's HTMLTooltip. A phone has no hover, so a tap opens the same words in
// a sheet at the bottom of the screen, over the page rather than instead of it.
// `action`: {label, onClick, disabled, reason}; while it waits, `reason` says why under it.
// `link`: {label, href}, where the element itself leads (a chip that's a link). On a phone the tap opens the sheet
// instead, so the sheet shows it as a text link under the action; on a desktop the element is still the link. A link
// with `always` is somewhere the element doesn't lead, so the desktop tooltip shows it too; `newTab` opens it in one.
export const InfoTipWords = ({ statement, line, action, link, onDone }) => (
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
    {link?.href && (
      <Link
        href={link.href}
        target={link.newTab ? '_blank' : undefined}
        rel={link.newTab ? 'noopener' : undefined}
        underline='hover'
        onClick={event => {
          event.stopPropagation()
          onDone?.()
        }}
        sx={{ display: 'block', width: 'fit-content', fontSize: '13px', mt: action ? 0.5 : 0.75 }}
      >
        {link.label}
      </Link>
    )}
  </Box>
)

// `children` is one element that takes a ref (wrap one that doesn't in a span)
const InfoTip = ({ statement, line, action, link, children }) => {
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
      <Drawer anchor='bottom' open={open} onClose={() => setOpen(false)} slotProps={{ paper: { sx: { borderRadius: '16px 16px 0 0' } } }}>
        <Box sx={{ px: 2.5, pt: 2.5, pb: 3 }}>
          <InfoTipWords statement={statement} line={line} action={action} link={link} onDone={() => setOpen(false)} />
        </Box>
      </Drawer>
    </>
  )
  return (
    <HTMLTooltip
      title={<InfoTipWords statement={statement} line={line} action={action} link={link?.always ? link : null} />}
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
