import React from 'react'
import { useTranslation } from 'react-i18next'
import TextField from '@mui/material/TextField'
import Autocomplete from '@mui/material/Autocomplete'
import CircularProgress from '@mui/material/CircularProgress'
import Button from '@mui/material/Button'
import Typography from '@mui/material/Typography'
import Box from '@mui/material/Box'
import Alert from '@mui/material/Alert'
import FormControl from '@mui/material/FormControl'
import InputLabel from '@mui/material/InputLabel'
import Select from '@mui/material/Select'
import MenuItem from '@mui/material/MenuItem'
import Checkbox from '@mui/material/Checkbox'
import FormControlLabel from '@mui/material/FormControlLabel'
import Chip from '@mui/material/Chip'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import { DialogContent, DialogActions } from '@mui/material'
import APIService from '../../services/APIService'
import GAService from '../../services/GAService'
import Dialog from '../common/Dialog'
import DialogTitle from '../common/DialogTitle'
import CloseIconButton from '../common/CloseIconButton'
import CascadeSelector from '../common/CascadeSelector'
import GroupHeader from '../common/GroupHeader'
import GroupItems from '../common/GroupItems'
import AutocompleteLoading from '../common/AutocompleteLoading'
import ReferenceOutcomes from '../common/ReferenceOutcomes'
import { groupReferenceResults } from '../common/referenceResults'
import { getAddOutcomes, formatAddSummary, getAddDetail } from '../common/referenceOutcomeUtils'
import { showRefusalNotice } from '../common/LimitNotice'
import { getErrorBodyDetail } from '../../common/utils'
import ReferenceVersionHint from './ReferenceVersionHint'
import { getReferenceBasePath, getExpressionToSeed, isPinnedToRelease } from './referenceExpression'
import { filterSeedOptions } from './seedOptions'

// ---- error formatting (same pattern as AddToCollectionDialog) ----

