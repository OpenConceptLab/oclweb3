import React from 'react'
import { useHistory, useParams } from 'react-router-dom'
import { Trans, useTranslation } from 'react-i18next';

import Paper from '@mui/material/Paper'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import map from 'lodash/map'
import fromPairs from 'lodash/fromPairs'
import forEach from 'lodash/forEach'
import snakeCase from 'lodash/snakeCase'
import compact from 'lodash/compact'
import flatten from 'lodash/flatten'
import values from 'lodash/values'
import isArray from 'lodash/isArray'
import keys from 'lodash/keys'
import get from 'lodash/get'
import isEqual from 'lodash/isEqual'
import cloneDeep from 'lodash/cloneDeep'

import APIService from '../../services/APIService'
import GAService from '../../services/GAService'
import { WHITE } from '../../common/colors'
import { currentUserHasAccess, getErrorDetail, isAdminUser, refreshCurrentUserCache } from '../../common/utils'
import { ROLE_ADMIN } from '../../common/orgRoles'
import { OperationsContext } from '../app/LayoutContext';
import Button from '../common/Button'
import RTEditor from '../common/RTEditor'
import CustomAttributesForm from '../common/CustomAttributesForm'
import HeaderLogo from '../common/HeaderLogo'
import { showRefusalNotice } from '../common/LimitNotice'
import { getLocks, isEntryPointLocked } from '../common/limitNoticePayload'
import { useResourceNoticeLookup } from '../common/useNotices'

import RepoCreateFormHeader from '../repos/RepoCreateFormHeader'
import OrgIcon from './OrgIcon'
import OrgCreateNameAndDescription from './OrgCreateNameAndDescription'
import OrgBannerField from './OrgBannerField'

const ORG_DOCS_LINK = 'https://docs.openconceptlab.org/en/latest/oclapi/apireference/orgs.html'

const FormSection = ({children, sx}) => (
  <Box
    sx={{ padding: '24px', flexGrow: 1, bgcolor: 'background.paper', display: 'flex', width: 900, maxWidth: '100%', borderRadius: '10px', backgroundColor: WHITE, margin: '0 auto', border: '1px solid', borderColor: 'surface.nv80', flexDirection: 'column', ...sx }}
  >
    {children}
  </Box>
)

