import React from 'react'
import { useTranslation } from 'react-i18next'
import { TableVirtuoso } from 'react-virtuoso'
import TableContainer from '@mui/material/TableContainer'
import Table from '@mui/material/Table'
import TableHead from '@mui/material/TableHead'
import TableBody from '@mui/material/TableBody'
import TableRow from '@mui/material/TableRow'
import TableCell from '@mui/material/TableCell'
import Button from '@mui/material/Button'
import Skeleton from '@mui/material/Skeleton'
import IconButton from '@mui/material/IconButton'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'

import DownIcon from '@mui/icons-material/KeyboardArrowDown';
import UpIcon from '@mui/icons-material/KeyboardArrowUp';
import DiffIcon from '@mui/icons-material/Difference';

import get from 'lodash/get'
import forEach from 'lodash/forEach'
import startCase from 'lodash/startCase'
import map from 'lodash/map'
import keys from 'lodash/keys'
import without from 'lodash/without'

import APIService from '../../services/APIService'
import GAService from '../../services/GAService'
import { COLORS } from '../../common/colors'
import { isLoggedIn } from '../../common/utils'

import Error401 from '../errors/Error401';
import DiffFilterList from './DiffFilterList';
import { getBaseURLs, getViewURL, getCompareURL, getSourceLabel } from './comparisonLinks'
import { Repo } from '../mappings/FromAndTargetSource'
import ConceptIcon from '../concepts/ConceptIcon'

export const diffOrder = ['new', 'changed_retired', 'changed_unretired', 'changed_major', 'changed_minor', 'changed_mappings_only', 'removed']
const sections = {
  "new": {label: 'New', tooltip: 'Resources added in newer version'},
  changed_retired: {label: 'Retired', tooltip: 'Resources retired in newer version'},
  changed_unretired: {label: 'Unretired', tooltip: 'Resources unretired in newer version'},
  changed_major: {label: 'Major Change', tooltip: 'Resources with "smart checksum" change between versions'},
  changed_minor: {label: 'Minor Change', tooltip: 'Resources with "standard checksum" change between versions'},
  changed_mappings_only: {label: 'Mappings Changed', tooltip: 'Concepts whose only change is in their mappings'},
  removed: {label: "Removed", tooltip: 'Resource removed in newer version'},
}

const MAPPING_ONLY_CHANGE_LABELS = {
  new: 'Mappings Added',
  removed: 'Mappings Removed',
  changed_retired: 'Mappings Retired',
  changed_unretired: 'Mappings Unretired',
  changed_major: 'Mappings Changed (Major)',
  changed_minor: 'Mappings Changed (Minor)',
}

const getChangedMappingsOnlyLabel = mappingChangesKeys => (
  mappingChangesKeys.length === 1 ? MAPPING_ONLY_CHANGE_LABELS[mappingChangesKeys[0]] : null
) || sections.changed_mappings_only.label

// A row's type of change. New and removed rows say when the revision they show is retired.
export const getChangeLabel = (section, change, mappingChangesKeys = []) => {
  if(section === 'changed_mappings_only')
    return getChangedMappingsOnlyLabel(mappingChangesKeys)
  const label = sections[section]?.label || startCase(section)
  return change?.retired && ['new', 'removed'].includes(section) ? `${label} (retired)` : label
}

export const getFilters = (data, resource) => {
  let filters = {}
  forEach(get(data?.meta?.diff, resource), (count, field) => field !== 'changed_total' ? filters[field] = count : null)
  if(resource === 'concepts')
    filters.changed_mappings_only = keys(get(data, 'concepts.changed_mappings_only')).length
  return filters
}

export const getDefaultSelected = filters => diffOrder.find(field => get(filters, field) > 0)

export const hasNoChanges = filters => Object.values(filters).every(count => !count)

// An API that has no Unretired count counts an unretired code as new: show the filter only once a response counts it
export const getFieldOrder = filters =>
  'changed_unretired' in filters ? diffOrder : without(diffOrder, 'changed_unretired')

