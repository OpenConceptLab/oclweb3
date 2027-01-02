import React from 'react'
import moment from 'moment'
import { useLocation, useHistory } from 'react-router-dom';
import ReactDiffViewer from 'react-diff-viewer'
import find from 'lodash/find'
import { useTranslation } from 'react-i18next';

import Paper from '@mui/material/Paper'
import Typography from '@mui/material/Typography'
import { toParentURI } from '../../common/utils';
import APIService from '../../services/APIService';
import LoaderDialog from '../common/LoaderDialog';
import Error40X from '../errors/Error40X'
import RepoHeader from './RepoHeader';
import CompareToolbar from './CompareToolbar';
import VersionStats from './VersionStats'
import VersionMeta from './VersionMeta'
import VersionResourcesComparison from './VersionResourcesComparison'
import { getVersionURL, isSameVersion } from './versionsTab.styles'
import { pickExpansion } from './releaseUpdates'
import { EXPANSIONS_QUERY } from './expansionReads'
import { fetchOwner } from './utils'

const VERSIONS_PAGE_SIZE = 10

// null when there's no such version, or the address isn't one of the API's
export const fetchVersion = (url, onNeedsAccount) =>
  APIService.new().overrideURL(url).get(null, null, {includeSummary: true, verbose: true}, true).then(response => {
    if(response?.response?.status === 401)
      onNeedsAccount?.()
    const data = response?.data || response?.response?.data
    return data?.id ? data : null
  })