const OrgCreate = () => {
  const { t } = useTranslation()
  const history = useHistory()
  const params = useParams()
  const baseModel = {publicAccess: 'View', extras: [{key: '', value: ''}]}
  const [model, setModel] = React.useState({...baseModel})
  const [org, setOrg] = React.useState(null)
  const [savedModel, setSavedModel] = React.useState(null) // what the organization has, as the form holds it
  const [validationErrors, setValidationErrors] = React.useState({})
  const [saving, setSaving] = React.useState(false)
  const isEdit = Boolean(params.org)

  const { notices, pending: noticesPending } = useResourceNoticeLookup(isEdit ? `/orgs/${params.org}/` : null)
  const bannerLockedBy = notices.find(notice => isEntryPointLocked(getLocks([notice]), 'uploadOrgBanner'))
  const savedBanner = org?.overview?.background?.image
  const banner = bannerLockedBy && model.banner?.base64 ? null : model.banner // a lock can come while the form is open
  const canEditBanner = isEdit && Boolean(org) && (isAdminUser() || org.user_role === ROLE_ADMIN) && !noticesPending && Boolean(savedBanner || !bannerLockedBy) // org stays set when the form goes from Edit to Create

  const { setAlert } = React.useContext(OperationsContext);

  const onChange = (id, value) => {
    setValidationErrors(prev => ({...prev, [id]: false}))
    setModel({...model, [id]: value?.id ? value?.id : value})
  }

  const onAddExtras = () => setModel({...model, extras: [...model.extras, {key: '', value: ''}]})

  const onChangeExtras = (index, field, value) => {
    const newExtras = [...model.extras];
    newExtras[index] = {...newExtras[index], [field]: value};
    onChange('extras', newExtras)
  }

  const extrasToAPIExtras = extras => fromPairs(extras.filter(ex => ex?.key).map(({ key, value }) => [key, value]))

  const apiExtrasToExtras = extras => map(extras, (value, key) => ({ key, value }))

  const isBlank = value => value === undefined || value === null || value === '' || (typeof value === 'string' && !value.trim()) || (isArray(value) && !value.length)

  const validateRequiredFields = () => {
    const errors = {}
    const requiredFields = [
      ...(!isEdit ? ['id'] : []),
      'name'
    ]
    requiredFields.forEach(field => {
      if(isBlank(model[field]))
        errors[field] = t('errors.mandatory_field')
    })
    setValidationErrors(errors)
    return !Object.keys(errors).length
  }

  const onSubmit = () => {
    if(!validateRequiredFields()) {
      setAlert({duration: 5000, message: t('errors.mandatory_field'), severity: 'error'})
      return
    }
    const sent = model
    const payload = toPayload(sent)
    GAService.recordUpsertEvent('Organization', isEdit)
    let service = getService()
    if(isEdit && savedModel && isEqual(payload, toPayload(savedModel)))
      service = Promise.resolve({status: 200, data: org}) // only the logo or the banner changed
    else
      service = isEdit ? service.put(payload) : service.post(payload)
    setSaving(true)
    service.then(response => {
      if([200, 201].includes(response.status)) {
        if(isEdit)
          setSavedModel(cloneDeep(sent)) // saving again after a refused banner doesn't send it again
        const successCallback = () => {
          const onSuccess = () => {
            setAlert({duration: 2000, message: isEdit ? t('org.success_update') : t('org.success_create'), severity: 'success'})
            history.push(response.data.url)
          }
          isEdit ? onSuccess() : refreshCurrentUserCache(onSuccess)
        }
        const onLogoSaved = () => saveBanner(response.data.url, successCallback)
        const logo = model?.logo
        return logo?.base64 && logo?.name ?
          APIService.new().overrideURL(response.data.url).appendToUrl('logo/').post(logo).then(logoResponse => {
            if(logoResponse?.status >= 200 && logoResponse?.status < 300)
              setModel(prev => prev.logo === logo ? {...prev, logo: null} : prev) // saving again doesn't send it again
            return onLogoSaved()
          }) :
          onLogoSaved()
      }
      else {
        let error = compact(flatten(values(response)))
        let field = get(keys(response), 0)
        if(isArray(error) && error[0] && field)
          error = error[0]
        setAlert({duration: 10000, message: `${response.status || field || "Error"}: ${error || response.data?.error || response.data?.detail || (isEdit ? t("org.error_update") : t("org.error_create"))}`, severity: 'error'})
      }
    }).finally(() => setSaving(false))
  }

  const toPayload = values => {
    const payload = {}
    forEach(values, (value, field) => {
      if('externalID' === field)
        field = 'external_id'
      else if('extras' === field)
        value = extrasToAPIExtras(values.extras)
      else if('auto' === field)
        value = extrasToAPIExtras(values.extras)
      else
        field = snakeCase(field)
      if(value)
        payload[field] = [true, false].includes(value) ? value : value || null
    })
    delete payload.logo
    delete payload.banner
    return payload
  }

  const saveBanner = (orgURL, onSuccess) => {
    if(!banner)
      return onSuccess()
    const service = APIService.new().overrideURL(orgURL).appendToUrl('banner/')
    const request = banner.base64 ? service.post(banner, null, {}, null, true) : service.delete(null, null, {}, null, true)
    return request.then(response => {
      if(response?.status >= 200 && response?.status < 300)
        onSuccess()
      else if(showRefusalNotice(response))
        setModel(prev => prev.banner === banner ? {...prev, banner: null} : prev) // the form shows the banner the organization still has
      else
        setAlert({duration: 10000, message: `${t('common.banner')}: ${getErrorDetail(response) || t('org.error_update')}`, severity: 'error'})
    })
  }

  const getService = () => {
    let service = APIService.orgs()
    if(isEdit)
      service = service.appendToUrl(`${params.org}/`)
    return service
  }

  const fetchOrg = () => {
    if(params.org)
      getService().get(null, null, {includeOverview: true}).then(response => {
        setOrg(response.data)
        setModelForEdit(response.data)
      })
  }

  const setModelForEdit = data => {
    data = data || org
    setValidationErrors({})
    const loaded = {id: data.id, name: data.name, description: data.description, website: data.website, company: data.company, location: data.location, text: data.text, extras: apiExtrasToExtras(data.extras)}
    setModel(loaded)
    setSavedModel(cloneDeep(loaded))
  }

  React.useEffect(() => {
    fetchOrg()
  }, [])

  return (
    <Paper component="div" className='col-xs-12' sx={{borderRadius: '10px', boxShadow: 'none', p: 2, backgroundColor: 'primary.99', height: 'calc(var(--app-height) - 100px)', overflow: 'auto'}}>
      <RepoCreateFormHeader
        isEdit={isEdit}
        icon={<OrgIcon strict noTooltip noLink sx={{color: 'primary.main'}} />}
        header={isEdit ? t('org.edit_org') : t('org.create_an_org')}
        repoTypeDescriptionNode={
          <Trans
            i18nKey='org.create_an_org_description'
            components={[<a key={ORG_DOCS_LINK} className='link' rel='noreferrer noopener' target='_blank' href={ORG_DOCS_LINK} />]}
          />
        }
      />
      <fieldset disabled={saving} style={{border: 0, padding: 0, margin: 0, minWidth: 0, width: '100%', clear: 'both'}}>
        <FormSection sx={{marginTop: '16px'}}>
          <OrgCreateNameAndDescription isEdit={isEdit} onChange={onChange} validationErrors={validationErrors} {...model} />
        </FormSection>
        <FormSection sx={{marginTop: '16px'}}>
          <div className='col-xs-12 padding-0' style={{marginBottom: '24px'}}>
            <Typography sx={{fontSize: '16px', fontWeight: 'bold'}}>
              {t('common.logo')}
            </Typography>
          </div>
          <div className='col-xs-12' style={{padding: '0', display: 'flex', alignItems: 'center'}}>
            <HeaderLogo
              isCircle
              style={{background: '#bdbdbd', height: '100px', width: '100px', borderRadius: '50%'}}
              title={t('org.upload_logo')}
              canEdit={!isEdit || currentUserHasAccess()}
              disabled={saving}
              logoURL={org?.logo_url}
              onUpload={(base64, name) => onChange('logo', {base64: base64, name: name})}
              defaultIcon={<OrgIcon noLink strict noTooltip sx={{color: WHITE}} logoClassName='user-img-medium' />}
            />
          </div>
        </FormSection>
        {
          canEditBanner &&
            <FormSection sx={{marginTop: '16px'}}>
              <div className='col-xs-12 padding-0' style={{marginBottom: '24px'}}>
                <Typography sx={{fontSize: '16px', fontWeight: 'bold'}}>
                  {t('common.banner')}
                </Typography>
              </div>
              <OrgBannerField
                image={banner ? banner.base64 : savedBanner}
                lockedBy={bannerLockedBy}
                disabled={saving}
                onUpload={base64 => onChange('banner', {base64})}
                onRemove={() => onChange('banner', savedBanner ? {removed: true} : null)}
              />
            </FormSection>
        }
        <FormSection sx={{marginTop: '16px'}}>
          <div className='col-xs-12 padding-0' style={{marginBottom: '24px'}}>
            <Typography sx={{fontSize: '16px', fontWeight: 'bold'}}>
              {t('common.about_page')}
            </Typography>
          </div>
          <RTEditor defaultValue={model.text || ''} onChange={value => onChange('text', value)} readOnly={saving} />
        </FormSection>
        <FormSection sx={{marginTop: '16px'}}>
          <div className='col-xs-12 padding-0'>
            <Typography sx={{fontSize: '16px', fontWeight: 'bold'}}>
              {t('common.custom_attributes')}
            </Typography>
          </div>
          <CustomAttributesForm extras={model.extras || []} onChange={onChangeExtras} onAdd={onAddExtras} />
        </FormSection>
      </fieldset>
      <Box
        sx={{ flexGrow: 1, bgcolor: 'background.paper', display: 'flex', width: 900, maxWidth: '100%', borderRadius: '10px', backgroundColor: WHITE, margin: '0 auto', flexDirection: 'column' }}
      >
        <div className='col-xs-12 padding-0' style={{marginTop: '16px'}}>
          <Button onClick={onSubmit} disabled={saving} color='primary' label={isEdit ? t('common.update') : t('common.create')}/>
        </div>
      </Box>
    </Paper>
  )
}


export default OrgCreate