const formatErrorEntry = entry => {
  if (!entry || typeof entry !== 'object') return String(entry)
  const lines = []
  if (entry.description) lines.push(entry.description)
  if (entry.conflicting_references?.length) {
    const refs = entry.conflicting_references.map(r => {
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

const formatErrorMessage = message => {
  if (!message) return '—'
  if (typeof message === 'string') return message
  const allErrors = []
  Object.values(message).forEach(val => {
    if (val?.errors) val.errors.forEach(e => allErrors.push(formatErrorEntry(e)))
    else if (val && typeof val === 'object') allErrors.push(formatErrorEntry(val))
  })
  return allErrors.length ? allErrors.join('\n') : JSON.stringify(message)
}

// ---- component ----

const AddReferencesDialog = ({ open, onClose, collectionUrl, onSuccess }) => {
  const { t } = useTranslation()
  // CollectionVersionReferencesView (matched by /HEAD/references/) is read-only;
  // strip any version segment so the request hits CollectionReferencesView which handles PUT.
  const headUrl = collectionUrl.replace(/\/HEAD\//i, '/')

  // Seed (source or collection to pull from)
  const [seeds, setSeeds] = React.useState([])
  const [seedLoading, setSeedLoading] = React.useState(false)
  const [seedInput, setSeedInput] = React.useState('')
  const [seed, setSeed] = React.useState(null)

  // Version pin
  const [pinVersion, setPinVersion] = React.useState(false)
  const [versions, setVersions] = React.useState([]) // null when they can't be read
  const [versionsLoading, setVersionsLoading] = React.useState(false)
  const [versionsFor, setVersionsFor] = React.useState(null) // the pick the versions above were loaded for
  const [selectedVersion, setSelectedVersion] = React.useState('')

  // Reference configuration
  const [resourceType, setResourceType] = React.useState('concepts')
  const [mode, setMode] = React.useState('ids')
  const [ids, setIds] = React.useState('')
  const [expression, setExpression] = React.useState('')
  const [includeExclude, setIncludeExclude] = React.useState('include')
  const [resultsExclude, setResultsExclude] = React.useState(false)
  const [cascadeRequest, setCascadeRequest] = React.useState({})

  // Submission state
  const [submitting, setSubmitting] = React.useState(false)
  const [results, setResults] = React.useState(null)
  const [error, setError] = React.useState(null)

  // Reset on open
  React.useEffect(() => {
    if (open) {
      setSeeds([])
      setSeedInput('')
      setSeed(null)
      setPinVersion(false)
      setVersions([])
      setSelectedVersion('')
      setResourceType('concepts')
      setMode('ids')
      setIds('')
      setExpression('')
      setIncludeExclude('include')
      setResults(null)
      setError(null)
    }
  }, [open])

  // The locks of the collection's default expansion decide what a reference without a version resolves to. They change
  // with a rebuild, another reference or another default, so they're read each time the dialog opens
  const [expansion, setExpansion] = React.useState() // undefined until it's read, null when it can't be
  React.useEffect(() => {
    if (!open) return
    let isCurrent = true
    const read = url => APIService.new().overrideURL(url).get().then(response => response?.data?.url ? response.data : null)
    setExpansion(undefined)
    read(headUrl)
      .then(collection => collection?.expansion_url ? read(collection.expansion_url) : collection && {})
      .then(data => { if (isCurrent) setExpansion(data && { ...data, default: true }) })
    return () => { isCurrent = false }
  }, [open, headUrl])

  const seedSearchTimer = React.useRef(null)
  const handleSeedInputChange = (_, value) => {
    setSeedInput(value || '')
    clearTimeout(seedSearchTimer.current)
    if (!value || value.length < 2) { setSeeds([]); return }
    setSeedLoading(true)
    seedSearchTimer.current = setTimeout(() => {
      APIService.new().overrideURL('/repos/').get(null, null, { q: value, limit: 20, verbose: true })
        .then(response => {
          setSeeds(Array.isArray(response?.data) ? response.data : [])
          setSeedLoading(false)
        })
    }, 300)
  }

  // Fetch released versions when seed changes
  React.useEffect(() => {
    setVersions([])
    setVersionsFor(null)
    setSelectedVersion('')
    setVersionsLoading(Boolean(seed?.url))
    if (!seed?.url) return
    let isCurrent = true
    APIService.new().overrideURL(seed.url + 'versions/').get(null, null, { released: true, limit: 20 })
      .then(response => {
        if (!isCurrent) return
        const vList = (Array.isArray(response?.data) ? response.data : [])
          .filter(v => v.version !== 'HEAD')
          .map(v => v.version || v.id)
        setVersions(Array.isArray(response?.data) ? vList : null)
        setVersionsFor(seed)
        setVersionsLoading(false)
        setSelectedVersion(vList[0] || '')
      })
    return () => { isCurrent = false }
  }, [seed])

  // False in the render right after a pick, before the effect above has started loading its versions
  const versionsCurrent = Boolean(seed) && versionsFor === seed

  const buildBasePath = () => getReferenceBasePath({
    seedUrl: seed?.url, pinVersion, version: versionsCurrent ? selectedVersion : '', resourceType
  })

  // Seed the expression field in Expression mode when the path it starts from changes. A source's versions arriving
  // while no version is pinned leave the path as it is, so what was typed meanwhile stays
  const seededPathRef = React.useRef(null)
  React.useEffect(() => {
    if (mode !== 'expression') {
      seededPathRef.current = null
      return
    }
    const path = getExpressionToSeed(seededPathRef.current, buildBasePath())
    if (path === null) return
    seededPathRef.current = path
    setExpression(path)
  }, [seed, pinVersion, selectedVersion, resourceType, mode])

  const clearResultsOnEdit = () => { if (results !== null) { setResults(null); setError(null) } }

  const buildExpressions = () => {
    if (mode === 'expression') return expression.trim() ? [expression.trim()] : []
    const base = buildBasePath()
    if (!base) return []
    return ids.split(',').map(id => id.trim()).filter(Boolean).map(id => base + id + '/')
  }

  const expressionList = buildExpressions()

  const handleSubmit = () => {
    if (!expressionList.length) return
    GAService.recordActionEvent('Collection References', 'add_references', collectionUrl, {
      collection: collectionUrl,
      count: expressionList.length,
      mode: includeExclude
    })
    setSubmitting(true)
    setError(null)
    setResults(null)
    setResultsExclude(includeExclude === 'exclude')
    APIService.new().overrideURL(headUrl + 'references/')
      .put(
        { data: { expressions: expressionList, ...(includeExclude === 'exclude' && { exclude: true }) }, cascade: cascadeRequest.cascade },
        null,
        {},
        cascadeRequest.queryParams
      )
      .then(response => {
        setSubmitting(false)
        if (response?.status === 200 || response?.status === 201) {
          setResults(Array.isArray(response.data) ? response.data : [])
          if (onSuccess) onSuccess()
        } else if (response?.status === 202) {
          setResults('pending')
          if (onSuccess) onSuccess()
        } else if (!showRefusalNotice(response)) {
          setError(getErrorBodyDetail(response) || t('common.something_went_wrong'))
        }
      })
      .catch(() => {
        setSubmitting(false)
        setError(t('reference.request_failed'))
      })
  }

  const isPending = results === 'pending'
  const groups = groupReferenceResults(results)
  const addedCount = groups.added.length
  const unresolvedCount = groups.unresolved.length
  const failedCount = groups.failed.length
  const hasResults = results !== null
  // Lock the form only when nothing failed (unresolved references are saved too) or async-accepted.
  // Failures keep the form editable so the user can fix the expression and resubmit.
  const formLocked = isPending || (hasResults && addedCount + unresolvedCount > 0 && failedCount === 0)
  const isVersionMissing = mode === 'ids' && pinVersion && !selectedVersion
  const canSubmit = !submitting && !formLocked && !isVersionMissing && expressionList.length > 0

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          {t('reference.add_references')}
          <CloseIconButton onClick={onClose} disabled={submitting} size="small" />
        </Box>
      </DialogTitle>
      <DialogContent sx={{ padding: '16px 0 0 0 !important', display: 'flex', flexDirection: 'column', gap: 2 }}>

        {/* Source / Collection seed + inline open-in-new-tab link */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Autocomplete
            sx={{ flex: 1 }}
            freeSolo
            filterOptions={filterSeedOptions}
            options={seeds}
            loading={seedLoading}
            inputValue={seedInput}
            value={seed}
            isOptionEqualToValue={(option, value) => option?.url === value?.url}
            getOptionLabel={option => typeof option === 'string' ? option : `${option.name || option.id} (${option.owner})`}
            groupBy={option => option.type === 'Collection' ? t('reference.group_collections') : t('reference.group_sources')}
            onInputChange={handleSeedInputChange}
            onChange={(_, item) => setSeed(item && typeof item !== 'string' ? item : null)}
            disabled={submitting || formLocked}
            renderInput={params => (
              <TextField
                {...params}
                label={t('reference.source_or_collection')}
                variant="outlined"
                fullWidth
                size="small"
                placeholder={t('reference.search_sources_collections')}
                slotProps={{
                  ...params.slotProps,
                  input: {
                    ...params.slotProps?.input,
                    endAdornment: (
                      <React.Fragment>
                        {seedLoading ? <CircularProgress color="inherit" size={16} /> : null}
                        {params.slotProps?.input?.endAdornment}
                      </React.Fragment>
                    ),
                  },
                }}
              />
            )}
            loadingText={<AutocompleteLoading text={seedInput} />}
            noOptionsText={seedInput.length < 2 ? t('reference.type_to_search') : t('common.no_results')}
            renderGroup={params => (
              <li style={{ listStyle: 'none' }} key={params.group}>
                <GroupHeader>{params.group}</GroupHeader>
                <GroupItems>{params.children}</GroupItems>
              </li>
            )}
          />
          {seed && (
            <Chip
              size="small"
              icon={<OpenInNewIcon sx={{ fontSize: '0.85rem !important' }} />}
              label={t('reference.open_repo', { name: seed.name || seed.id })}
              variant="outlined"
              clickable
              onClick={() => window.open(window.location.origin + seed.url, '_blank')}
              sx={{ fontSize: '0.7rem', whiteSpace: 'nowrap' }}
            />
          )}
        </Box>

        {/* Resolve hint: visible when seed is selected */}
        {seed && (
          <ReferenceVersionHint
            repo={seed}
            pinned={pinVersion && versionsCurrent && selectedVersion}
            expressions={expressionList}
            releases={versions}
            releasesFor={versionsCurrent ? seed.url : null}
            loading={versionsLoading}
            expansion={expansion}
          />
        )}

        {/* Version pin row: checkbox + inline dropdown, visible when seed is selected */}
        {seed && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={pinVersion}
                  onChange={e => { setPinVersion(e.target.checked); if (!e.target.checked) setSelectedVersion('') }}
                  disabled={submitting || formLocked}
                />
              }
              label={<Typography variant="body2">{t('reference.pin_to_version')}</Typography>}
              sx={{ m: 0, width: 'fit-content' }}
            />
            {pinVersion && (
              <FormControl size="small" sx={{ minWidth: 200 }}>
                <InputLabel>{t('common.version')}</InputLabel>
                <Select
                  value={selectedVersion}
                  label={t('common.version')}
                  onChange={e => setSelectedVersion(e.target.value)}
                  disabled={versionsLoading || submitting || formLocked}
                >
                  {versionsLoading
                    ? <MenuItem disabled><CircularProgress size={14} sx={{ mr: 1 }} /> {t('common.loading')}</MenuItem>
                    : versions?.map(v => <MenuItem key={v} value={v}>{v}</MenuItem>)
                  }
                </Select>
              </FormControl>
            )}
          </Box>
        )}

        {/* Reference type + Include/Exclude */}
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>{t('reference.type')}</InputLabel>
            <Select
              value={resourceType}
              label={t('reference.type')}
              onChange={e => setResourceType(e.target.value)}
              disabled={!seed || submitting || formLocked}
            >
              <MenuItem value="concepts">{t('concept.concepts')}</MenuItem>
              <MenuItem value="mappings">{t('mapping.mappings')}</MenuItem>
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>{t('reference.include_exclude')}</InputLabel>
            <Select
              value={includeExclude}
              label={t('reference.include_exclude')}
              onChange={e => setIncludeExclude(e.target.value)}
              disabled={submitting || formLocked}
            >
              <MenuItem value="include">{t('reference.include')}</MenuItem>
              <MenuItem value="exclude">{t('reference.exclude')}</MenuItem>
            </Select>
          </FormControl>
        </Box>

        {/* Mode toggle */}
        <Box sx={{ display: 'flex', gap: 1 }}>
          {[
            { value: 'ids', label: t('reference.add_by_ids') },
            { value: 'expression', label: t('reference.expression') },
          ].map(({ value, label }) => (
            <Chip
              key={value}
              label={label}
              onClick={() => { if (!submitting && !formLocked) { clearResultsOnEdit(); setMode(value) } }}
              color={mode === value ? 'primary' : 'default'}
              variant={mode === value ? 'filled' : 'outlined'}
              size="small"
              sx={{ cursor: submitting || formLocked ? 'default' : 'pointer' }}
            />
          ))}
        </Box>

        {/* Add by ID(s) panel */}
        {mode === 'ids' && (
          <TextField
            label={resourceType === 'mappings' ? t('reference.mapping_ids') : t('reference.concept_ids')}
            multiline
            minRows={3}
            value={ids}
            onChange={e => { clearResultsOnEdit(); setIds(e.target.value) }}
            disabled={!seed || submitting || formLocked}
            placeholder={seed ? '1234, 5678, 9012' : t('reference.select_source_first')}
            helperText={seed ? t('reference.id_helper', { path: buildBasePath(), interpolation: { escapeValue: false } }) : t('reference.select_source_first')}
            fullWidth
            size="small"
            slotProps={{ input: { sx: { fontFamily: 'monospace', fontSize: '0.85rem' } } }}
          />
        )}

        {/* Expression panel */}
        {mode === 'expression' && (
          <TextField
            label={t('reference.expression')}
            multiline
            minRows={2}
            value={expression}
            onChange={e => { clearResultsOnEdit(); setExpression(e.target.value) }}
            disabled={submitting || formLocked}
            placeholder="/orgs/CIEL/sources/CIEL/concepts/1234/"
            helperText={t('reference.expression_hint')}
            fullWidth
            size="small"
            slotProps={{ input: { sx: { fontFamily: 'monospace', fontSize: '0.85rem' } } }}
          />
        )}

        {/* Cascade selector */}
        <CascadeSelector
          onChange={setCascadeRequest}
          collectionUrl={collectionUrl}
          pinned={expressionList.some(isPinnedToRelease)}
        />

        {/* Submitting */}
        {submitting && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1 }}>
            <CircularProgress size={20} />
            <Typography variant="body2" sx={{
              color: "text.secondary"
            }}>{t('reference.adding_references')}</Typography>
          </Box>
        )}
        {/* Request error */}
        {error && <Alert severity="error" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{error}</Alert>}
        {/* Results */}
        {hasResults && (
          <Box>
            {isPending && <Alert severity="info">{t('addToCollection.request_accepted')}</Alert>}
            {!isPending && (
              <ReferenceOutcomes
                summary={formatAddSummary(results, t)}
                groups={getAddOutcomes(results, { exclude: resultsExclude })}
                getLabel={row => row.item.expression}
                getDetail={row => getAddDetail(row, t, formatErrorMessage)}
              />
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ pt: 2, px: 0, justifyContent: 'space-between' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {expressionList.length > 0 && !formLocked && (
            <Typography variant="caption" sx={{
              color: "text.secondary"
            }}>
              {expressionList.length} expression{expressionList.length !== 1 ? 's' : ''} · {includeExclude}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          {!formLocked && (
            <React.Fragment>
              <Button onClick={onClose} disabled={submitting} sx={{ textTransform: 'none' }}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="contained"
                onClick={handleSubmit}
                disabled={!canSubmit}
                sx={{ textTransform: 'none' }}
              >
                {expressionList.length !== 1 ? t('reference.add_references') : t('reference.add_reference')}
              </Button>
            </React.Fragment>
          )}
          {formLocked && (
            <Button variant="outlined" onClick={onClose} sx={{ textTransform: 'none' }}>
              {t('common.close')}
            </Button>
          )}
        </Box>
      </DialogActions>
    </Dialog>
  );
}
export default AddReferencesDialog
