import React from 'react'
import { TextField, CircularProgress, Divider, DialogContent, DialogActions, Checkbox, FormControlLabel } from '@mui/material'
import Autocomplete from '@mui/material/Autocomplete'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import Alert from '@mui/material/Alert'
import LockIcon from '@mui/icons-material/LockOutlined'
import { includes, toLower } from 'lodash'
import { useTranslation } from 'react-i18next'
import APIService from '../../services/APIService'
import { getCurrentUserCollections } from '../../common/utils'
import GAService from '../../services/GAService'
import Dialog from './Dialog'
import DialogTitle from './DialogTitle'
import CloseIconButton from './CloseIconButton'
import GroupHeader from './GroupHeader'
import GroupItems from './GroupItems'
import AutocompleteLoading from './AutocompleteLoading'
import CascadeSelector from './CascadeSelector'
import RepoChip from '../repos/RepoChip'
import RepoTooltip from '../repos/RepoTooltip'
import ReferenceOutcomes from './ReferenceOutcomes'
import { getAddReferencesOutcome } from './referenceResults'
import { getAddToCollectionExpressions, getExpressionLabel } from './addToCollectionExpressions'
import { getAddOutcomes, formatAddSummary, getAddDetail, getAddActions } from './referenceOutcomeUtils'
import { showNotice } from './LimitNotice'
import { LockTooltip, useNoticeLocks } from './NoticeLocks'
import { useResourceNoticeLookup } from './useNotices'

// Format one error entry object { description, conflicting_references, conflicting_concept_id, ... }
const formatErrorEntry = entry => {
  if (!entry || typeof entry !== 'object') return String(entry)
  const lines = []
  if (entry.description) lines.push(entry.description)
  if (entry.conflicting_references && entry.conflicting_references.length) {
    const refs = entry.conflicting_references.map(r => {
      // extract the reference ID from the URI e.g. /users/.../references/14957106/
      const m = r.match(/\/references\/([^/]+)\/?$/)
      return m ? `Reference #${m[1]}` : r
    })
    lines.push(`Conflicting: ${refs.join(', ')}`)
  }
  if (entry.conflicting_concept_id) {
    const label = entry.conflicting_concept_name
      ? `${entry.conflicting_concept_id} ${entry.conflicting_concept_name}`
      : entry.conflicting_concept_id
    lines.push(`Conflicting concept: ${label}`)
  }
  if (entry.conflicting_name) lines.push(`Conflicting name: "${entry.conflicting_name}"`)
  return lines.join(' — ') || JSON.stringify(entry)
}

// The API returns message as { expressionUrl: { errors: [...] } }
const formatErrorMessage = message => {
  if (!message) return '—'
  if (typeof message === 'string') return message

  // Unwrap the expression-keyed envelope
  const allErrors = []
  Object.values(message).forEach(val => {
    if (val && Array.isArray(val.errors)) {
      val.errors.forEach(e => allErrors.push(formatErrorEntry(e)))
    } else if (val && typeof val === 'object') {
      allErrors.push(formatErrorEntry(val))
    }
  })
  return allErrors.length ? allErrors.join('\n') : JSON.stringify(message)
}

