import React from 'react';
import { withTranslation } from 'react-i18next';
import moment from 'moment';

import { TextField, FormControlLabel, Checkbox, Autocomplete, DialogContent, RadioGroup, Radio, Typography, MenuItem, Alert } from '@mui/material';
import { set, get, startCase, isBoolean, isObject, values, map } from 'lodash';
import APIService from '../../services/APIService';
import GAService from '../../services/GAService';
import FormComponent from '../common/FormComponent'
import { OperationsContext } from '../app/LayoutContext';
import { showRefusalNotice } from '../common/LimitNotice'
import { LockTooltip } from '../common/NoticeLocks'
import {
  required, matchPattern
} from '../../common/validators';
import Button from '../common/Button'
import CloseIconButton from '../common/CloseIconButton';
import Dialog from '../common/Dialog'
import DialogTitle from '../common/DialogTitle'
import { ID_REGEX } from '../../common/constants'
import { isStaffUser } from '../../common/utils'
import {
  shouldAskForExpansion, shouldShowAutoexpand, getExpansionChoices, getDefaultExpansion, getExpansionPayload,
  getExpansionURLPayload, createWaitsForExpansion, waitsForToggles, getReferencesFromChoices, getReferencesFromPayload,
  collectAllPages, getPageItems
} from './versionExpansion'
import { isSemanticVersion, withSemanticSearch } from './semanticSearch'


class VersionForm extends FormComponent {
  static contextType = OperationsContext;

  constructor(props) {
    super(props);

    const mandatoryFieldStruct = this.getMandatoryFieldStruct()
    const fieldStruct = this.getFieldStruct()

    this.state = {
      fields: {
        id: {...mandatoryFieldStruct, validators: [required(), matchPattern(ID_REGEX)]},
        description: {...mandatoryFieldStruct},
        external_id: {...fieldStruct},
        released: {...fieldStruct, value: false},
        autoexpand: {...fieldStruct, value: true},
        expansion_url: {...fieldStruct},
        revision_date: {...fieldStruct},
        semantic: {...fieldStruct, value: isSemanticVersion(props.version)},
      },
      expansionDialog: false,
      expansion: null,
      referencesFrom: null, // an earlier version whose references the new one copies; null for HEAD's
      referencesFromChoices: [],
      referencesFromError: false, // the versions couldn't all be read: the field offers a retry
    }
  }

  componentDidMount() {
    if(this.props.edit && this.props.version)
      this.setFieldsForEdit()
    if(this.canChooseReferences())
      this.fetchReferencesFromChoices()
  }

  componentWillUnmount() {
    this.unmounted = true
  }

  setFieldsForEdit() {
    const { version } = this.props;
    const attrs = ['id', 'description', 'external_id', 'released', 'expansion_url', 'autoexpand']
    const newState = {...this.state}
    attrs.forEach(attr => set(newState.fields, `${attr}.value`, get(version, attr, '') || ''))
    if(version.revision_date)
      newState.fields.revision_date.value = moment(version.revision_date).format('YYYY-MM-DDTHH:mm')
    this.setState(newState);
  }

  onTextFieldChange = event => this.setFieldValue(event.target.id, event.target.value)

  onCheckboxChange = event => this.setFieldValue(event.target.name, event.target.checked)

  isCollectionVersion = () => (this.props.resource || this.props.resourceType) === 'collection'

  // A new collection version copies HEAD's references, or an earlier version's (`version` is HEAD here)
  canChooseReferences = () => !this.props.edit && this.isCollectionVersion()

  // A new source version's OCL Semantic Search, which staff choose and which starts as HEAD's (`version` is HEAD here).
  canChooseSemanticSearch = () => !this.props.edit && !this.isCollectionVersion() && isStaffUser()

  getExpansionArgs = () => ({
    edit: Boolean(this.props.edit),
    isCollection: this.isCollectionVersion(),
    lockToggle: Boolean(this.context?.toggles?.EXPANSION_LOCKED_REPO_VERSION_TOGGLE),
    headExpansionURL: this.props.version?.expansion_url,
    referencesFrom: this.state?.referencesFrom,
  })

  waitsForToggles = () => waitsForToggles({edit: Boolean(this.props.edit), isCollection: this.isCollectionVersion(), togglesLoaded: this.context?.togglesLoaded})

