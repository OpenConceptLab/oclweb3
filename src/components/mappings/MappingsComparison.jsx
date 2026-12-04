import React from 'react'
import { useTranslation } from 'react-i18next'
import Comparison from '../common/Comparison'
import { cloneDeep, get, isEmpty, includes, has } from 'lodash'
import { useLocation } from 'react-router-dom'
import APIService from '../../services/APIService';
import { formatDate, toObjectArray, toParentURI } from '../../common/utils';


const MappingsComparison = () => {
  const { t } = useTranslation()
  const location = useLocation()
  const attributeState = {show: true, type: 'text'}
  const attributes = {
    map_type: {...cloneDeep(attributeState), position: 1},
    external_id: {...cloneDeep(attributeState), position: 2},
    owner: {...cloneDeep(attributeState), type: 'textFormatted', position: 3},
    from_source_owner: {...cloneDeep(attributeState), type: 'textFormatted', position: 4},
    from_source_name: {...cloneDeep(attributeState), position: 5},
    to_source_url: {...cloneDeep(attributeState), position: 6},
    to_source_owner: {...cloneDeep(attributeState), type: 'textFormatted', position: 7},
    to_source_name: {...cloneDeep(attributeState), position: 8},
    from_concept_name: {...cloneDeep(attributeState), position: 9},
    from_concept_url: {...cloneDeep(attributeState), position: 10},
    to_concept_name: {...cloneDeep(attributeState), position: 11},
    to_concept_url: {...cloneDeep(attributeState), position: 12},
    extras: {...cloneDeep(attributeState), collapsed: true, type: 'list', position: 13},
    retired: {...cloneDeep(attributeState), type: 'bool', position: 14},
    sort_weight: {...cloneDeep(attributeState), type: 'text', position: 15},
    created_by: {...cloneDeep(attributeState), position: 16},
    updated_by: {...cloneDeep(attributeState), position: 17},
    created_on: {...cloneDeep(attributeState), type: 'date', position: 18},
    updated_on: {...cloneDeep(attributeState), type: 'date', position: 19},
  }

  const fetcher = (uri, attr, loadingAttr, state, callback, onNotFound) => {
    if(uri && attr && loadingAttr) {
      const { isVersion } = state;
      const isAnyVersion = isVersion || uri.split('/').length === 9;
      return APIService
        .new()
        .overrideURL(encodeURI(uri))
        .get(null, null, null, true)
        .then(response => {
          if(get(response, 'status') === 200) {
            const newState = {...state}
            newState[attr] = formatter(response.data)
            newState[loadingAttr] = false
            newState.isVersion = isAnyVersion
            newState.attributes = attributes
            if(isAnyVersion) {
              newState.attributes['is_latest_version'] = {...cloneDeep(attributeState), type: 'bool', position: 14}
              newState.attributes['update_comment'] = {...cloneDeep(attributeState), position: 15}
            }
            if(callback)
              callback(newState)
            return newState
          }
          if(onNotFound)
            onNotFound(get(response, 'response.status'))
        })
    }
  }

  const formatter = (mapping) => {
    mapping.originalExtras = mapping.extras
    mapping.extras = toObjectArray(mapping.extras)
    return mapping
  }

  const getAttributeValue = (mapping, attr, type) => {
    let value = get(mapping, attr)
    if (attr === 'extras')
      return JSON.stringify(value, undefined, 2)
    if (attr === 'from_concept_name')
      return value ||= get(mapping, 'from_concept_code')
    if (attr === 'to_concept_name')
      return value ||= get(mapping, 'to_concept_code')
    if(type === 'list') {
      if(isEmpty(value)) return '';
      else return value
    } else if(type === 'date') {
      if(attr === 'created_on')
        value ||= get(mapping, 'created_at')
      if(attr === 'updated_on')
        value ||= get(mapping, 'updated_at')
      return value ? formatDate(value) : '';
    } else if (type === 'textFormatted') {
      if(attr === 'owner')
        return `${mapping.owner_type}: ${mapping.owner}`
      if(attr === 'to_source_owner')
        return `${mapping.to_source_owner_type}: ${mapping.to_source_owner}`
      if(attr === 'from_source_owner')
        return `${mapping.from_source_owner_type}: ${mapping.from_source_owner}`
    } else if (type === 'bool') {
      return value ? 'True' : 'False'
    } else {
      if(includes(['created_by', 'updated_by'], attr))
        value ||= get(mapping, `version_${attr}`)
      if(attr === 'updated_by' && has(mapping, 'version_created_by'))
        value ||= mapping.version_created_by
      return value || '';
    }
  }

  const getHeaderSubAttributeValues = (mapping, isVersion) => {
    const attributes = [
      {
        name: `${t('repo.source')}:`,
        value: mapping.source,
        url: toParentURI(mapping.url)
      },
      {
        name: `${t('common.uid')}:`,
        value: mapping.id,
        url: null
      },
    ]
    if (isVersion) {
      attributes.push({
        name: `${t('common.version')}:`,
        value: mapping.version,
        url: null
      })
    }
    return attributes
  }

  return <Comparison
           fetcher={fetcher}
           search={location.search}
           notFoundMessage={t('errors.mapping_404')}
           getHeaderSubAttributeValues={getHeaderSubAttributeValues}
           getAttributeValue={getAttributeValue}
  />
}

export default MappingsComparison
