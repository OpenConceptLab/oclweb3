import React from 'react'
import { useHistory, useParams, useLocation } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next';

import Paper from '@mui/material/Paper'
import Box from '@mui/material/Box'
import Tabs from '@mui/material/Tabs'
import Tab from '@mui/material/Tab'
import Typography from '@mui/material/Typography'
import ListItemText from '@mui/material/ListItemText'
import TextField from '@mui/material/TextField'
import CircularProgress from '@mui/material/CircularProgress'

import orderBy from 'lodash/orderBy'
import map from 'lodash/map'
import fromPairs from 'lodash/fromPairs'
import forEach from 'lodash/forEach'
import snakeCase from 'lodash/snakeCase'
import compact from 'lodash/compact'
import reject from 'lodash/reject'
import flatten from 'lodash/flatten'
import values from 'lodash/values'
import isArray from 'lodash/isArray'
import keys from 'lodash/keys'
import get from 'lodash/get'

import APIService from '../../services/APIService'
import GAService from '../../services/GAService'
import { WHITE, BLACK } from '../../common/colors'
import { SOURCE_TYPES, COLLECTION_TYPES, AUTO_ID_FIELDS } from '../../common/constants'
import { fetchRepoFromURL } from '../../common/utils'
import { fetchLocales } from '../concepts/utils'
import Button from '../common/Button'
import RTEditor from '../common/RTEditor'
import CustomAttributesForm from '../common/CustomAttributesForm'
import { jsonToString, stringToJSON, isValidJSONString } from '../common/JSONTextField'
import { OperationsContext } from '../app/LayoutContext';
import LimitNotice, { refreshNotices, takeRefusalNotice } from '../common/LimitNotice'
import { getNoticesLocking } from '../common/limitNoticePayload'
import { useResourceNoticeLookup } from '../common/useNotices'

import RepoCreateFormHeader from './RepoCreateFormHeader'
import RepoCreateNameDescription from './RepoCreateNameDescription'
import RepoCreateLanguages from './RepoCreateLanguages'
import RepoCreateAdditionalMetadata from './RepoCreateAdditionalMetadata'
import RepoCreatePublisher from './RepoCreatePublisher'
import RepoCreateHierarchy from './RepoCreateHierarchy'
import RepoCreateDisplay from './RepoCreateDisplay'
import RepoCreateIDAutoAssignment from './RepoCreateIDAutoAssignment'
import { isRepoSaved, parseRepoURL } from './utils'

