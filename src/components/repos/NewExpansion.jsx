import React from 'react'
import {
  Box, Button, Checkbox, Dialog, FormControlLabel, IconButton, Link, MenuItem, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material'
import { InfoOutlined as InfoIcon, LockOutlined as LockIcon } from '@mui/icons-material'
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
  COPY, CUSTOM, NONE, PARAMETERS, SYSTEM_VERSION, getCreatePayload, getEntries, getPresetParameters, getSuggestedID, isValidDate, isValidID,
} from './newExpansionPresets'

// The New Expansion screen: where every "New Expansion…" leads (the versions tab's menus, a chip's news, a mark's
// action, and a new collection version that builds one). From the top: the expansion's ID; "Expansion Parameters" (with a
// link to FHIR's $expand page), as one of three: none, a copy of an existing expansion's parameters (chosen from a list of
// collection version and expansion pairs, HEAD's default first), or custom. A copy and custom show every parameter OCL's
// API accepts, one per line and under FHIR's names (newExpansionPresets.js); changing one after a copy leaves it a copy,
// and choosing custom after a copy keeps the values. A dialog on a desktop; the whole screen on a phone.
//   version: the collection version it's for, or null when that version doesn't exist yet (a new collection version);
//   versionLabel: its name, said in the screen's line;
//   expansions: this version's expansions, for an ID that's free; copyFrom: [{version, expansion}], the expansions a copy
//     can start from, HEAD's default first; start: {base, preset} it opens with;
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
const EXPAND_URL = 'https://hl7.org/fhir/valueset-operation-expand.html'
const UNESCAPED = { interpolation: { escapeValue: false } }

// every message of an error response, however deep the API nests it (parameters: {system-version: [...]})
const getMessages = value => (typeof value === 'string' ? [value] : Object.values(value || {}).flatMap(getMessages))

const getVersionEndpoint = version => {
  const versionURL = version?.version_url || version?.url || ''
  return version?.version === 'HEAD' ? `${dropVersion(versionURL)}HEAD/` : versionURL
}

const getStartState = ({ start, expansions, releases }) => {
  const base = start?.base || null
  const preset = base && start?.preset === COPY ? COPY : NONE
  const { fields, hidden } = getPresetParameters(preset, base)
  return {
    base, preset, fields, hidden, showSent: false,
    mnemonic: getSuggestedID({ preset, base, releases, expansions }), mnemonicTouched: false, error: null, saving: false,
  }
}

// one parameter on one line: its FHIR name at the left, its input at the right (the name above it on a phone)
const ParameterField = ({ parameter, value, onChange, error }) => {
  const { name, type } = parameter
  const id = `new-expansion-${name}`
  const isBoolean = type === 'boolean'
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: isBoolean ? 'auto 1fr' : '42% 1fr', sm: '200px 1fr' }, alignItems: 'center', columnGap: { xs: 1, sm: 1.5 }, minHeight: '28px' }}>
      <Typography component='label' htmlFor={id} sx={{ fontSize: { xs: '12px', sm: '13px' }, color: 'surface.dark', fontFamily: 'monospace', wordBreak: 'break-word', order: { xs: isBoolean ? 2 : 0, sm: 0 } }}>
        {name}
      </Typography>
      {type === 'boolean' ? (
        <Checkbox
          id={id}
          size='small'
          checked={Boolean(value)}
          onChange={event => onChange(name, event.target.checked)}
          sx={{ justifySelf: 'start', p: 0.25, ml: -0.25, order: { xs: 1, sm: 0 } }}
          slotProps={{ input: { 'data-parameter': name } }}
        />
      ) : (
        <TextField
          id={id}
          type={type === 'number' ? 'number' : 'text'}
          error={Boolean(error)}
          helperText={error}
          value={value}
          onChange={event => onChange(name, event.target.value)}
          fullWidth
          size='small'
          hiddenLabel
          sx={fieldSx}
          slotProps={{ htmlInput: { spellCheck: false, 'data-parameter': name, min: type === 'number' ? 0 : undefined, style: { paddingTop: 3, paddingBottom: 3, fontSize: 13 } } }}
        />
      )}
    </Box>
  )
}