  // Why the Released box waits, or null: an edit's comes from the page (getReleaseWait); a new collection version that
  // builds an expansion waits for it (createWaitsForExpansion)
  getReleaseWait = () => {
    if(this.props.edit)
      return this.props.releaseWait || null
    const args = {...this.getExpansionArgs(), autoexpand: this.state.fields.autoexpand.value, expansion: this.state.expansion}
    return createWaitsForExpansion(args) ? this.props.t('repo.release_waits_for_expansion') : null
  }

  // The Released box, in the form and, with the lock toggle, beside the expansion choice, where "none" lets it be ticked
  renderReleased = () => {
    const releaseWait = this.getReleaseWait()
    return (
      <LockTooltip title={releaseWait} placement='top-start' display='inline-block'>
        <FormControlLabel
          control={<Checkbox checked={Boolean(this.state.fields.released.value) && !releaseWait} onChange={this.onCheckboxChange} name="released" />}
          label={this.props.t('common.release')}
          disabled={Boolean(releaseWait)}
        />
      </LockTooltip>
    )
  }

  onSubmit = event => {
    event.preventDefault();
    event.stopPropagation();
    if(this.waitsForToggles())
      return
    if(this.setAllFieldsErrors()) {
      if(shouldAskForExpansion(this.getExpansionArgs()))
        this.setState({expansionDialog: true, expansion: getDefaultExpansion(this.getExpansionArgs())})
      else
        this.submit()
    }
  }

  // The collection's other versions, every page, to copy references from in place of HEAD's. Verbose, for is_processing.
  fetchReferencesFromChoices = () => {
    const url = this.props.version?.url
    if(!url)
      return
    const limit = 100
    const getPage = page => APIService.new().overrideURL(url).appendToUrl('versions/').get(
      null, null, {verbose: true, limit, page}).then(getPageItems)
    this.setState({referencesFromError: false})
    collectAllPages(getPage, limit).then(versions => {
      if(!this.unmounted)
        this.setState({referencesFromChoices: getReferencesFromChoices(versions)})
    }).catch(() => {
      if(!this.unmounted)
        this.setState({referencesFromChoices: [], referencesFrom: null, referencesFromError: true})
    })
  }

  onReferencesFromChange = event => this.setState({
    referencesFrom: this.state.referencesFromChoices.find(version => version.id === event.target.value) || null
  })

  // Backing out of the expansion choice drops it, and with it a Released ticked beside "none"
  onExpansionDialogClose = () => {
    this.setFieldValue('released', false)
    this.setState({expansionDialog: false, expansion: null})
  }

  // The version whose references the new one copies, as the expansion choices name it: HEAD unless another is chosen
  getReferencesSource = () => this.state.referencesFrom?.id ?
    this.props.t('repo.version.expansion_dialog.source_version', {version: this.state.referencesFrom.id}) : 'HEAD'

  // Which references the new version copies. Only HEAD's when the collection has no other version to copy.
  renderReferences = () => {
    const { t } = this.props
    const { referencesFrom, referencesFromChoices, referencesFromError } = this.state
    if(referencesFromError)
      return (
        <Alert
          severity='warning'
          action={<Button size='small' label={t('common.try_again')} onClick={this.fetchReferencesFromChoices} />}
        >
          {t('repo.version.form.references.failed')}
        </Alert>
      )
    if(!referencesFromChoices.length)
      return null
    return (
      <TextField
        select
        fullWidth
        id='references_from'
        label={t('repo.version.form.references.label')}
        value={referencesFrom?.id || 'HEAD'}
        onChange={this.onReferencesFromChange}
        helperText={referencesFrom ? t('repo.version.form.references.helper_text_version', {version: referencesFrom.id}) : t('repo.version.form.references.helper_text')}
      >
        <MenuItem value='HEAD'>{t('repo.version.form.references.head')}</MenuItem>
        {
          map(referencesFromChoices, choice => (
            <MenuItem key={choice.id} value={choice.id}>
              {t(choice.released ? 'repo.version.form.references.released_version' : 'repo.version.form.references.version', {version: choice.id})}
            </MenuItem>
          ))
        }
      </TextField>
    )
  }

  onExpansionSubmit = () => {
    this.setState({expansionDialog: false})
    this.submit(this.state.expansion)
  }