export const getMappingsUnderConcepts = (changelog, section) => {
  let items = []
  forEach(changelog?.concepts, (conceptChanges, conceptSection) => {
    forEach(conceptChanges, (conceptChange, conceptId) => {
      forEach(conceptChange?.mappings?.[section], mapping => {
        items.push({
          type: 'main',
          id: `${conceptSection}/${conceptId}/${mapping.source || ''}/${mapping.id}`,
          section,
          change: mapping,
          mappingChangesKeys: [],
          concept: conceptChange?.id || conceptId,
        })
      })
    })
  })
  return items
}

// The table's rows: each change of the selected sections, and the mappings of those expanded
export const getRows = (changelog, resource, selected, expanded) => {
  let items = []
  map(selected, section => {
    map(changelog?.[resource]?.[section], (change, id) => {
      const mappingChangesKeys = keys(change?.mappings || {})
      items.push({type: 'main', id, section, change, mappingChangesKeys})
      if(expanded?.includes(id) && mappingChangesKeys.length > 0)
        items.push({type: 'detail', id, section, change, mappingChangesKeys})
    })
    if(resource === 'mappings')
      items.push(...getMappingsUnderConcepts(changelog, section))
  })
  return items
}

const ROW_SKELETON_COUNT = 4

const RowSkeleton = () => (
  <TableRow>
    <TableCell><Skeleton variant="circular" width={20} height={20} /></TableCell>
    <TableCell><Skeleton variant="text" width={70} /></TableCell>
    <TableCell><Skeleton variant="text" width={180} /></TableCell>
    <TableCell><Skeleton variant="text" width={90} /></TableCell>
    <TableCell><Skeleton variant="text" width={70} /></TableCell>
  </TableRow>
)

const VirtuosoTableComponents = {
  Scroller: React.forwardRef((props, ref) => (
    <TableContainer {...props} ref={ref} sx={{overflow: 'auto'}} />
  )),
  Table: props => (
    <Table {...props} size='small' stickyHeader sx={{borderCollapse: 'separate'}} />
  ),
  TableHead: React.forwardRef((props, ref) => <TableHead {...props} ref={ref} />),
  TableRow,
  TableBody: React.forwardRef((props, ref) => <TableBody {...props} ref={ref} />),
}