const NewExpansion = ({
  open, onClose, version, versionLabel, line, expansions = [], copyFrom, start, releases = [], onCreate, getWait, getSentNote, submitLabel, onCreated,
}) => {
  const { t } = useTranslation()
  const { setAlert } = React.useContext(OperationsContext) || {}
  const isPhone = useMediaQuery(theme => theme.breakpoints.down('sm'))
  const [state, setState] = React.useState(() => getStartState({ start, expansions, releases }))
  const copyOptions = copyFrom || expansions.map(expansion => ({ version: versionLabel || '', expansion }))
  const { base, preset, fields, hidden, showSent, mnemonic, error, dateError, saving } = state
  // each opening is a session: a create answers only the session that sent it
  const session = React.useRef(0)

  // each time it opens, from where it was opened
  React.useEffect(() => {
    if(open) {
      session.current += 1
      setState(getStartState({ start, expansions, releases }))
    }
  }, [open])

  // Create follows the notices of the version it's for (HEAD's for HEAD): locked when they lock its expansions' edits,
  // and waiting until they're in. A version that doesn't exist yet has none.
  const noticesURL = version ? (version.version === 'HEAD' ? dropVersion(version.version_url || version.url || '') : version.version_url) : null
  const destination = useResourceNoticeLookup(open && noticesURL ? noticesURL : null)
  const createLock = useNoticeLocks(destination.notices)('editExpansions')

  // a preset fills the parameters, nothing more: the ID follows it until it's been typed. Custom keeps the values shown, and drops the copy's hidden pins (the user couldn't see or remove them)
  const choosePreset = (nextPreset, nextBase = base) => setState(prev => {
    if(nextPreset === CUSTOM) return { ...prev, preset: CUSTOM, base: null, hidden: {}, error: null }
    const from = nextPreset === COPY ? (nextBase || copyOptions[0]?.expansion || null) : null
    const next = getPresetParameters(from ? COPY : NONE, from)
    return {
      ...prev, base: from, preset: from ? COPY : NONE, fields: next.fields, hidden: next.hidden, dateError: null,
      mnemonic: prev.mnemonicTouched ? prev.mnemonic : getSuggestedID({ preset: from ? COPY : NONE, base: from, releases, expansions }),
      error: null,
    }
  })
  const setField = (name, value) => setState(prev => ({ ...prev, fields: { ...prev.fields, [name]: value }, ...(name === 'date' ? { dateError: null } : {}) }))
  // what the caller needs to know of the choice: where it starts, and whether it names repo versions
  const choice = { base, preset, pinned: getEntries(fields[SYSTEM_VERSION]).length > 0 }

  const waitReason = getWait?.(choice) || (destination.pending ? t('repo.new_expansion_screen.checking') : null)
  const disabled = saving || Boolean(waitReason) || Boolean(createLock)
  const sentNote = getSentNote?.(choice)

  const onSubmit = event => {
    event.preventDefault()
    event.stopPropagation()
    if(disabled) return
    const payload = getCreatePayload({ mnemonic, fields, hidden })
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
        <Stack direction='row' sx={{ alignItems: 'flex-start', gap: 1, px: { xs: 2, sm: 3 }, pt: { xs: 2, sm: 3 }, pb: 1.5, borderBottom: '1px solid', borderColor: 'surface.nv80' }}>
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
          <TextField
            id='new-expansion-id'
            required
            size='small'
            label={t('repo.new_expansion_screen.id_label')}
            value={mnemonic}
            error={Boolean(error)}
            helperText={error}
            onChange={event => setState(prev => ({ ...prev, mnemonic: event.target.value, mnemonicTouched: true, error: null }))}
            fullWidth
            sx={fieldSx}
            slotProps={{ htmlInput: { spellCheck: false } }}
          />

          <Stack direction='row' sx={{ alignItems: 'center', mt: 2 }}>
            <Typography component='h3' sx={{ ...sectionSx, mb: 0 }}>{t('repo.new_expansion_screen.parameters_title')}</Typography>
            <IconButton
              component={Link}
              href={EXPAND_URL}
              target='_blank'
              rel='noopener noreferrer'
              size='small'
              aria-label={t('repo.new_expansion_screen.parameters_info')}
              sx={{ color: 'secondary.main', ml: 0.25 }}
            >
              <InfoIcon fontSize='small' />
            </IconButton>
          </Stack>
          <RadioGroup value={preset} onChange={event => choosePreset(event.target.value)}>
            {[NONE, COPY, CUSTOM].filter(name => name !== COPY || copyOptions.length).map(name => (
              <FormControlLabel
                key={name}
                value={name}
                data-preset={name}
                control={<Radio size='small' sx={{ py: '4px' }} />}
                sx={{ m: 0 }}
                label={
                  <Typography component='span' sx={{ fontSize: '14px', color: 'surface.dark' }}>
                    {t(`repo.new_expansion_screen.presets.${name}.label`)}
                    {name === NONE && (
                      <Typography component='span' sx={{ display: 'block', fontSize: '12px', color: 'surface.contrastText', lineHeight: 1.4 }}>
                        {t('repo.new_expansion_screen.presets.none.line')}
                      </Typography>
                    )}
                  </Typography>
                }
              />
            ))}
          </RadioGroup>
          {preset === COPY && (
            <TextField
              select
              size='small'
              hiddenLabel
              value={base?.url || ''}
              onChange={event => choosePreset(COPY, copyOptions.find(item => item.expansion.url === event.target.value)?.expansion || null)}
              fullWidth
              sx={{ ...fieldSx, mt: 0.5, mb: 0.5 }}
              slotProps={{ htmlInput: { id: 'new-expansion-base', 'aria-label': t('repo.new_expansion_screen.base') }, select: { SelectDisplayProps: { style: { paddingTop: 3, paddingBottom: 3, fontSize: 13 } } } }}
            >
              {copyOptions.map(({ version: label, expansion: item }) => (
                <MenuItem key={item.url} value={item.url}>
                  {`${label} · ${item.default ? t('repo.new_expansion_screen.base_default', { expansion: item.mnemonic, ...UNESCAPED }) : item.mnemonic}`}
                </MenuItem>
              ))}
            </TextField>
          )}
          {preset !== NONE && (
            <Stack spacing={0.25} sx={{ mt: 1 }} data-testid='new-expansion-parameters'>
              {PARAMETERS.map(parameter => (
                <ParameterField
                  key={parameter.name}
                  parameter={parameter}
                  value={fields[parameter.name]}
                  onChange={setField}
                  error={parameter.name === 'date' ? dateError : null}
                />
              ))}
            </Stack>
          )}

          <Box component='button' type='button' onClick={() => setState(prev => ({ ...prev, showSent: !prev.showSent }))} aria-expanded={showSent}
            sx={{ ...sectionSx, mt: 2, mb: showSent ? 0.5 : 0, p: 0, border: 0, background: 'none', cursor: 'pointer', textAlign: 'left' }}>
            {`${showSent ? '▾' : '▸'} ${t('repo.new_expansion_screen.sent_title')}`}
          </Box>
          {showSent && (
            <Box
              component='pre'
              data-testid='new-expansion-sent'
              sx={{
                m: 0, p: 1.25, borderRadius: '8px', backgroundColor: 'surface.n96', fontSize: '12px', lineHeight: 1.45,
                fontFamily: 'monospace', whiteSpace: 'pre-wrap', wordBreak: 'break-all', color: 'surface.dark',
              }}
            >
              {JSON.stringify(getCreatePayload({ mnemonic, fields, hidden }), null, 2)}
            </Box>
          )}
          {/* what the caller adds to the request, when it does (a new expansion for newer releases) */}
          {sentNote && <Typography sx={{ fontSize: '12px', color: 'surface.contrastText', mt: 0.75 }}>{sentNote}</Typography>}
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