  submit = expansion => {
    const { version, edit } = this.props
    if(version?.url) {
      const isCollectionVersion = this.isCollectionVersion()
      const payload = this.getValues()

      if(isBoolean(this.state.fields.released.value))
        payload.released = this.state.fields.released.value && !this.getReleaseWait()
      if(this.state.fields.revision_date.value)
        payload.revision_date = moment(payload.revision_date).utc().format('YYYY-MM-DD HH:mm:ss')
      else
        delete payload.revision_date

      if(isCollectionVersion) {
        payload.autoexpand = isBoolean(this.state.fields.autoexpand.value) ? this.state.fields.autoexpand.value : false
        payload.expansion_url = getExpansionURLPayload({edit, value: this.state.fields.expansion_url.value, version})
        if(payload.expansion_url === undefined)
          delete payload.expansion_url
        Object.assign(payload, getExpansionPayload(expansion))
        if(!edit)
          Object.assign(payload, getReferencesFromPayload(this.state.referencesFrom))
      } else {
        delete payload.autoexpand
        delete payload.expansion_url
      }

      delete payload.semantic
      if(this.canChooseSemanticSearch())
        payload.match_algorithms = withSemanticSearch(version.match_algorithms, Boolean(this.state.fields.semantic.value))

      const url = edit ? version.version_url : version.url
      GAService.recordUpsertEvent(isCollectionVersion ? 'Collection Version' : 'Source Version', edit)
      let service = APIService.new().overrideURL(url)
      service = edit ? service.put(payload) : service.appendToUrl('versions/').post(payload)
      service.then(response => this.handleSubmitResponse(response))
    }
  }

  handleSubmitResponse(response) {
    const { edit, reloadOnSuccess, onClose } = this.props
      const { setAlert } = this.context;
    if(response.status === 201 || response.status === 200) { // success
      setAlert({duration: 2000, message: edit ? this.props.t('repo.success_version_update') : this.props.t('repo.success_version_create'), severity: 'success'})
      onClose(true);
      if(reloadOnSuccess)
        setTimeout(() => window.location.reload(), 1000)
    } else if(!showRefusalNotice(response)) { // error, unless it carried a notice
      const genericError = get(response, '__all__')
      if(genericError) {
        setAlert({duration: 2000, message: genericError.join('<br />'), severity: 'error'})
      } else if(get(response, 'detail')) {
        setAlert({duration: 2000, message: response.detail, severity: 'error'})
      } else if (isObject(response)) {
        setAlert({duration: 2000, message: values(response).join('\n'), severity: 'error'})
      } else {
        setAlert({duration: 2000, message: edit ? this.props.t('repo.error_version_update') : this.props.t('repo.error_version_create'), severity: 'error'})
      }
    }
  }

