import React from 'react'
import {
  Box, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material'
import { CheckCircleOutlined as DefaultIcon } from '@mui/icons-material'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTranslation } from 'react-i18next'

// The Versions + Expansions tab with every expansion listed, as Jonathan's layout C2 (Dec 11): each version a group,
// each expansion a line under it, and what an expansion is made of in columns that line up: what it contains, its
// resolved repo versions, and its status. On a phone (designed for it, not a squeezed table) each expansion is a card
// under its version, with the same column names as labels, so nothing scrolls sideways.
// The tab passes `ctx`, what it knows how to draw; this only lays it out, so another layout is another component taking
// the same `ctx`:
//   keyOf(version), expansionsOf(version) (the default first), isAuto(expansion, version),
//   versionTitle(version), status(version), versionKebab(version), versionNote(version) (loading, couldn't be loaded,
//   or no expansion), expansionIcon(expansion, version), parts(version, expansion): {contains, repoVersions, status},
//   expansionKebab(version, expansion)

export const COLUMNS = ['contains', 'repo_versions', 'status']

const headSx = {
  backgroundColor: 'background.paper', borderBottom: '1px solid', borderColor: 'surface.nv80', fontSize: '12px',
  fontWeight: 700, color: 'surface.contrastText', py: '4px', whiteSpace: 'nowrap',
}
const cellSx = { borderBottom: 0, py: 0.75, verticalAlign: 'middle' }
const lastSx = { borderBottom: '1px solid', borderColor: 'surface.nv80' }
const labelSx = { fontSize: '12px', color: 'secondary.main', whiteSpace: 'nowrap', pt: '3px' }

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
    <Stack component='span' direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 0.75, rowGap: 0.5, minWidth: 0 }}>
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

const Inline = ({ children }) => (
  <Stack component='span' direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 0.75, rowGap: 0.5, minWidth: 0 }}>
    {children}
  </Stack>
)

const DesktopLayout = ({ ctx, versions }) => {
  const { t } = useTranslation()
  return (
    <Table size='small' stickyHeader>
      <TableHead>
        <TableRow>
          <TableCell sx={{ ...headSx, width: '24%' }}>{t('repo.expansion_columns.expansion')}</TableCell>
          {COLUMNS.map(column => <TableCell key={column} sx={headSx}>{t(`repo.expansion_columns.${column}`)}</TableCell>)}
          <TableCell sx={{ ...headSx, width: 44 }} />
        </TableRow>
      </TableHead>
      <TableBody>
        {versions.map(version => {
          const expansions = ctx.expansionsOf(version)
          const note = ctx.versionNote(version)
          return (
            <React.Fragment key={ctx.keyOf(version)}>
              <TableRow data-version={ctx.keyOf(version)} sx={{ backgroundColor: 'surface.n96' }}>
                <TableCell colSpan={4} sx={{ ...cellSx, py: 0.5 }}>
                  <Stack direction='row' sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 1.5, rowGap: 0.25, minWidth: 0 }}>
                    {ctx.versionTitle(version)}
                    {ctx.status(version)}
                  </Stack>
                </TableCell>
                <TableCell align='right' sx={{ ...cellSx, py: 0.5 }}>{ctx.versionKebab(version)}</TableCell>
              </TableRow>
              {note && (
                <TableRow>
                  <TableCell colSpan={5} sx={{ ...cellSx, ...(expansions.length ? {} : lastSx), pl: 4 }}>{note}</TableCell>
                </TableRow>
              )}
              {expansions.map((expansion, index) => {
                const end = index === expansions.length - 1 ? lastSx : {}
                const parts = ctx.parts(version, expansion)
                return (
                  <TableRow key={expansion.url} data-expansion={expansion.url}>
                    <TableCell sx={{ ...cellSx, ...end, pl: 4 }}><ExpansionName ctx={ctx} version={version} expansion={expansion} /></TableCell>
                    <TableCell sx={{ ...cellSx, ...end }}>{parts.contains}</TableCell>
                    <TableCell sx={{ ...cellSx, ...end }}>{parts.repoVersions}</TableCell>
                    <TableCell sx={{ ...cellSx, ...end }}><Inline>{parts.status}</Inline></TableCell>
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

// A card's labeled values, under the desktop's column names: a short value beside its name, and the repo versions
// under theirs, across the card, so a chip keeps its full width and the news at its end
const STACKED = ['repo_versions']
const Pairs = ({ parts }) => {
  const { t } = useTranslation()
  const values = { contains: parts.contains, repo_versions: parts.repoVersions, status: parts.status }
  const shown = COLUMNS.filter(column => React.Children.toArray(values[column]).some(Boolean))
  if(!shown.length) return null
  return (
    // eslint-disable-next-line spellcheck/spell-checker
    <Box sx={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', columnGap: 1.5, rowGap: 0.75, mt: 0.75 }}>
      {shown.map(column => STACKED.includes(column) ? (
        <Box key={column} sx={{ gridColumn: '1 / -1', minWidth: 0 }}>
          <Typography component='span' sx={{ ...labelSx, display: 'block', pt: 0, mb: 0.5 }}>{t(`repo.expansion_columns.${column}`)}</Typography>
          <Inline>{values[column]}</Inline>
        </Box>
      ) : (
        <React.Fragment key={column}>
          <Typography component='span' sx={labelSx}>{t(`repo.expansion_columns.${column}`)}</Typography>
          <Box sx={{ minWidth: 0 }}><Inline>{values[column]}</Inline></Box>
        </React.Fragment>
      ))}
    </Box>
  )
}

const PhoneLayout = ({ ctx, versions }) => (
  <Stack sx={{ px: 1.5 }}>
    {versions.map(version => {
      const note = ctx.versionNote(version)
      return (
        <Box key={ctx.keyOf(version)} data-version={ctx.keyOf(version)} sx={{ py: 1.25, borderBottom: '1px solid', borderColor: 'surface.nv80' }}>
          <Stack direction='row' sx={{ alignItems: 'flex-start', gap: 1 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {ctx.versionTitle(version)}
              <Box sx={{ mt: 0.5 }}>{ctx.status(version)}</Box>
            </Box>
            {ctx.versionKebab(version)}
          </Stack>
          {note && <Box sx={{ mt: 1 }}>{note}</Box>}
          {ctx.expansionsOf(version).map(expansion => (
            <Paper
              key={expansion.url}
              variant='outlined'
              data-expansion={expansion.url}
              sx={{ mt: 1, p: 1.25, borderRadius: '8px', backgroundColor: 'background.paper', ...(expansion.default ? { borderColor: 'primary.main' } : {}) }}
            >
              <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}><ExpansionName ctx={ctx} version={version} expansion={expansion} /></Box>
                {ctx.expansionKebab(version, expansion)}
              </Stack>
              <Pairs parts={ctx.parts(version, expansion)} />
            </Paper>
          ))}
        </Box>
      )
    })}
  </Stack>
)

const ExpansionsUnderVersions = ({ ctx, versions }) => {
  const isPhone = useMediaQuery(theme => theme.breakpoints.down('sm'))
  return (
    <TableContainer data-layout='expansions-c2' sx={{ flex: 1, minHeight: 0, overflowX: isPhone ? 'hidden' : 'auto' }}>
      {isPhone ? <PhoneLayout ctx={ctx} versions={versions} /> : <DesktopLayout ctx={ctx} versions={versions} />}
    </TableContainer>
  )
}

export default ExpansionsUnderVersions