const AddToCollectionDialog = ({ open, onClose, concept, concepts: conceptsProp, mapping, mappings: mappingsProp }) => {
  const { t } = useTranslation()
  const isMapping = Boolean(mappingsProp || mapping)
  const resources = (isMapping ? mappingsProp : conceptsProp) || [isMapping ? mapping : concept].filter(Boolean)
  const [fromConcepts, setFromConcepts] = React.useState(false)
  const [toConcepts, setToConcepts] = React.useState(false)
  const [collections, setCollections] = React.useState([])
  const [selected, setSelected] = React.useState(null)
  const [input, setInput] = React.useState('')
  const [loadingCollections, setLoadingCollections] = React.useState(false)
  const [cascadeRequest, setCascadeRequest] = React.useState({})
  const [submitting, setSubmitting] = React.useState(false)
  const [results, setResults] = React.useState(null) // array of { added, expression, message }
  const [error, setError] = React.useState(null)
  // Adding writes to the chosen collection, so Add follows that collection's notices and locks when they lock adding
  // references (NoticeLocks); another collection can still be chosen. Add waits until they're in.
  const destination = useResourceNoticeLookup(open && selected?.url ? selected.url : null)
  const addLock = useNoticeLocks(destination.notices)('addReferences')

  React.useEffect(() => {
    if (open) {
      setLoadingCollections(true)
      setSelected(null)
      setResults(null)
      setError(null)
      setFromConcepts(false)
      setToConcepts(false)
      const seen = new Set()
      getCurrentUserCollections(batch => {
        setCollections(prev => {
          const merged = [
            ...prev,
            ...batch.filter(c => {
              if (seen.has(c.url)) return false
              seen.add(c.url)
              return true
            })
          ]
          return merged
        })
        setLoadingCollections(false)
      })
    } else {
      setCollections([])
    }
  }, [open])

  const handleInputChange = (_, value) => setInput(value || '')

  const filterCollectionOptions = (options, { inputValue }) => {
    if (!inputValue) return options
    const q = toLower(inputValue)
    return options.filter(o =>
      includes(toLower(o.name), q) ||
      includes(toLower(o.id), q) ||
      includes(toLower(o.short_code), q) ||
      includes(toLower(o.owner), q)
    )
  }

  const expressions = getAddToCollectionExpressions(resources, isMapping ? { fromConcepts, toConcepts } : {})
  const cascade = isMapping ? {} : cascadeRequest

  const handleSubmit = () => {
    if (!selected || !expressions.length || destination.pending || addLock) return
    GAService.recordActionEvent('Collection References', 'add_to_collection', selected?.short_code || selected?.id, {
      collection: selected?.url,
      count: expressions.length,
      resource: isMapping ? 'mappings' : 'concepts'
    })
    setSubmitting(true)
    setError(null)
    setResults(null)

    const collectionOwnerType = selected.owner_type && selected.owner_type.toLowerCase() === 'organization' ? 'orgs' : 'users'

    APIService[collectionOwnerType](selected.owner)
      .collections(selected.short_code || selected.id)
      .appendToUrl('references/')
      .put(
        { data: { expressions }, cascade: cascade.cascade },
        null,
        {},
        cascade.queryParams
      )
      .then(response => {
        setSubmitting(false)
        // a refusal that carries a notice (the collection is read-only, say) opens it in the notice dialog
        const outcome = getAddReferencesOutcome(response)
        if (outcome.results) setResults(outcome.results)
        else if (outcome.pending) setResults('pending')
        else if (outcome.notice) showNotice(outcome.notice)
        else setError(outcome.error || 'Something went wrong')
      })
  }

  const isPending = results === 'pending'
  const done = results !== null
  const actions = getAddActions({ done, error })

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {t('addToCollection.title')}
          <CloseIconButton onClick={onClose} disabled={submitting} size="small" />
        </Box>
      </DialogTitle>
      <DialogContent sx={{ padding: '16px 0 0 0 !important', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {resources.length === 1 && (
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            Adding: <strong>{resources[0].display_name || resources[0].id}</strong>
            {resources[0].source && <React.Fragment> from <strong>{resources[0].source}</strong></React.Fragment>}
          </Typography>
        )}
        {resources.length > 1 && (
          <Typography variant="body2" sx={{
            color: "text.secondary"
          }}>
            {t(isMapping ? 'addToCollection.adding_multiple_mappings' : 'addToCollection.adding_multiple', { count: resources.length })}
          </Typography>
        )}
        {/* Collection selector */}
        <Autocomplete
          filterOptions={filterCollectionOptions}
          openOnFocus
          blurOnSelect
          options={collections}
          loading={loadingCollections}
          value={selected}
          inputValue={input}
          isOptionEqualToValue={(option, value) => option.url === value.url}
          getOptionLabel={option => option ? `${option.name || option.id} (${option.owner})` : ''}
          groupBy={option => option.owner}
          onInputChange={handleInputChange}
          onChange={(_, item) => setSelected(item)}
          disabled={submitting || done}
          renderInput={params => (
            <TextField
              {...params}
              label={t('addToCollection.target_collection')}
              variant="outlined"
              fullWidth
              size="small"
              slotProps={{
                ...params.slotProps,
                input: {
                  ...params.slotProps?.input,
                  endAdornment: (
                    <React.Fragment>
                      {loadingCollections ? <CircularProgress color="inherit" size={16} /> : null}
                      {params.slotProps?.input?.endAdornment}
                    </React.Fragment>
                  ),
                },
              }}
            />
          )}
          loadingText={<AutocompleteLoading text={input} />}
          noOptionsText={t('addToCollection.no_editable_collections')}
          renderGroup={params => (
            <li style={{ listStyle: 'none' }} key={params.group}>
              <GroupHeader>{params.group}</GroupHeader>
              <GroupItems>{params.children}</GroupItems>
            </li>
          )}
          renderOption={(props, option) => (
            <React.Fragment key={option.url}>
              <li {...props} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 12px' }}>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginRight: '8px' }}>
                  {option.name || option.id}
                </span>
                <RepoTooltip repo={option} enterDelay={1000} enterNextDelay={1000}>
                  <span>
                    <RepoChip noTooltip noLink size="small" repo={option} />
                  </span>
                </RepoTooltip>
              </li>
              <Divider component="li" style={{ listStyle: 'none' }} />
            </React.Fragment>
          )}
        />

        {isMapping ? (
          <Box sx={{ display: 'flex', flexDirection: 'column' }}>
            <FormControlLabel
              control={<Checkbox size="small" checked={fromConcepts} onChange={e => setFromConcepts(e.target.checked)} disabled={submitting || done} />}
              label={t('addToCollection.include_from_concept')}
            />
            <FormControlLabel
              control={<Checkbox size="small" checked={toConcepts} onChange={e => setToConcepts(e.target.checked)} disabled={submitting || done} />}
              label={t('addToCollection.include_to_concept')}
            />
          </Box>
        ) : (
          <CascadeSelector
            onChange={setCascadeRequest}
            conceptUrl={expressions.length === 1 ? expressions[0] : null}
            collectionUrl={selected ? selected.url : null}
          />
        )}

        {/* Submitting spinner */}
        {submitting && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
            <CircularProgress size={20} />
            <Typography variant="body2" sx={{
              color: "text.secondary"
            }}>{t('addToCollection.adding_reference')}</Typography>
          </Box>
        )}
        {/* Request error */}
        {error && <Alert severity="error">{error}</Alert>}
        {/* Results */}
        {done && (
          <Box>
            {/* Pending / async job accepted */}
            {isPending && (
              <Alert severity="info">
                {t('addToCollection.request_accepted')}
              </Alert>
            )}

            {!isPending && (
              <ReferenceOutcomes
                summary={formatAddSummary(results, t, { collection: selected?.name || selected?.id })}
                groups={getAddOutcomes(results)}
                getLabel={row => getExpressionLabel(row.item.expression)}
                getDetail={row => getAddDetail(row, t, formatErrorMessage)}
              />
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ pt: 2, px: 0 }}>
        {actions.includes('close') && (
          <Button variant={done ? 'contained' : 'text'} onClick={onClose} sx={{ textTransform: 'none' }}>
            {t('common.close')}
          </Button>
        )}
        {actions.includes('add') && (
          <LockTooltip title={addLock} placement='top' display='inline-block'>
            <Button
              variant="contained"
              onClick={handleSubmit}
              disabled={!selected || submitting || destination.pending || Boolean(addLock)}
              endIcon={addLock ? <LockIcon fontSize='inherit' /> : undefined}
              sx={{ textTransform: 'none' }}
            >
              {t('addToCollection.add_button')}
            </Button>
          </LockTooltip>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default AddToCollectionDialog