  render() {
    const { fields } = this.state;
    const { onClose, edit, version, resourceType, resource, t } = this.props;
    const idLabel = fields.id.value ? fields.id.value : 'version-id';
    const resourceTypeLabel = t(`repo.${resourceType || resource}`, {defaultValue: startCase(resourceType || resource)})
    const versionLabel = `${version.short_code} [${idLabel}]`;
    const header = t(edit ? 'repo.version.form.edit_title' : 'repo.version.form.new_title', {resourceType: resourceTypeLabel, version: versionLabel});
    return (
      <div className='col-xs-12' style={{marginBottom: '30px'}}>
          <div className='col-xs-12 padding-0' style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px'}}>
          <h2>{header}</h2>
            <span>
              <CloseIconButton color='secondary' onClick={onClose} />
            </span>
          </div>
        <div className='col-xs-12 padding-0'>
          <form>
            {
              !edit &&
              <div className='col-xs-12 padding-0' style={{width: '100%', marginTop: '15px'}}>
                <TextField
                  error={Boolean(fields.id.errors[0])}
                  id="id"
                  label={t('repo.version.form.id.label')}
                  variant="outlined"
                  fullWidth
                  required
                  onChange={this.onTextFieldChange}
                  value={fields.id.value}
                  disabled={edit}
                  helperText={t('repo.version.form.id.helper_text')}
                />
              </div>
            }
            <div className='col-xs-12 padding-0' style={{width: '100%', marginTop: '15px'}}>
              <TextField
                error={Boolean(fields.description.errors[0])}
                id="description"
                label={t('common.description')}
                variant="outlined"
                fullWidth
                required
                onChange={this.onTextFieldChange}
                value={fields.description.value}
                multiline
                rows={3}
              />
            </div>
            <div className='col-xs-12 padding-0' style={{width: '100%', marginTop: '15px'}}>
              <TextField
                error={Boolean(fields.external_id.errors[0])}
                id="external_id"
                label={t('common.external_id')}
                variant="outlined"
                fullWidth
                onChange={this.onTextFieldChange}
                value={fields.external_id.value}
              />
            </div>
            <div className='col-xs-12 padding-0' style={{width: '100%', marginTop: '15px'}}>
              <TextField
                error={Boolean(fields.revision_date.errors[0])}
                id="revision_date"
                label={t('repo.revision_date')}
                variant="outlined"
                fullWidth
                onChange={this.onTextFieldChange}
                value={fields.revision_date.value || ''}
                type='datetime-local'
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </div>
            {
              this.canChooseReferences() && (this.state.referencesFromChoices.length > 0 || this.state.referencesFromError) &&
              <div className='col-xs-12 padding-0' style={{width: '100%', marginTop: '15px'}}>
                {this.renderReferences()}
              </div>
            }
            {
              resource === 'collection' && edit &&
              <div className='col-xs-12 padding-0' style={{width: '100%', marginTop: '15px'}}>
                <Autocomplete
                  disablePortal
                  id="expansion_url"
                  options={map(this.props.expansions, expansion => ({...expansion, label: `${expansion.mnemonic} (${expansion.url})`}))}
                  renderInput={params => <TextField {...params} label={t('repo.expansion_url')} />}
                  onChange={(event, value) => this.setFieldValue('expansion_url', get(value, 'url', ''))}
                  value={fields.expansion_url.value}
                  isOptionEqualToValue={(option, value) => value && option.url === value}
                />
              </div>
            }
            <div className='col-xs-12' style={{width: '100%', marginTop: '15px'}}>
              {this.renderReleased()}
            </div>
            {
              this.canChooseSemanticSearch() &&
              <div className='col-xs-12' style={{width: '100%', marginTop: '15px'}}>
                <FormControlLabel
                  control={<Checkbox checked={Boolean(fields.semantic.value)} onChange={this.onCheckboxChange} name="semantic" />}
                  label={t('repo.version.form.semantic_search')}
                />
              </div>
            }
            {
              resource === 'collection' && shouldShowAutoexpand(this.getExpansionArgs()) &&
              <div className='col-xs-12' style={{width: '100%', marginTop: '15px'}}>
                <FormControlLabel
                  control={<Checkbox checked={Boolean(fields.autoexpand.value)} onChange={this.onCheckboxChange} name="autoexpand" />}
                  label={t('repo.autoexpand')}
                  disabled={edit}
                />
              </div>
            }
            <div className='col-xs-12 padding-0' style={{marginTop: '16px'}}>
              <Button label={t('common.submit')} sx={{backgroundColor: 'surface.s90'}} onClick={this.onSubmit} disabled={this.waitsForToggles()} />
            </div>
          </form>
        </div>
        <Dialog open={this.state.expansionDialog} onClose={this.onExpansionDialogClose} fullWidth maxWidth='xs'>
          <DialogTitle>{t('repo.version.expansion_dialog.title', {version: fields.id.value})}</DialogTitle>
          <DialogContent sx={{padding: '16px 0 0 0 !important'}}>
            <Typography sx={{marginBottom: '16px'}}>{t('repo.version.expansion_dialog.intro')}</Typography>
            <RadioGroup value={this.state.expansion || ''} onChange={event => this.setState({expansion: event.target.value})}>
              {
                map(getExpansionChoices(this.getExpansionArgs()), choice => (
                  <FormControlLabel
                    key={choice}
                    value={choice}
                    control={<Radio />}
                    sx={{alignItems: 'flex-start', marginBottom: '8px', '& .MuiRadio-root': {paddingTop: '2px'}}}
                    label={
                      <span>
                        <Typography component='span' sx={{display: 'block'}}>{t(`repo.version.expansion_dialog.${choice}`, {source: this.getReferencesSource()})}</Typography>
                        <Typography component='span' variant='body2' sx={{display: 'block', color: 'text.secondary'}}>{t(`repo.version.expansion_dialog.${choice}_help`, {source: this.getReferencesSource()})}</Typography>
                      </span>
                    }
                  />
                ))
              }
            </RadioGroup>
            {this.renderReleased()}
            <div>
              <Button sx={{marginTop: '16px'}} color='primary' label={t('repo.version.expansion_dialog.submit')} onClick={this.onExpansionSubmit} />
            </div>
          </DialogContent>
        </Dialog>
      </div>
    )
  }
}

export default withTranslation()(VersionForm);
