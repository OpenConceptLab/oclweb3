import React from 'react'
import {
  Box, Chip, Divider, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material'
import { CheckCircleOutlined as DefaultIcon } from '@mui/icons-material'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTranslation } from 'react-i18next'

// The Versions + Expansions tab with every expansion listed: expansions are what a collection version is made of, and
// the version groups them. On a desktop, each version's line, then one indented line per expansion, the default first;
// on a phone (designed for it, not a squeezed table), each version a block, and each expansion a short block under it
// with a colored rule on its left (primary for the default), its chips wrapping, so nothing scrolls sideways.
// The tab passes `ctx`, what it knows how to draw; this only lays it out, so another layout is another component taking
// the same `ctx`:
//   keyOf(version), expansionsOf(version) (the default first), isAuto(expansion, version),
//   versionTitle(version), status(version), versionKebab(version), versionNote(version) (loading, couldn't be loaded,
//   or no expansion), expansionIcon(expansion, version), facts(version, expansion), expansionKebab(version, expansion)

const headSx = {
  backgroundColor: 'background.paper', borderBottom: '1px solid', borderColor: 'surface.nv80', fontSize: '12px',
  fontWeight: 700, color: 'surface.contrastText', py: '4px',
}
const cellSx = { borderBottom: 0, py: 0.5, verticalAlign: 'middle' }
const lastSx = { borderBottom: '1px solid', borderColor: 'surface.nv80' }

const DefaultChip = () => {
  const { t } = useTranslation()
  return <Chip size='small' icon={<DefaultIcon sx={{ fontSize: '14px !important' }} />} label={t('common.default')} sx={{ height: '22px', fontWeight: 600 }} />
}

// An expansion's name. "Default" shows only when the version has several; an auto-expansion that's the only one goes
// unnamed, so a collection that expands itself hardly shows its expansion at all.
const ExpansionName = ({ ctx, version, expansion }) => {
  const several = ctx.expansionsOf(version).length > 1
  const named = several || !ctx.isAuto(expansion, version)
  return (
    <Stack component='span' direction='row' spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      {ctx.expansionIcon(expansion, version)}
      {named && (
        <Typography component='span' sx={{ fontSize: '13px', fontWeight: 700, color: 'primary.main', overflowWrap: 'anywhere' }}>
          {expansion.mnemonic}
        </Typography>
      )}
      {several && expansion.default && <DefaultChip />}
    </Stack>
  )
}

const DesktopLayout = ({ ctx, versions }) => {
  const { t } = useTranslation()
  return (
    <Table size='small' stickyHeader>
      <TableHead>
        <TableRow>
          <TableCell sx={headSx}>{t('repo.version_and_expansions')}</TableCell>
          <TableCell sx={headSx}>{t('common.status')}</TableCell>
          <TableCell sx={{ ...headSx, width: 44 }} />
        </TableRow>
      </TableHead>
      <TableBody>
        {versions.map(version => {
          const expansions = ctx.expansionsOf(version)
          const note = ctx.versionNote(version)
          return (
            <React.Fragment key={ctx.keyOf(version)}>
              <TableRow>
                <TableCell sx={{ ...cellSx, pt: 1 }}>{ctx.versionTitle(version)}</TableCell>
                <TableCell sx={{ ...cellSx, pt: 1, whiteSpace: 'nowrap' }}>{ctx.status(version)}</TableCell>
                <TableCell align='right' sx={{ ...cellSx, pt: 1 }}>{ctx.versionKebab(version)}</TableCell>
              </TableRow>
              {note && (
                <TableRow>
                  <TableCell colSpan={3} sx={{ ...cellSx, ...(expansions.length ? {} : lastSx), pl: 4, pb: expansions.length ? 0.5 : 1 }}>{note}</TableCell>
                </TableRow>
              )}
              {expansions.map((expansion, index) => {
                const end = index === expansions.length - 1 ? lastSx : {}
                return (
                  <TableRow key={expansion.url} data-expansion={expansion.url}>
                    <TableCell colSpan={2} sx={{ ...cellSx, ...end, pl: 4, pb: index === expansions.length - 1 ? 1 : 0.5 }}>
                      <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1.25, rowGap: 0.5 }}>
                        <ExpansionName ctx={ctx} version={version} expansion={expansion} />
                        {ctx.facts(version, expansion)}
                      </Stack>
                    </TableCell>
                    <TableCell align='right' sx={{ ...cellSx, ...end }}>{ctx.expansionKebab(version, expansion)}</TableCell>
                  </TableRow>
                )
              })}
            </React.Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}

const PhoneLayout = ({ ctx, versions }) => (
  <Stack divider={<Divider />} sx={{ px: 1.5 }}>
    {versions.map(version => {
      const note = ctx.versionNote(version)
      return (
        <Box key={ctx.keyOf(version)} sx={{ py: 1.25 }}>
          <Stack direction='row' sx={{ alignItems: 'flex-start', gap: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {ctx.versionTitle(version)}
              <Box sx={{ mt: 0.5 }}>{ctx.status(version)}</Box>
            </Box>
            {ctx.versionKebab(version)}
          </Stack>
          {note && <Box sx={{ mt: 1, pl: 1.5 }}>{note}</Box>}
          {ctx.expansionsOf(version).map(expansion => (
            <Box
              key={expansion.url}
              data-expansion={expansion.url}
              sx={{ mt: 1, pl: 1.5, borderLeft: '2px solid', borderColor: expansion.default ? 'primary.main' : 'surface.nv80' }}
            >
              <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}><ExpansionName ctx={ctx} version={version} expansion={expansion} /></Box>
                {ctx.expansionKebab(version, expansion)}
              </Stack>
              <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1, rowGap: 0.5, mt: 0.25, minWidth: 0 }}>
                {ctx.facts(version, expansion)}
              </Stack>
            </Box>
          ))}
        </Box>
      )
    })}
  </Stack>
)

const ExpansionsUnderVersions = ({ ctx, versions }) => {
  const isPhone = useMediaQuery(theme => theme.breakpoints.down('sm'))
  return (
    <TableContainer data-layout='expansions-under-versions' sx={{ flex: 1, minHeight: 0, overflowX: isPhone ? 'hidden' : 'auto' }}>
      {isPhone ? <PhoneLayout ctx={ctx} versions={versions} /> : <DesktopLayout ctx={ctx} versions={versions} />}
    </TableContainer>
  )
}

export default ExpansionsUnderVersions