const CompareVersions = () => {
  const location = useLocation()
  const history = useHistory()
  const { t } = useTranslation()

  const [loading, setLoading] = React.useState(false)
  const [status, setStatus] = React.useState(false)
  const [repo, setRepo] = React.useState(false)
  const [owner, setOwner] = React.useState(false)
  const [versions, setVersions] = React.useState(false)
  const [versionsLoading, setVersionsLoading] = React.useState(true)
  const [versionsHeaders, setVersionsHeaders] = React.useState(false)
  const [versionsPage, setVersionsPage] = React.useState(1)
  const [version1, setVersion1] = React.useState()
  const [version2, setVersion2] = React.useState()
  const [metric, setMetric] = React.useState(() => new URLSearchParams(location.search).get('metric') || 'stats')
  const [expansion1, setExpansion1] = React.useState(false)
  const [expansion2, setExpansion2] = React.useState(false)
  const [expansions1, setExpansions1] = React.useState([])
  const [expansions2, setExpansions2] = React.useState([])
  const [expansions1Loading, setExpansions1Loading] = React.useState(false)
  const [expansions2Loading, setExpansions2Loading] = React.useState(false)

  const isCollection = location.pathname.includes('/collections/')

  const isHeadVersion = version => (version?.version || version?.id) === 'HEAD'
  const getVersionURLKey = version => decodeURIComponent(version?.version_url || version?.url || '')

  const isNewerVersion = (a, b) => {
    const aIsHead = isHeadVersion(a)
    const bIsHead = isHeadVersion(b)
    if(aIsHead && !bIsHead)
      return true
    if(bIsHead && !aIsHead)
      return false
    return moment(a?.created_on).isAfter(b?.created_on)
  }

  const fetchMissingVersion = url => fetchVersion(url, () => setStatus(401)).then(data => {
    if(data && isHeadVersion(data) && data.id !== 'HEAD')
      data = {...data, id: 'HEAD', version_url: data.url || data.version_url}
    if(data)
      setVersions(prev => {
        const list = Array.isArray(prev) ? prev : []
        return find(list, version => getVersionURLKey(version) === getVersionURLKey(data)) ? list : [...list, data]
      })
    return data
  })

  const resolveVersion = (url, repoVersions, fallback) => {
    if(!url) return Promise.resolve(fallback)
    const found = repoVersions?.find(version => getVersionURLKey(version) === url)
    return found ? Promise.resolve(found) : fetchMissingVersion(url)
  }

  const setVersionsFromURL = repoVersions => {
    const queryParams = new URLSearchParams(location.search)
    const version1URL = queryParams.get('version1')
    const version2URL = queryParams.get('version2')
    const headVersion = find(repoVersions, isHeadVersion)

    Promise.all([
      resolveVersion(version1URL, repoVersions, headVersion),
      resolveVersion(version2URL, repoVersions, headVersion)
    ]).then(([_version1, _version2]) => {
      if(_version1?.id && _version2?.id && isNewerVersion(_version1, _version2)) {
        setVersion2(_version1)
        fetchVerboseSummary(_version1, setVersion2)
        setVersion1(_version2)
        fetchVerboseSummary(_version2, setVersion1)
      } else {
        setVersion2(_version2)
        fetchVerboseSummary(_version2, setVersion2)
        setVersion1(_version1)
        fetchVerboseSummary(_version1, setVersion1)
      }
    })
  }

  const getURL = () => (toParentURI(location.pathname) + '/').replace('//', '/')

  const fetchRepo = () => {
    setLoading(true)
    APIService.new().overrideURL(getURL()).get(null, null, {}, true).then(response => {
      setStatus(response?.status || response?.response.status)
      setLoading(false)
      const repoData = response?.data || response?.response?.data || {}
      setRepo(repoData)
      if(repoData.owner_url)
        fetchOwner(repoData).then(setOwner)
      fetchVersions(repoData)
    })
  }

  const fetchVersions = (headRepo, page=1, limit=VERSIONS_PAGE_SIZE, append=false) => {
    setVersionsLoading(true)
    APIService.new().overrideURL(getURL()).appendToUrl('versions/').get(null, null, {verbose:true, includeSummary: true, limit, page}).then(response => {
      const repoVersions = Array.isArray(response?.data) ? response.data : []
      let pageVersions = repoVersions
      if(page === 1) {
        const normalizedHead = headRepo?.id && !find(repoVersions, isHeadVersion) ? {
          ...headRepo,
          id: 'HEAD',
          version: 'HEAD',
          version_url: headRepo.url || headRepo.version_url
        } : null
        pageVersions = normalizedHead ? [normalizedHead, ...repoVersions] : repoVersions
      }
      setVersions(prev => append ? [...(Array.isArray(prev) ? prev : []), ...pageVersions] : pageVersions)
      setVersionsHeaders(response?.headers || {})
      setVersionsPage(page)
      setVersionsLoading(false)
      if(page === 1)
        setVersionsFromURL(pageVersions)
    })
  }

  const fetchMoreVersions = () => fetchVersions(null, versionsPage + 1, VERSIONS_PAGE_SIZE, true)
  const hasMoreVersions = Boolean(versionsHeaders?.next)

  React.useEffect(() => {
    fetchRepo()
  }, [location.pathname])


  const onMetricChange = newMetric => {
    setMetric(newMetric)
    const params = new URLSearchParams(location.search)
    if(newMetric === 'stats')
      params.delete('metric')
    else
      params.set('metric', newMetric)
    history.replace({pathname: location.pathname, search: params.toString()})
  }

  // a choice made on the page replaces the expansions a link picked
  const clearExpansionParams = () => {
    const params = new URLSearchParams(location.search)
    if(!params.has('expansion1') && !params.has('expansion2'))
      return
    params.delete('expansion1')
    params.delete('expansion2')
    history.replace({pathname: location.pathname, search: params.toString()})
  }

  const onExpansionChange = (expansionType, expansion) => {
    clearExpansionParams()
    if(expansionType === 'expansion1')
      setExpansion1(expansion)
    else
      setExpansion2(expansion)
  }

  const onVersionChange = (versionType, version) => {
    if(!versionType || !version?.id)
      return
    clearExpansionParams()
    if(versionType === 'version1'){
      setExpansion1(false)
      setVersion1(version)
      fetchVerboseSummary(version, setVersion1)
    }
    else if(versionType === 'version2') {
      setExpansion2(false)
      setVersion2(version)
      fetchVerboseSummary(version, setVersion2)
    }
  }

  const fetchVerboseSummary = (version, setter) => {
    if(version?.id)
      APIService.new().overrideURL(version.url + version.id + '/summary/').get(null, null, {verbose: true}).then(response => {
        setter({...version, summary: {...version.summary, ...response.data}})
      })
  }

  // expansion1 and expansion2 in the URL pick each side's expansion, e.g. two of one version
  const getPreferredExpansionURLs = side => {
    const queryParams = new URLSearchParams(location.search)
    const urls = [queryParams.get('expansion1'), queryParams.get('expansion2')]
    return side === 'expansion2' ? urls.reverse() : urls
  }

  const fetchExpansions = (version, setExpansions, setExpansion, setExpansionsLoading, side) => {
    setExpansions([])
    setExpansion(false)
    if(!isCollection || !version?.id) {
      setExpansionsLoading(false)
      return
    }
    setExpansionsLoading(true)
    // as the versions tab reads them, so an expansion a link names is among them
    APIService.new().overrideURL(getVersionURL(version)).appendToUrl('expansions/').get(null, null, EXPANSIONS_QUERY).then(response => {
      const list = Array.isArray(response?.data) ? response.data : []
      setExpansions(list)
      setExpansion(pickExpansion(list, getPreferredExpansionURLs(side), version?.expansion_url))
      setExpansionsLoading(false)
    })
  }

  React.useEffect(() => {
    fetchExpansions(version1, setExpansions1, setExpansion1, setExpansions1Loading, 'expansion1')
  }, [version1?.id, isCollection])

  React.useEffect(() => {
    fetchExpansions(version2, setExpansions2, setExpansion2, setExpansions2Loading, 'expansion2')
  }, [version2?.id, isCollection])

  React.useEffect(() => {
    if(isCollection && isSameVersion(version1, version2) && expansion1?.url && expansion2?.url === expansion1.url)
      setExpansion2(false)
  }, [isCollection, version1, version2, expansion1, expansion2])

  const versionNotFound = version1 === null || version2 === null
  const identicalSelection = isSameVersion(version1, version2) &&
    (!isCollection || Boolean(expansion1?.url && expansion2?.url && expansion1.url === expansion2.url))

  if(!loading && [401, 403, 404].includes(status))
    return <Error40X status={status} />

  return (
    <div className='col-xs-12 padding-0' style={{borderRadius: '8px'}}>
      <LoaderDialog open={loading} />
      <Paper component="div" className='col-xs-12 split padding-0' sx={{backgroundColor: 'info.contrastText', borderRadius: '10px', boxShadow: 'none', p: 0, border: 'solid 0.3px', borderColor: 'surface.n90'}}>
        {
          (repo?.id || loading) &&
            <React.Fragment>
              <RepoHeader repo={repo} owner={owner} versions={versions} hideActions />
            </React.Fragment>
        }
        <CompareToolbar
          version1={version1}
          version2={version2}
          versions={versions}
          versionsLoading={versionsLoading}
          hasMoreVersions={hasMoreVersions}
          onLoadMoreVersions={fetchMoreVersions}
          onVersionChange={onVersionChange}
          metric={metric}
          onMetricChange={onMetricChange}
          isCollection={isCollection}
          expansion1={expansion1}
          expansion2={expansion2}
          expansions1={expansions1}
          expansions2={expansions2}
          expansions1Loading={expansions1Loading}
          expansions2Loading={expansions2Loading}
          onExpansionChange={onExpansionChange}
        />
        {
          versionNotFound || identicalSelection ?
            <div className='col-xs-12 padding-0' style={{height: 'calc(var(--app-height) - 270px)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
              <Typography variant='body1' color='text.secondary'>
                {versionNotFound ? t('errors.version_404') : t(isCollection ? 'repo.select_different_version_or_expansion' : 'repo.select_different_version')}
              </Typography>
            </div> :
          <React.Fragment>
            {
              metric === 'stats' &&
                <VersionStats version1={version1} version2={version2} />
            }
            {
              metric === 'meta' &&
                <VersionMeta version1={version1} version2={version2} isCollection={isCollection} expansion1={expansion1} expansion2={expansion2} />
            }
            {
              metric === 'content' &&
                <VersionResourcesComparison version1={version1} version2={version2} isCollection={isCollection} expansion1={expansion1} expansion2={expansion2} resource='concepts' />
            }
            {
              metric === 'mappings' &&
                <VersionResourcesComparison version1={version1} version2={version2} isCollection={isCollection} expansion1={expansion1} expansion2={expansion2} resource='mappings' />
            }
            {
              metric === 'json' &&
                <div style={{height: 'calc(var(--app-height) - 270px)', overflow: 'auto', display: 'inline-block', width: '100%'}}>
                  <ReactDiffViewer
                    oldValue={JSON.stringify(isCollection && expansion1 ? {...version1, expansion: expansion1} : version1, undefined, 2)}
                    newValue={JSON.stringify(isCollection && expansion2 ? {...version2, expansion: expansion2} : version2, undefined, 2)}
                    compareMethod='diffSentences'
                    splitView={true}
                  />
                </div>
            }
          </React.Fragment>
        }
      </Paper>
    </div>
  )
}

export default CompareVersions