const TabPanel = props => {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tab-panel"
      hidden={value !== index}
      id={`vertical-tab-panel-${index}`}
      aria-labelledby={`vertical-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ p: 3 }}>
          {children}
        </Box>
      )}
    </div>
  );
}

const FormSection = ({children, sx}) => (
  <Box
    sx={{ padding: '24px', flexGrow: 1, bgcolor: 'background.paper', display: 'flex', width: 900, borderRadius: '10px', backgroundColor: WHITE, margin: '0 auto', border: '1px solid', borderColor: 'surface.nv80', flexDirection: 'column', ...sx }}
  >
    {children}
  </Box>
)

const JSON_FIELDS = ['jurisdiction', 'identifier', 'contact', 'meta']

const RepoCreate = () => {
  const { t } = useTranslation()
  const history = useHistory()
  const params = useParams()
  const location = useLocation()
  const baseModel = {publicAccess: 'View', extras: [{key: '', value: ''}]}
  const [step, setStep] = React.useState(params.repo ? 1 : 0)
  const [tab, setTab] = React.useState(0)
  const [locales, setLocales] = React.useState([])
  const [ownerURL, setOwnerURL] = React.useState(params?.ownerType ? `/${params.ownerType}/${params.owner}/` : undefined)
  const [model, setModel] = React.useState({...baseModel})
  const [repo, setRepo] = React.useState(null)
  const [repoLoadError, setRepoLoadError] = React.useState(null)
  const [isCreatingFromOCLURL, setIsCreatingFromOCLURL] = React.useState(false)
  const [fromOCLURL, setFromOCLURL] = React.useState('')
  const [fromOCLURLError, setFromOCLURLError] = React.useState(false)
  const [isFetchingFromOCLURL, setIsFetchingFromOCLURL] = React.useState(false)
  const copyFromParam = new URLSearchParams(location.search).get('copyFrom')
  const copyFromApplied = React.useRef(false)
  const fromOCLURLParsed = React.useMemo(() => parseRepoURL(fromOCLURL), [fromOCLURL])
  const [validationErrors, setValidationErrors] = React.useState({})
  // A refusal that carries a notice is shown under the visibility field, where the way out is, instead of a
  // toast. It answers the owner and visibility that were submitted:
  // changing either clears it, and a refusal for a submission made before the change is ignored.
  const [visibilityNotice, setVisibilityNotice] = React.useState(null)
  const submission = React.useRef(0)
  const isEdit = Boolean(params.repo)
  const canonicalURLEdited = React.useRef(false)

  const { setAlert } = React.useContext(OperationsContext);
  const { notices } = useResourceNoticeLookup(isEdit && repo?.url ? repo.url : null)
  const formNotices = getNoticesLocking(notices, 'editRepo')

  const TABS = [
    {
      index: 0,
      id: 'source',
      label: t('repo.source'),
      description: t('repo.create_source_subtext'),
      content: {
        description: t('repo.create_source_description'),
        fields: [
          {'id': 'contentType', required: false, label: t('repo.content_type'), type: 'text'},
          {'id': 'caseSensitive', required: true, label: t('repo.case_sensitive'), type: 'boolean'},
          {'id': 'compositional', required: true, label: t('repo.compositional'), type: 'boolean'},
          {'id': 'versionNeeded', required: true, label: t('repo.version_needed'), type: 'boolean'},
        ]
      },
      hierarchy: true,
      autoAssignIDs: true,
      types: orderBy(map(SOURCE_TYPES, t => ({id: t, name: t})), 'name')
    },
    {
      index: 1,
      id: 'collection',
      label: t('repo.collection'),
      description: t('repo.create_collection_subtext'),
      content: {
        description: t('repo.create_collection_description'),
        fields: [
          {'id': 'immutable', required: true, label: t('repo.immutable'), type: 'boolean'},
          {'id': 'lockedDate', required: false, label: t('repo.locked_date'), type: 'date'},
          {'id': 'autoexpandHEAD', required: true, label: t('repo.autoexpand_head'), type: 'boolean'},
        ]
      },
      types: orderBy(map(COLLECTION_TYPES, t => ({id: t, name: t})), 'name')
    },
    {
      index: 2,
      id: 'code_system',
      label: t('repo.code_system'),
      description: t('repo.create_code_system_subtext'),
      content: {
        description: t('repo.create_code_system_description'),
        fields: []
      },
      disabled: true
    },
    {
      index: 3,
      id: 'value_set',
      label: t('repo.valueset'),
      description: t('repo.create_valueset_subtext'),
      content: {
        description: t('repo.create_value_set_description'),
        fields: []
      },
      disabled: true
    },
    {
      index: 4,
      id: 'concept_map',
      label: t('repo.concept_map'),
      description: t('repo.create_concept_map_subtext'),
      content: {
        description: t('repo.create_concept_map_description'),
        fields: []
      },
      disabled: true
    },
  ]

  const selectedTab = TABS.find(_tab => _tab.index === tab)

  const REPO_MORE_LINK = 'https://docs.openconceptlab.org/en/latest/oclapi/apireference/sources.html'

  const getRepoURL = () => model?.id ? ownerURL + selectedTab.id + 's' + '/' + model?.id + '/' : false

  const onOwnerChange = (event, item) => setOwnerURL(prev => item?.url || prev)

  const valueToId = value => value?.id || value?.locale || value

  const onChange = (id, value) => {
    setValidationErrors(prev => ({...prev, [id]: false}))
    setModel({...model, [id]: valueToId(value)})
  }

  React.useEffect(() => {
    submission.current += 1
    setVisibilityNotice(null)
  }, [ownerURL, model.publicAccess])

  const onCanonicalURLChange = value => {
    canonicalURLEdited.current = true
    onChange('canonicalURL', value)
  }

  React.useEffect(() => {
    if(!isEdit && !canonicalURLEdited.current && ownerURL) {
      const typeIds = ['source', 'collection', 'code_system', 'value_set', 'concept_map']
      const typeId = typeIds[tab]
      const repoURL = model?.id ? `${ownerURL}${typeId}s/${model.id}/` : ''
      setModel(prev => ({...prev, canonicalURL: repoURL ? `https://ns.openconceptlab.org${repoURL}` : ''}))
    }
  }, [model.id, ownerURL, tab])

  const onAddExtras = () => setModel({...model, extras: [...model.extras, {key: '', value: ''}]})

  const onChangeExtras = (index, field, value) => {
    const newExtras = [...model.extras];
    newExtras[index][field] = value;
    onChange('extras', newExtras)
  }

  const extrasToAPIExtras = () => fromPairs(model.extras.filter(ex => ex?.key).map(({ key, value }) => [key, value]))

  const apiExtrasToExtras = extras => isArray(extras) ? extras : map(extras, (value, key) => ({ key, value }))

  const isBlank = value => value === undefined || value === null || value === '' || (typeof value === 'string' && !value.trim()) || (isArray(value) && !value.length)

  const validateFields = () => {
    const errors = {}
    const requiredFields = [
      ...(!isEdit ? ['id'] : []),
      'name',
      'defaultLocale',
      ...(selectedTab?.types?.length ? ['type'] : [])
    ]
    requiredFields.forEach(field => {
      if(isBlank(model[field]))
        errors[field] = t('errors.mandatory_field')
    })
    JSON_FIELDS.forEach(field => {
      if(!isValidJSONString(model[field]))
        errors[field] = t('errors.invalid_json')
    })
    setValidationErrors(errors)
    return errors
  }

  const getNullableFields = () => [
    ...JSON_FIELDS,
    ...(selectedTab?.hierarchy ? ['hierarchyRootURL', 'hierarchyMeaning'] : []),
    ...(selectedTab?.autoAssignIDs ? AUTO_ID_FIELDS : []),
    ...(selectedTab?.id === 'collection' ? ['lockedDate'] : [])
  ]

  const onSubmit = () => {
    const errors = validateFields()
    if(Object.keys(errors).length) {
      const hasInvalidJSON = JSON_FIELDS.some(field => errors[field])
      setAlert({duration: 5000, message: hasInvalidJSON ? t('errors.invalid_json') : t('errors.mandatory_field'), severity: 'error'})
      return
    }
    const payload = {}
    const nullableFields = getNullableFields()
    forEach(model, (value, field) => {
      const modelField = field
      if('externalID' === field)
        field = 'external_id'
      else if('extras' === field)
        value = extrasToAPIExtras()
      else if('auto' === field)
        value = extrasToAPIExtras()
      else if('type' === field && value)
        field = selectedTab?.id + '_type'
      else
        field = snakeCase(field)
      if(JSON_FIELDS.includes(modelField))
        value = stringToJSON(value)
      if(typeof value === 'boolean' || value)
        payload[field] = value
      else if(nullableFields.includes(modelField))
        payload[field] = null
    })
    GAService.recordUpsertEvent(selectedTab.id === 'collection' ? 'Collection' : 'Source', isEdit)
    setVisibilityNotice(null)
    const submitted = ++submission.current
    let service = getService()
    service = isEdit ? service.put(payload) : service.post(payload)
    service.then(response => {
      if(isRepoSaved(response)) {
        // a new repository, or a change of visibility, can change which content is read-only. Any save can be one: what the
        // form was filled with may have changed elsewhere since.
        refreshNotices()
        setAlert({duration: 2000, message: isEdit ? t('repo.success_update') : t('repo.success_create'), severity: 'success'})
        history.push(response.data.url)
      }
      else {
        const notice = takeRefusalNotice(response)
        if(notice) {
          if(submitted === submission.current)
            setVisibilityNotice(notice)
          return
        }
        let error = compact(flatten(values(response)))
        let field = get(keys(response), 0)
        if(isArray(error) && error[0] && field)
          error = error[0]
        setAlert({duration: 10000, message: `${response.status || field || "Error"}: ${error || response.data?.error || response.data?.detail || (isEdit ? t("repo.error_update") : t("repo.error_create"))}`, severity: 'error'})
      }
    })
  }

  const getService = () => {
    let service = APIService.new().overrideURL(ownerURL)
    if(isEdit)
      service = service.appendToUrl(`${params.repoType}/${params.repo}/`)
    else
      service = service.appendToUrl(selectedTab.id + 's/')
    return service
  }

  const fetchRepo = () => {
    if(params.repo && ownerURL)
      getService().get().then(response => {
        if(response?.status !== 200 || !response.data) {
          setRepoLoadError(response?.detail || t('common.generic_error'))
          return
        }
        onStepChange(1)
        setRepo(response.data)
        setModelForEdit(response.data)
      })
  }

  const setModelForEdit = data => {
    data = data || repo
    setValidationErrors({})
    setModel({id: data.id, fullName: data.full_name, name: data.name, canonicalURL: data.canonical_url, description: data.description, defaultLocale: valueToId(data.default_locale), supportedLocales: data.supported_locales?.map ? data.supported_locales.map(valueToId) : data.supported_locales, type: data?.source_type || data?.collection_type, publicAccess: data.public_access, publisher: data.publisher, purpose: data.purpose, revisionDate: data.revision_date, customValidationSchema: data.custom_validation_schema, externalID: data.external_id, jurisdiction: jsonToString(data.jurisdiction), copyright: data.copyright, identifier: jsonToString(data.identifier), contact: jsonToString(data.contact), contentType: data.content_type, meta: jsonToString(data.meta), hierarchyRootURL: isEdit ? (data.hierarchy_root_url || '') : '', hierarchyMeaning: data.hierarchy_meaning || '', experimental: data.experimental, immutable: data.immutable, lockedDate: data.locked_date ? String(data.locked_date).slice(0, 10) : '', caseSensitive: data.case_sensitive, compositional: data.compositional, versionNeeded: data.version_needed, text: data.text, extras: apiExtrasToExtras(data.extras), website: data.website, autoexpandHEAD: data.autoexpand_head, autoidConceptMnemonic: data.autoid_concept_mnemonic, autoidConceptMnemonicStartFrom: data.autoid_concept_mnemonic_start_from, autoidConceptExternalID: data.autoid_concept_external_id, autoidConceptExternalIDStartFrom: data.autoid_concept_external_id_start_from, autoidConceptNameExternalID: data.autoid_concept_name_external_id, autoidConceptDescriptionExternalID: data.autoid_concept_description_external_id, autoidMappingMnemonic: data.autoid_mapping_mnemonic, autoidMappingMnemonicStartFrom: data.autoid_mapping_mnemonic_start_from, autoidMappingExternalID: data.autoid_mapping_external_id, autoidMappingExternalIDStartFrom: data.autoid_mapping_external_id_start_from})
  }

  React.useEffect(() => {
    setTab(() => TABS.find(_tab => _tab.id + 's' === params.repoType)?.index || 0)
    fetchRepo()
    fetchLocales(setLocales)
  }, [])

  React.useEffect(() => {
    if(isEdit) {
      setStep(1)
      return
    }
    if(!params.step || params.step === '0')
      setStep(0)
  }, [isEdit, params.step])

  const onStepChange = (newStep, resetFromOCLURL=true) => {
    if(resetFromOCLURL) {
      setIsFetchingFromOCLURL(false)
      setFromOCLURLError(false)
      setRepo({})
      setModel({...baseModel})
      setValidationErrors({})
      setIsCreatingFromOCLURL(false)
      canonicalURLEdited.current = false
    }
    const isOnStep1 = location.pathname.endsWith('/1/') || location.pathname.endsWith('/1')
    if(newStep == 1){
      if(!isEdit && selectedTab.id === 'collection' && !model.autoexpandHEAD)
        setModel(prev => ({...prev, autoexpandHEAD: true}))
      if(!isOnStep1 && !isEdit) {
        let pathname = location.pathname + '/1'
        history.push(pathname.replace('/1/1', '/').replace('//', '/'))
      }
    } else if(isOnStep1) {
      history.push(location.pathname.replace('/1', '').replace('//', '/'))
    }
    setStep(newStep)
  }

  const setTabForRepoType = repoType => setTab(TABS.find(_tab => _tab.id + 's' === repoType)?.index || 0)

  const fetchRepoFrom = parsed => {
    setFromOCLURLError(false)
    setIsFetchingFromOCLURL(true)
    fetchRepoFromURL(parsed).then(({ok, status, data}) => {
      setIsFetchingFromOCLURL(false)
      if(ok && data?.id) {
        setRepo(data)
        setModelForEdit({...data, extras: reject(apiExtrasToExtras(data.extras), {key: '__export_time'})})
        setTabForRepoType(parsed.repoType)
        onStepChange(1, false)
      }
      else
        setFromOCLURLError(data?.detail || data?.error || compact([status, t('common.error')]).join(': '))
    }).catch(error => {
      setIsFetchingFromOCLURL(false)
      setFromOCLURLError(error?.message || t('common.error'))
    })
  }

  const onFetchRepoFromURL = () => {
    if(fromOCLURLParsed)
      fetchRepoFrom(fromOCLURLParsed)
    else
      setFromOCLURLError(t('repo.invalid_repo_url'))
  }

  const onCreateFromURLToggle = () => {
    if(isCreatingFromOCLURL) {
      setFromOCLURL('')
      setFromOCLURLError(false)
      setIsFetchingFromOCLURL(false)
    }
    setIsCreatingFromOCLURL(!isCreatingFromOCLURL)
  }

  React.useEffect(() => {
    if(isEdit || !copyFromParam || copyFromApplied.current)
      return
    copyFromApplied.current = true
    setIsCreatingFromOCLURL(true)
    setFromOCLURL(copyFromParam)
    const parsed = parseRepoURL(copyFromParam)
    if(parsed) {
      setTabForRepoType(parsed.repoType)
      // The app's own links are to this server. Another server's address is filled in, for the person to fetch.
      if(!parsed.isExternal)
        fetchRepoFrom(parsed)
    }
    else
      setFromOCLURLError(t('repo.invalid_repo_url'))
  }, [isEdit, copyFromParam])

  return (
    <Paper component="div" className='col-xs-12' sx={{borderRadius: '10px', boxShadow: 'none', p: 2, backgroundColor: 'primary.99', height: 'calc(var(--app-height) - 100px)', overflow: 'auto'}}>
      {
        step === 1 &&
          <RepoCreateFormHeader
            isEdit={isEdit}
            repoTypeLabel={isEdit ? t('repo.edit_repo') : selectedTab.label}
            onBack={isEdit ? false : () => onStepChange(0)}
          />
      }
      {
        step === 0 &&
          <RepoCreateFormHeader
            repoTypeDescriptionNode={
              <Trans
                i18nKey='repo.create_a_repo_description'
                components={[<a key={REPO_MORE_LINK} className='link' rel='noreferrer noopener' target='_blank' href={REPO_MORE_LINK} />]}
              />
            }
          />
      }
      {
        step == 0 &&
          <Box
            sx={{ flexGrow: 1, bgcolor: 'background.paper', display: 'flex', width: 900, borderRadius: '10px', backgroundColor: WHITE, margin: '0 auto', border: '1px solid', borderColor: 'surface.nv80' }}
          >
            <Tabs
              orientation="vertical"
              variant="scrollable"
              value={tab}
              onChange={(event, value) => setTab(value)}
              sx={{
                minWidth: '325px',
                '.MuiTabs-indicator': {
                  display: 'none'
                }
              }}
            >
              {
                TABS.map(_tab => {
                  const isSelected = _tab.index === tab
                  return (
                    <Tab
                      disabled={_tab.disabled}
                      key={_tab.index}
                      label={
                        <ListItemText
                          primary={_tab.label}
                          secondary={_tab.description}
                          sx={{
                            textAlign: 'left',
                            '.MuiListItemText-primary': {fontSize: '14px', fontWeight: 'bold'},
                            '.MuiListItemText-secondary': {fontSize: '12px', color: 'secondary.60'}
                          }}
                        />
                      }
                      id={`vertical-tab-${_tab.index}`}
                      aria-controls={`vertical-tab-panel-${_tab.index}`}
                      sx={[{
                        width: '320px',
                        alignItems: 'flex-start',
                        borderColor: 'surface.nv80',
                        textTransform: 'none'
                      }, _tab.index === 4 ? {
                        borderBottom: '0'
                      } : {
                        borderBottom: '1px solid'
                      }, isSelected ? {
                        borderRight: '0'
                      } : {
                        borderRight: '1px solid'
                      }, isSelected ? {
                        color: `${BLACK} !important`
                      } : {
                        color: 'secondary.light'
                      }]}
                    />
                  );
                })
              }
            </Tabs>
            {
              TABS.map(_tab => (
                <TabPanel key={_tab.index} value={tab} index={_tab.index} style={{flex: 1, minWidth: 0}}>
                  <Typography sx={{color: 'secondary.40', fontSize: '14px'}}>
                    {_tab.content.description}
                  </Typography>
                  <Button sx={{margin: '24px 0', '.MuiChip-label': {fontWeight: 'bold'}}} label={t('common.create')} variant='outlined' color='primary' onClick={() => onStepChange(1)} />
                  <Button sx={{margin: '24px 8px', '.MuiChip-label': {fontWeight: 'bold'}}} label={t('repo.create_similar')} variant={isCreatingFromOCLURL ? 'contained' : 'outlined'} color='secondary' onClick={onCreateFromURLToggle} />
                  {
                    isCreatingFromOCLURL && step === 0 && !isEdit &&
                      <Typography sx={{color: 'secondary.40', fontSize: '13px', margin: '0 0 16px 0'}}>
                        {t('repo.create_similar_disclaimer')}
                      </Typography>
                  }
                  {
                    isCreatingFromOCLURL && step === 0 && !isEdit &&
                      <div className='col-xs-12 padding-0' style={{display: 'flex', alignItems: 'flex-start', gap: '10px'}}>
                        <TextField
                          autoFocus
                          fullWidth
                          required
                          size='small'
                          label={t('repo.ocl_repo_url')}
                          value={fromOCLURL || ''}
                          onChange={event => setFromOCLURL(event.target.value)}
                          error={Boolean(fromOCLURLError)}
                          helperText={fromOCLURLError || t('repo.ocl_repo_url_help', {example: `/orgs/MyOrg/${selectedTab.id}s/MyRepo/`, interpolation: {escapeValue: false}})}
                          sx={{flex: 1, minWidth: 0}}
                        />
                        <Button
                          disabled={isFetchingFromOCLURL || !fromOCLURLParsed}
                          sx={{flexShrink: 0, maxWidth: 'none', '.MuiChip-label': {fontWeight: 'bold', overflow: 'visible', textOverflow: 'clip'}}}
                          label={isFetchingFromOCLURL ? t('common.loading') : t('common.proceed')}
                          variant='outlined'
                          color='primary'
                          onClick={onFetchRepoFromURL}
                        />
                      </div>
                  }
                </TabPanel>
              ))
            }
          </Box>
      }
      {
        step === 1 && isEdit && !repo &&
          <FormSection sx={{alignItems: 'center'}}>
            {
              repoLoadError ?
                <Typography color='error'>{repoLoadError}</Typography> :
                <>
                  <CircularProgress size={28} />
                  <Typography sx={{marginTop: '8px'}}>{t('common.loading')}</Typography>
                </>
            }
          </FormSection>
      }
      {
        step === 1 && (!isEdit || repo) &&
          <>
            {
              formNotices.map((notice, index) => (
                <Box key={index} sx={{clear: 'both', width: 900, margin: '0 auto 16px'}}>
                  <LimitNotice size='inline' notice={notice} />
                </Box>
              ))
            }
            <FormSection>
              <RepoCreateNameDescription isEdit={isEdit} url={getRepoURL()} ownerURL={ownerURL} onOwnerChange={onOwnerChange} onChange={onChange} onCanonicalURLChange={onCanonicalURLChange} validationErrors={validationErrors} config={selectedTab.content} {...model} />
            </FormSection>
            <FormSection sx={{marginTop: '16px'}}>
              <RepoCreateLanguages isEdit={isEdit} locales={locales} onChange={onChange} validationErrors={validationErrors} config={selectedTab.content} {...model} />
            </FormSection>
            <FormSection sx={{marginTop: '16px'}}>
              <RepoCreateAdditionalMetadata isEdit={isEdit} typeLabel={t(`repo.${selectedTab.id}_type`)} types={selectedTab.types} onChange={onChange} validationErrors={validationErrors} config={selectedTab.content} visibilityNotice={visibilityNotice} {...model} />
            </FormSection>
            <FormSection sx={{marginTop: '16px'}}>
              <RepoCreatePublisher isEdit={isEdit} onChange={onChange} validationErrors={validationErrors} config={selectedTab.content} {...model} />
            </FormSection>
            {
              selectedTab.hierarchy &&
                <FormSection sx={{marginTop: '16px'}}>
                  <RepoCreateHierarchy sourceURL={isEdit ? repo?.url : ''} onChange={onChange} hierarchyRootURL={model.hierarchyRootURL} hierarchyMeaning={model.hierarchyMeaning} />
                </FormSection>
            }
            <FormSection sx={{marginTop: '16px'}}>
              <RepoCreateDisplay isSource={Boolean(selectedTab.hierarchy)} meta={model.meta} hierarchyRootURL={model.hierarchyRootURL} onChange={onChange} />
            </FormSection>
            {
              selectedTab.autoAssignIDs &&
                <FormSection sx={{marginTop: '16px'}}>
                  <RepoCreateIDAutoAssignment onChange={onChange} {...model} />
                </FormSection>
            }
            <FormSection sx={{marginTop: '16px'}}>
              <div className='col-xs-12 padding-0' style={{marginBottom: '24px'}}>
                <Typography sx={{fontSize: '16px', fontWeight: 'bold'}}>
                  {t('common.about_page')}
                </Typography>
              </div>
              <RTEditor defaultValue={model.text || ''} onChange={value => onChange('text', value)} />
            </FormSection>
            <FormSection sx={{marginTop: '16px'}}>
              <div className='col-xs-12 padding-0'>
                <Typography sx={{fontSize: '16px', fontWeight: 'bold'}}>
                  {t('common.custom_attributes')}
                </Typography>
        </div>
        <CustomAttributesForm extras={model.extras || []} onChange={onChangeExtras} onAdd={onAddExtras} />
            </FormSection>
            <Box
              sx={{ flexGrow: 1, bgcolor: 'background.paper', display: 'flex', width: 900, borderRadius: '10px', backgroundColor: WHITE, margin: '0 auto', flexDirection: 'column' }}
            >

        <div className='col-xs-12 padding-0' style={{marginTop: '16px'}}>
          <Button onClick={onSubmit} color='primary' label={isEdit ? t('common.update') : t('common.create')}/>
              </div>
            </Box>
          </>
      }
    </Paper>
  );
}


export default RepoCreate