const VersionResourcesComparison = ({version1, version2, resource, isCollection, expansion1, expansion2}) => {
  const { t } = useTranslation()
  const [response, setResponse] = React.useState(null)
  const [changelog, setChangelog] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [filters, setFilters] = React.useState({})
  const [selected, setSelected] = React.useState([])
  const [expanded, setExpanded] = React.useState([])

  const versionsMissing = !isCollection && (!version1?.version_url || !version2?.version_url)
  const expansionsMissing = isCollection && (!expansion1?.url || !expansion2?.url)
  const selectionIncomplete = versionsMissing || expansionsMissing
  const fetchedKeyRef = React.useRef(null)

  const fetchChangelog = () => {
    if(loading || selectionIncomplete || !isLoggedIn())
      return
    GAService.recordActionEvent('Version Changelog', 'changelog', `${version1?.id || version1?.version} -> ${version2?.id || version2?.version}`, {
      version1: version1?.version_url,
      version2: version2?.version_url,
      resource
    })
    setLoading(true)
    setResponse(null)
    setChangelog(false)
    setFilters({})
    setSelected([])
    setExpanded([])
    const request = isCollection ?
      APIService.collections().appendToUrl('expansions/$changelog/').post({expansion1: expansion1.url, expansion2: expansion2.url, verbosity: 3}) :
      APIService.sources().appendToUrl('$changelog/').post({version1: version1.version_url, version2: version2.version_url, verbosity: 3})
    request.then(res => {
      setResponse(res)
      if(!isAccepted(res) && res?.data?.meta) {
        setChangelog(res.data)
        const _filters = getFilters(res.data, resource)
        setFilters(_filters)
        let defaultSelected = getDefaultSelected(_filters)
        setSelected(defaultSelected ? [defaultSelected] : [])
      }
      setLoading(false)
    })
  }

  const isAccepted = res => [202, 409].includes(res?.status_code) || res?.data?.task || res?.detail === 'Already Queued'
  const hasNoDifferences = Boolean(changelog) && !loading && !isAccepted(response) && hasNoChanges(filters)

  React.useEffect(() => {
    if(selectionIncomplete) {
      fetchedKeyRef.current = null
      setChangelog(false)
      setFilters({})
      setSelected([])
      return
    }
    const key = [version1?.version_url, version2?.version_url, expansion1?.url, expansion2?.url, resource].join('|')
    if(fetchedKeyRef.current === key)
      return
    fetchedKeyRef.current = key
    fetchChangelog()
  }, [version1?.version_url, version2?.version_url, expansion1?.url, expansion2?.url, isCollection])

  const baseURLs = isCollection ?
    getBaseURLs(changelog, expansion1?.url, expansion2?.url) :
    getBaseURLs(changelog, version1?.version_url, version2?.version_url)

  const flatItems = React.useMemo(
    () => changelog && resource ? getRows(changelog, resource, selected, expanded) : [],
    [selected, changelog, expanded, resource]
  )

  const fixedHeaderContent = () => (
    <TableRow>
      <TableCell />
      <TableCell>
        <b>{t('common.id')}</b>
      </TableCell>
      <TableCell>
        <b>{t('common.name')}</b>
      </TableCell>
      <TableCell>
        <b>{t('common.type_of_change')}</b>
      </TableCell>
      <TableCell />
    </TableRow>
  )

  const itemContent = (_index, item) => {
    const { type, id, section, change, mappingChangesKeys, concept } = item

    if(type === 'detail') {
      return (
        <TableCell style={{ paddingBottom: 0, paddingTop: 0 }} colSpan={5}>
          <Box sx={{ margin: 1 }}>
            <Typography variant="h6" gutterBottom component="div" sx={{display: 'flex', alignItems: 'center'}}>
              <DiffIcon fontSize='inherit' sx={{marginRight: '8px'}} color='warning' />
              {t('mapping.mappings')}
            </Typography>
            <Table size="small" aria-label="purchases">
              <TableHead>
                <TableRow>
                  <TableCell>{t('common.id')}</TableCell>
                  <TableCell>{t('mapping.map_type')}</TableCell>
                  <TableCell>{t('mapping.target_source')}</TableCell>
                  <TableCell>{t('mapping.toConcept')}</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {
                  mappingChangesKeys.map(key => {
                    let mappings = change.mappings[key]
                    return map(mappings, mapping => {
                      return (
                        <TableRow key={(mapping.source || '') + mapping.id}>
                          <TableCell component="th" scope="row">
                            {mapping.id}
                          </TableCell>
                          <TableCell>{mapping.map_type}</TableCell>
                          <TableCell><Repo mapping={mapping} direction='to' present /></TableCell>
                          <TableCell>{mapping.to_concept}</TableCell>
                          <TableCell>{sections[key]?.label || startCase(key)}</TableCell>
                        </TableRow>
                      )
                    })
                  })
                }
              </TableBody>
            </Table>
          </Box>
        </TableCell>
      )
    }

    const isExpanded = expanded?.includes(id)
    const sourceLabel = getSourceLabel(change)
    const compareURL = ['changed_retired', 'changed_unretired', 'changed_major', 'changed_minor'].includes(section) &&
      getCompareURL(change, resource, ...baseURLs)
    return (
      <React.Fragment>
        <TableCell>
          {
            mappingChangesKeys.length > 0 &&
              <IconButton size='small' onClick={() => setExpanded(isExpanded ? without(expanded, id) : [...expanded, id])}>
                {isExpanded ? <UpIcon fontSize='inherit' /> : <DownIcon fontSize='inherit' />}
              </IconButton>
          }
        </TableCell>
        <TableCell>
          {change.id}
          {
            sourceLabel &&
              <Typography component='div' sx={{fontSize: '12px', color: 'secondary.main'}}>{sourceLabel}</Typography>
          }
          {
            concept &&
              <Typography component='div' sx={{fontSize: '12px', color: 'text.secondary'}}>{t('repo.mapping_listed_under_concept', {concept})}</Typography>
          }
        </TableCell>
        <TableCell>{change.display_name}</TableCell>
        <TableCell>
            {getChangeLabel(section, change, mappingChangesKeys)}
        </TableCell>
        <TableCell>
          <Button type='text' href={getViewURL(change, section, resource, ...baseURLs)} size='small' startIcon={<ConceptIcon selected noTooltip fontSize='inherit' />} target='_blank' sx={{textTransform: 'none'}}>
            View
          </Button>
          {
            compareURL &&
              <Button color='warning' type='text' href={compareURL} size='small' startIcon={<DiffIcon fontSize='inherit' />} target='_blank' sx={{textTransform: 'none', marginLeft: '12px'}}>
                Compare
              </Button>
          }
        </TableCell>
      </React.Fragment>
    )
  }

  // The API compares contents for signed-in people only
  if(!isLoggedIn())
    return (
      <div className='col-xs-12 padding-0' style={{height: 'calc(var(--app-height) - 270px)', overflow: 'auto'}}>
        <Error401 />
      </div>
    )

  if(versionsMissing) {
    return (
      <Box sx={{padding: '16px'}}>
        <Table size='small'>
          <TableHead>{fixedHeaderContent()}</TableHead>
          <TableBody>
            {Array.from({length: ROW_SKELETON_COUNT}).map((_, index) => <RowSkeleton key={index} />)}
          </TableBody>
        </Table>
      </Box>
    )
  }

  if(expansionsMissing) {
    return (
      <div className='col-xs-12 padding-0' style={{height: 'calc(var(--app-height) - 270px)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
        <Typography variant='body1' color='text.secondary'>
          {t('repo.select_expansions_to_compare')}
        </Typography>
      </div>
    )
  }

  return (
    <div className='col-xs-12 padding-0' style={{height: 'calc(var(--app-height) - 270px)'}}>
      <>
        <div className='col-xs-3 split' style={{width: '250px', padding: '0 8px', height: 'calc(var(--app-height) - 175px)', overflow: 'auto', borderRight: '0.3px solid', borderColor: COLORS.surface.n90}}>
          <DiffFilterList
            fieldOrder={getFieldOrder(filters)}
            filterDefinitions={sections}
            counts={filters}
            selected={selected}
            onChange={setSelected}
          />
        </div>
        <div className='col-xs-9 split' style={{width: 'calc(100% - 250px)', paddingRight: 0, paddingLeft: 0, float: 'right', height: '100%'}}>
          {
            (loading || isAccepted(response)) ?
              <Box sx={{position: 'relative', padding: '16px'}}>
                <Table size='small'>
                  <TableHead>{fixedHeaderContent()}</TableHead>
                  <TableBody>
                    {Array.from({length: ROW_SKELETON_COUNT}).map((_, index) => <RowSkeleton key={index} />)}
                  </TableBody>
                </Table>
                {
                  isAccepted(response) &&
                    <Box sx={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'}}>
                      <Typography variant='body1' color='text.secondary' sx={{textAlign: 'center', backgroundColor: 'background.paper', boxShadow: 2, borderRadius: 2, padding: '12px 20px'}}>
                        {t('repo.version_changelog_request_accepted')}
                      </Typography>
                    </Box>
                }
              </Box> :
            hasNoDifferences ?
              <div className='col-xs-12 padding-0' style={{height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
                <Typography variant='body1' color='text.secondary'>
                  {t('repo.no_content_differences')}
                </Typography>
              </div> :
            <TableVirtuoso
              style={{height: 'calc(var(--app-height) - 320px)'}}
              data={flatItems}
              components={VirtuosoTableComponents}
              fixedHeaderContent={fixedHeaderContent}
              itemContent={itemContent}
              computeItemKey={(_index, item) => `${item.section}-${item.id}-${item.type}`}
            />
          }
        </div>
      </>
    </div>
  )

}

export default VersionResourcesComparison;
