import React from 'react'
import { useTranslation } from 'react-i18next'
import Box from '@mui/material/Box'
import Chip from '@mui/material/Chip'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import IconButton from '@mui/material/IconButton'
import TableHead from '@mui/material/TableHead'
import TableBody from '@mui/material/TableBody'
import TableRow from '@mui/material/TableRow'
import TableCell from '@mui/material/TableCell'
import InfoIcon from '@mui/icons-material/InfoOutlined'
import ReferenceResultsTable from './ReferenceResultsTable'

// Counts first, then a chip per outcome; the rows that need attention show until a chip picks one outcome
const ReferenceOutcomes = ({ summary, groups, getLabel, getDetail }) => {
  const { t } = useTranslation()
  const [selected, setSelected] = React.useState(null)
  const selectedGroup = groups.find(group => group.key === selected)
  const shown = selectedGroup ? [selectedGroup] : groups.filter(group => group.attention)
  const rows = shown.flatMap(group => group.rows.map(row => ({ ...row, group })))

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{summary}</Typography>
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {groups.map(group => (
          <Tooltip key={group.key} title={t(group.definitionKey)} arrow>
            <Chip
              size="small"
              color={group.color}
              variant={selected === group.key ? 'filled' : 'outlined'}
              label={`${t(group.labelKey)} ${group.rows.length}`}
              aria-pressed={selected === group.key}
              onClick={() => setSelected(selected === group.key ? null : group.key)}
            />
          </Tooltip>
        ))}
      </Box>
      {rows.length > 0 && (
        <Box sx={{ maxHeight: 320, overflowY: 'auto' }}>
          <ReferenceResultsTable borderColor="divider">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600, width: { xs: '50%', sm: '60%' } }}>
                  {t('addToCollection.reference_header')}
                </TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{t('referenceOutcome.outcome_header')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row, index) => {
                const detail = getDetail ? getDetail(row) : null
                return (
                  <TableRow key={index} sx={{ verticalAlign: 'top' }}>
                    <TableCell sx={{ fontSize: '0.8rem', fontFamily: 'monospace' }}>{getLabel(row)}</TableCell>
                    <TableCell sx={{ fontSize: '0.8rem' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        {t(row.group.labelKey)}
                        {detail && (
                          <Tooltip title={<Box sx={{ whiteSpace: 'pre-line' }}>{detail}</Box>} arrow>
                            <IconButton size="small" aria-label={t('referenceOutcome.details')} sx={{ p: 0.25 }}>
                              <InfoIcon sx={{ fontSize: '1rem' }} />
                            </IconButton>
                          </Tooltip>
                        )}
                      </Box>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </ReferenceResultsTable>
        </Box>
      )}
    </Box>
  )
}

export default ReferenceOutcomes
