import React from 'react'
import {
  Box, Button, Checkbox, Dialog, FormControlLabel, MenuItem, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material'
import { LockOutlined as LockIcon } from '@mui/icons-material'
import useMediaQuery from '@mui/material/useMediaQuery'
import { get } from 'lodash'
import { useTranslation } from 'react-i18next'

import APIService from '../../services/APIService'
import GAService from '../../services/GAService'
import { dropVersion } from '../../common/utils'
import { OperationsContext } from '../app/LayoutContext'
import CloseIconButton from '../common/CloseIconButton'
import { showRefusalNotice } from '../common/LimitNotice'
import { LockTooltip, useNoticeLocks } from '../common/NoticeLocks'
import { useResourceNoticeLookup } from '../common/useNotices'
import {
  LATEST, SYSTEM_VERSION, getCreatePayload, getEntries, getPresetParameters, getPresets, getSuggestedID, isPresetUnchanged,
  isValidDate, isValidID, supportsParametersFrom,
} from './newExpansionPresets'

// The New Expansion screen: where every "New Expansion…" leads (the versions tab's menus, a chip's news, a mark's
// action, and a new collection version that builds one). It shows the parameters OCL applies and lets the user set them,
// starting from a preset (newExpansionPresets.js): the latest released versions, an existing expansion's repo versions, or its
// parameters as they are ("Create similar"). A dialog on a desktop; the whole screen on a phone.
//   version: the collection version it's for, or null when that version doesn't exist yet (a new collection version);
//   versionLabel: its name, said in the screen's line;
//   expansions: the expansions a preset can start from, the default first; start: {base, preset} it opens with;
//   releases: the newer releases the news is about, for the ID it suggests;
//   line: the line under the title, when the caller says it (a new collection version);
//   onCreate(payload, {base, preset}): a caller that creates it itself (a new expansion for newer releases, a new
//     collection version) returns a promise of whether it did; returning nothing leaves the create to the screen,
//     on `version`;
//   getWait({base, preset}): why the caller can't create this yet, or nothing; getSentNote(choice): what it adds to what's
//     sent, or nothing; submitLabel: the main action's words
//   ("Create Expansion"); onCreated(expansion): after a create the screen made.

const sectionSx = { fontSize: '14px', fontWeight: 700, color: 'surface.contrastText', mb: 0.5 }
const fieldSx = { background: 'none', '& .MuiFormHelperText-root': { mx: 0, px: 1.75 } }
const UNESCAPED = { interpolation: { escapeValue: false } }

// every message of an error response, however deep the API nests it (parameters: {system-version: [...]})
const getMessages = value => (typeof value === 'string' ? [value] : Object.values(value || {}).flatMap(getMessages))

const getVersionEndpoint = version => {
  const versionURL = version?.version_url || version?.url || ''
  return version?.version === 'HEAD' ? `${dropVersion(versionURL)}HEAD/` : versionURL
}

const getStartState = ({ start, expansions, releases, sameAsHead }) => {
  const base = start?.base || null
  const preset = getPresets(base, { sameAsHead }).includes(start?.preset) ? start.preset : LATEST
  const { fields, hidden } = getPresetParameters(preset, base)
  return {
    base, preset, fields, hidden, canonicalURL: preset === LATEST ? '' : (base?.canonical_url || ''),
    mnemonic: getSuggestedID({ preset, base, releases, expansions }), mnemonicTouched: false, canonicalTouched: false, error: null, saving: false,
  }
}

const ParameterField = ({ name, value, onChange, rows, error }) => {
  const { t } = useTranslation()
  return (
    <TextField
      id={`new-expansion-${name}`}
      label={t(`repo.new_expansion_screen.parameters.${name}.label`)}
      error={Boolean(error)}
      helperText={error || t(`repo.new_expansion_screen.parameters.${name}.help`)}
      value={value}
      onChange={event => onChange(name, event.target.value)}
      multiline={Boolean(rows)}
      minRows={rows}
      fullWidth
      size='small'
      sx={fieldSx}
      slotProps={{ htmlInput: { spellCheck: false, 'data-parameter': name } }}
    />
  )
}

const NewExpansion = ({
  open, onClose, version, versionLabel, line, expansions = [], start, releases = [], onCreate, getWait, getSentNote, submitLabel, onCreated,
}) => {
  const { t } = useTranslation()
  const { setAlert, toggles } = React.useContext(OperationsContext) || {}
  // the API takes parameters_from (oclapi2#1187)
  const sameAsHead = supportsParametersFrom(toggles)
  const isPhone = useMediaQuery(theme => theme.breakpoints.down('sm'))
  const [state, setState] = React.useState(() => getStartState({ start, expansions, releases, sameAsHead }))
  const { base, preset, fields, hidden, canonicalURL, mnemonic, error, dateError, saving } = state
  // each opening is a session: a create answers only the session that sent it
  const session = React.useRef(0)

  // each time it opens, from where it was opened
  React.useEffect(() => {
    if(open) {
      session.current += 1
      setState(getStartState({ start, expansions, releases, sameAsHead }))
    }
  }, [open])

  // Create follows the notices of the version it's for (HEAD's for HEAD): locked when they lock its expansions' edits,
  // and waiting until they're in. A version that doesn't exist yet has none.
  const noticesURL = version ? (version.version === 'HEAD' ? dropVersion(version.version_url || version.url || '') : version.version_url) : null
  const destination = useResourceNoticeLookup(open && noticesURL ? noticesURL : null)
  const createLock = useNoticeLocks(destination.notices)('editExpansions')

  const choosePreset = (nextPreset, nextBase = base) => setState(prev => {
    // a preset the other expansion doesn't offer (same as HEAD) gives way to the latest released versions
    if(!getPresets(nextBase, { sameAsHead }).includes(nextPreset)) nextPreset = LATEST
    const next = getPresetParameters(nextPreset, nextBase)
    return {
      ...prev, base: nextBase, preset: nextPreset, fields: next.fields, hidden: next.hidden,
      canonicalURL: prev.canonicalTouched ? prev.canonicalURL : (nextPreset === LATEST ? '' : (nextBase?.canonical_url || '')),
      mnemonic: prev.mnemonicTouched ? prev.mnemonic : getSuggestedID({ preset: nextPreset, base: nextBase, releases, expansions }),
      error: null,
    }
  })
  const setField = (name, value) => setState(prev => ({ ...prev, fields: { ...prev.fields, [name]: value }, ...(name === 'date' ? { dateError: null } : {}) }))
  // what the caller needs to know of the choice: where it starts, and whether it names repo versions
  const choice = { base, preset, pinned: getEntries(fields[SYSTEM_VERSION]).length > 0 }

  const presets = getPresets(base, { sameAsHead })
  const changed = !isPresetUnchanged(preset, base, fields)
  const waitReason = getWait?.(choice) || (destination.pending ? t('repo.new_expansion_screen.checking') : null)
  const disabled = saving || Boolean(waitReason) || Boolean(createLock)
  const baseName = base?.mnemonic || ''

  const onSubmit = event => {
    event.preventDefault()
    event.stopPropagation()
    if(disabled) return
    const payload = getCreatePayload({ mnemonic, canonicalURL, fields, hidden, preset, base })
    if(!payload.mnemonic) return setState(prev => ({ ...prev, error: t('repo.new_expansion_screen.id_required') }))
    if(!isValidID(payload.mnemonic)) return setState(prev => ({ ...prev, error: t('repo.new_expansion_screen.id_invalid') }))
    if(!isValidDate(fields.date)) return setState(prev => ({ ...prev, dateError: t('repo.new_expansion_screen.date_invalid') }))
    setState(prev => ({ ...prev, saving: true }))
    GAService.recordUpsertEvent('Expansion', false)
    const sent = session.current
    const isCurrent = () => sent === session.current
    const handled = onCreate?.(payload, choice)
    if(handled) return Promise.resolve(handled).then(done => {
      if(!isCurrent()) return
      setState(prev => ({ ...prev, saving: false }))
      if(done) onClose()
    })
    APIService.new().overrideURL(getVersionEndpoint(version)).appendToUrl('expansions/').post(payload).then(response => {
      const ok = response?.status === 200 || response?.status === 201
      if(ok) onCreated?.(response?.data || payload)
      if(!isCurrent()) return
      setState(prev => ({ ...prev, saving: false }))
      if(ok) {
        setAlert?.({ severity: 'success', message: t('repo.new_expansion_screen.created') })
        onClose()
      } else if(!showRefusalNotice(response)) {
        setAlert?.({
          severity: 'error',
          message: get(response, '__all__')?.join('\n') || get(response, 'detail') || getMessages(response).join('\n') || t('common.generic_error'),
        })
      }
    })
  }

  const presetWords = name => ({
    label: t(`repo.new_expansion_screen.presets.${name}.label`, { expansion: baseName, ...UNESCAPED }),
    line: t(`repo.new_expansion_screen.presets.${name}.line`, { expansion: baseName, ...UNESCAPED }),
  })

  return (
    <Dialog
      open={Boolean(open)}
      onClose={onClose}
      fullScreen={isPhone}
      fullWidth
      maxWidth='sm'
      aria-labelledby='new-expansion-title'
      sx={{ '.MuiDialog-paper': { backgroundColor: 'surface.n92', borderRadius: isPhone ? 0 : '28px' } }}
    >
      <Box component='form' onSubmit={onSubmit} data-testid='new-expansion' sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%' }}>
        <Stack direction='row' sx={{ alignItems: 'flex-start', gap: 1, px: { xs: 2, sm: 3 }, pt: { xs: 2, sm: 3 } }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography component='h2' id='new-expansion-title' sx={{ fontSize: '22px', fontWeight: 700, color: 'surface.dark', lineHeight: 1.3 }}>
              {t('repo.new_expansion_screen.title')}
            </Typography>
            <Typography sx={{ fontSize: '14px', color: 'surface.contrastText', mt: 0.25 }}>
              {line || t('repo.new_expansion_screen.line', { version: versionLabel || version?.version || version?.id || '', ...UNESCAPED })}
            </Typography>
          </Box>
          <CloseIconButton aria-label={t('common.close')} onClick={onClose} sx={{ color: 'secondary.main', mt: -0.5, mr: -1, fontSize: '22px' }} />
        </Stack>

        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: { xs: 2, sm: 3 }, pt: 2, pb: 1 }}>
          <Typography component='h3' sx={sectionSx}>{t('repo.new_expansion_screen.start_from')}</Typography>
          {/* the expansion a preset starts from, named here so the presets needn't repeat it */}
          {base && expansions.some(item => item.url === base.url) && (
            <TextField
              select
              size='small'
              label={t('repo.new_expansion_screen.base')}
              value={base?.url || ''}
              onChange={event => choosePreset(preset, expansions.find(item => item.url === event.target.value) || null)}
              sx={{ ...fieldSx, mt: 1, mb: 0.5, minWidth: 220, maxWidth: '100%' }}
              slotProps={{ htmlInput: { id: 'new-expansion-base' } }}
            >
              {expansions.map(item => (
                <MenuItem key={item.url} value={item.url}>
                  {item.default ? t('repo.new_expansion_screen.base_default', { expansion: item.mnemonic, ...UNESCAPED }) : item.mnemonic}
                </MenuItem>
              ))}
            </TextField>
          )}
          <RadioGroup value={preset} onChange={event => choosePreset(event.target.value)} sx={{ mt: 0.5 }}>
            {presets.map(name => {
              const words = presetWords(name)
              return (
                <FormControlLabel
                  key={name}
                  value={name}
                  data-preset={name}
                  control={<Radio size='small' sx={{ pt: '6px' }} />}
                  sx={{ alignItems: 'flex-start', m: 0, mb: 0.75 }}
                  label={
                    <Box sx={{ pt: '6px' }}>
                      <Typography component='span' sx={{ display: 'block', fontSize: '14px', fontWeight: 600, color: 'surface.dark', lineHeight: 1.35 }}>
                        {words.label}
                        {name === preset && changed && (
                          <Typography component='span' sx={{ fontSize: '12px', fontWeight: 400, color: 'secondary.main', ml: 0.75 }}>
                            {t('repo.new_expansion_screen.changed')}
                          </Typography>
                        )}
                      </Typography>
                      <Typography component='span' sx={{ display: 'block', fontSize: '12px', color: 'surface.contrastText', lineHeight: 1.4 }}>
                        {words.line}
                      </Typography>
                    </Box>
                  }
                />
              )
            })}
          </RadioGroup>

          <Typography component='h3' sx={{ ...sectionSx, mt: 1.5, mb: 1.5 }}>{t('repo.new_expansion_screen.parameters_title')}</Typography>
          <Stack spacing={2}>
            <TextField
              id='new-expansion-id'
              required
              size='small'
              label={t('repo.new_expansion_screen.id_label')}
              value={mnemonic}
              error={Boolean(error)}
              helperText={error || t('repo.new_expansion_screen.id_help')}
              onChange={event => setState(prev => ({ ...prev, mnemonic: event.target.value, mnemonicTouched: true, error: null }))}
              fullWidth
              sx={fieldSx}
              slotProps={{ htmlInput: { spellCheck: false } }}
            />
            <ParameterField name={SYSTEM_VERSION} value={fields[SYSTEM_VERSION]} onChange={setField} rows={2} />
            <FormControlLabel
              sx={{ m: 0, alignItems: 'flex-start' }}
              control={<Checkbox size='small' checked={Boolean(fields.activeOnly)} onChange={event => setField('activeOnly', event.target.checked)} sx={{ pt: '4px' }} />}
              label={
                <Box sx={{ pt: '4px' }}>
                  <Typography component='span' sx={{ display: 'block', fontSize: '14px', color: 'surface.dark' }}>
                    {t('repo.new_expansion_screen.parameters.activeOnly.label')}
                  </Typography>
                  <Typography component='span' sx={{ display: 'block', fontSize: '12px', color: 'surface.contrastText' }}>
                    {t('repo.new_expansion_screen.parameters.activeOnly.help')}
                  </Typography>
                </Box>
              }
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
              <ParameterField name='filter' value={fields.filter} onChange={setField} />
              <ParameterField name='date' value={fields.date} onChange={setField} error={dateError} />
            </Box>
            <ParameterField name='exclude-system' value={fields['exclude-system']} onChange={setField} rows={2} />
            <TextField
              id='new-expansion-canonical-url'
              size='small'
              label={t('repo.new_expansion_screen.canonical_url')}
              value={canonicalURL}
              onChange={event => setState(prev => ({ ...prev, canonicalURL: event.target.value, canonicalTouched: true }))}
              fullWidth
              sx={fieldSx}
            />
          </Stack>
          <Typography component='h3' sx={{ ...sectionSx, mt: 2 }}>{t('repo.new_expansion_screen.sent_title')}</Typography>
          <Box
            component='pre'
            data-testid='new-expansion-sent'
            sx={{
              m: 0, p: 1.25, borderRadius: '8px', backgroundColor: 'surface.n96', fontSize: '12px', lineHeight: 1.45,
              fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: 'surface.dark',
            }}
          >
            {JSON.stringify(getCreatePayload({ mnemonic, canonicalURL, fields, hidden, preset, base }), null, 2)}
          </Box>
          {/* what the caller adds to the request, when it does (a new expansion for newer releases) */}
          {getSentNote?.(choice) && (
            <Typography sx={{ fontSize: '12px', color: 'surface.contrastText', mt: 0.75 }}>{getSentNote(choice)}</Typography>
          )}
        </Box>

        <Box sx={{ px: { xs: 2, sm: 3 }, pt: 1.5, pb: { xs: 2, sm: 3 }, borderTop: isPhone ? '1px solid' : 0, borderColor: 'surface.nv80' }}>
          {waitReason && !createLock && (
            <Typography sx={{ fontSize: '12px', color: 'secondary.main', textAlign: 'right', mb: 0.75 }}>{waitReason}</Typography>
          )}
          <Stack direction='row' spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button onClick={onClose} sx={{ textTransform: 'none' }}>{t('common.cancel')}</Button>
            <LockTooltip title={createLock} placement='top' display='inline-block'>
              <Button
                type='submit'
                variant='contained'
                disabled={disabled}
                endIcon={createLock ? <LockIcon fontSize='inherit' /> : undefined}
                sx={{ textTransform: 'none' }}
              >
                {submitLabel || t('repo.new_expansion_screen.create')}
              </Button>
            </LockTooltip>
          </Stack>
        </Box>
      </Box>
    </Dialog>
  )
}

export default NewExpansion
