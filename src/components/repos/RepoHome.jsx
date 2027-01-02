import React from 'react';
import { useLocation, useHistory } from 'react-router-dom';
import { useTranslation } from 'react-i18next'
import Paper from '@mui/material/Paper'
import useMediaQuery from '@mui/material/useMediaQuery'
import orderBy from 'lodash/orderBy'
import find from 'lodash/find'
import compact from 'lodash/compact'
import isNumber from 'lodash/isNumber'

import Button from '@mui/material/Button'
import AddIcon from '@mui/icons-material/Add'
import LockIcon from '@mui/icons-material/LockOutlined'
import APIService from '../../services/APIService';
import GAService from '../../services/GAService';
import ProcessingBanner from './ProcessingBanner';
import { useProcessingVersions } from '../../hooks/useProcessingState';
import useDefaultExpansionProcessing from '../../hooks/useDefaultExpansionProcessing';
import { PROCESSING_QUERY_PARAMS, isVersionProcessing } from './processingStages';
import { dropVersion, currentUserHasAccess } from '../../common/utils';
import { getStoredId } from '../../common/uri';
import { isOwnRepo, getOwnRepoWriteURL } from '../../common/ownAnswer';
import { parseRepoPath, buildRepoPath, buildRepoApiUrl, isSameRepoScope, hasResourcePanel, getSourceURI, withSourceURI, toHistoryPath, toScopedItemPath, RESOURCE_TABS } from '../../common/repoRoute';
import { WHITE } from '../../common/colors';

import { OperationsContext } from '../app/LayoutContext';
import CommonTabs from '../common/CommonTabs';
import useTabsFit from '../common/useTabsFit';
import Search from '../search/Search';
import useDefaultFiltersOpen from '../../hooks/useDefaultFiltersOpen';
import DeleteEntityDialog from '../common/DeleteEntityDialog'
import ConceptHome from '../concepts/ConceptHome';
import MappingHome from '../mappings/MappingHome';
import ConceptForm from '../concepts/ConceptForm';
import MappingForm from '../mappings/MappingForm';
import Error40X from '../errors/Error40X';
import RepoSummary from './RepoSummary'
import { hasCountedNewItem } from './summaryCounts'
import RepoAbout from './RepoAbout'
import { hasAboutContent } from './aboutSections'
import { getFallbackTab } from './tabFallback'
import VersionForm from './VersionForm'
import ReleaseVersion from './ReleaseVersion'
import RepoHeader from './RepoHeader';
import CollectionVersionsTab from './CollectionVersionsTab';
import SourceVersionsTab from './SourceVersionsTab';
import { getVersionChange } from './versionChange';
import { versionCacheKey, dropCachedHead } from './versionCache';
import { createRequestGuard } from '../common/limitNoticePayload';
import { isPanelReady } from './panelReady';
import { asksForVersion, getAskedVersion, getLoadProblem, getVersionNotShown, FAILED } from './loadProblem';
import RepoNotShown from './RepoNotShown';
import { getRouteLoad, createRouteLoads } from './routeLoad';
import { fetchOwner } from './utils';
import ReferenceHome from '../references/ReferenceHome'
import AddReferencesDialog from '../collections/AddReferencesDialog'
import ExpansionDropDown from './ExpansionDropDown';
import { getReleaseError, getReleaseWait } from './defaultExpansion';
import LimitNotice, { refreshNotices, showRefusalNotice } from '../common/LimitNotice';
import { getNoticeKey } from '../common/limitNoticePayload';
import { NoticeLocksProvider, LockTooltip, useNoticeLocks } from '../common/NoticeLocks';
import { refreshNoticesWhenTaskEnds, useResourceNotices } from '../common/useNotices';
import usePublishedHeight from '../common/usePublishedHeight';

const DEFAULT_VERSIONS_PAGE_SIZE = 10
const SUMMARY_RECOUNT_DELAYS = [1000, 2000, 4000, 8000]

const AddReferencesButton = ({ onClick }) => {
  const { t } = useTranslation()
  const lockReason = useNoticeLocks()('addReferences')
  return (
    <LockTooltip title={lockReason} placement='bottom' display='inline-block'>
      <Button
        variant="contained"
        size="small"
        startIcon={<AddIcon />}
        endIcon={lockReason ? <LockIcon /> : undefined}
        disabled={Boolean(lockReason)}
        onClick={onClick}
        sx={{textTransform: 'none', whiteSpace: 'nowrap', flexShrink: 0, mr: 1}}
      >
        {t('reference.add_references')}
      </Button>
    </LockTooltip>
  )
}

const RepoHome = () => {
  const { t } = useTranslation()
  const location = useLocation()
  const history = useHistory()
  const pathname = React.useMemo(() => window.location.pathname, [location])
  const route = React.useMemo(() => parseRepoPath(pathname), [pathname])
  const TABS = [
    {key: 'concepts', label: t('concept.concepts')},
    {key: 'mappings', label: t('mapping.mappings')},
  ]
  const isCollection = route.repoType === 'collections'
  // About comes after Versions, and only for a version with something to show there
  const getRepoTabs = React.useCallback(_repo => {
    const aboutTab = hasAboutContent(_repo) ? [{key: 'about', label: t('common.about')}] : []
    if(isCollection)
      return [...TABS, {key: 'references', label: t('reference.references')}, {key: 'versions', label: t('repo.versions_expansions')}, ...aboutTab]

    return [...TABS, {key: 'versions', label: t('repo.versions')}, ...aboutTab]
  }, [isCollection, t])

  const [tabs, setTabs] = React.useState(() => getRepoTabs(false))

  const [status, setStatus] = React.useState(false)
  const [{repo, repoRoute}, setRepoState] = React.useState({repo: false, repoRoute: null})
  const [owner, setOwner] = React.useState(false)
  const [repoSummary, setRepoSummary] = React.useState(false)
  const [repoSummaryFailed, setRepoSummaryFailed] = React.useState(false)
  const [versions, setVersions] = React.useState(false)
  const [versionsLoading, setVersionsLoading] = React.useState(true)
  const [versionsHeaders, setVersionsHeaders] = React.useState(false)
  const [headVersion, setHeadVersion] = React.useState(false)
  const [latestVersion, setLatestVersion] = React.useState(false)
  const [versionsPage, setVersionsPage] = React.useState(1)
  const versionsPageSize = DEFAULT_VERSIONS_PAGE_SIZE
  const [versionsRefreshKey, setVersionsRefreshKey] = React.useState(0)
  const [loading, setLoading] = React.useState(true)
  // Set while the repository, or the version the address names, can't be shown: {problem, repo (its HEAD)}
  const [notShown, setNotShown] = React.useState(false)
  // A version that can't be shown is being told apart from a repository that can't: no header meanwhile, as a refusal has none
  const [lookingUp, setLookingUp] = React.useState(false)

  const routeRepoURL = buildRepoApiUrl({...route, version: ''})
  const isRepoForRoute = Boolean(repo?.url) && repo.url.toLowerCase() === routeRepoURL.toLowerCase()
  const [seedItem, setSeedItem] = React.useState(false)
  const [selectedItem, setSelectedItem] = React.useState([])
  const [conceptForm, setConceptForm] = React.useState(false)
  const [mappingForm, setMappingForm] = React.useState(false)
  const [versionForm, setVersionForm] = React.useState(false)
  const [deleteTarget, setDeleteTarget] = React.useState(false)
  const [deletingRepo, setDeletingRepo] = React.useState(false)
  const [releaseTarget, setReleaseTarget] = React.useState(false)
  // On a narrow screen the summary would leave the tab too little room, so it starts closed there
  const isWide = useMediaQuery(theme => theme.breakpoints.up('md'), {noSsr: true}) // eslint-disable-line spellcheck/spell-checker
  // when the tabs can't share the strip's width without cutting off a label or a tab, the strip scrolls instead.
  // From sm up, MUI shows its scroll arrows while a tab is out of view, so a mouse can reach it; on a phone it hides them
  const [tabStripRef, tabsFit] = useTabsFit(tabs)
  const [showSummary, setShowSummary] = React.useState(isWide)
  const [addReferencesOpen, setAddReferencesOpen] = React.useState(false)
  const [searchReloadKey, setSearchReloadKey] = React.useState(0)
  const [defaultFiltersOpen, onFiltersOpenChange] = useDefaultFiltersOpen()
  const [expansions, setExpansions] = React.useState([])
  const [expansionsLoading, setExpansionsLoading] = React.useState(false)
  const [selectedExpansion, setSelectedExpansion] = React.useState(false)
  const [versionPending, setVersionPending] = React.useState(!route.version)
  const prevRouteRef = React.useRef(null)
  // The tab the person asked for, for when the latest release opens: the page may have stepped off it while HEAD had no such tab
  const wantedTabRef = React.useRef(route.tab)
  const fallbackTabRef = React.useRef(null)
  const routeLoads = React.useRef(createRouteLoads()).current
  const repoReadGuard = React.useRef(createRequestGuard()).current
  const versionCacheRef = React.useRef({})
  const summaryRequestRef = React.useRef(0)
  const versionsRequestRef = React.useRef(0)
  const expansionsRequestRef = React.useRef(0)
  const headReadGuard = React.useRef(createRequestGuard()).current
  // False once this page is gone (e.g. moved to another repository): its late responses must not navigate or set the context repo
  const aliveRef = React.useRef(true)
  // True in a response that comes back after the page moved to another version, or to an address it refuses: prevRouteRef
  // is the route it's on by then
  const hasLeftVersion = () => !getRouteLoad(route, prevRouteRef.current).kept

  const [tab, setTab] = React.useState(route.tab || 'concepts')
  const { setAlert, setContextRepo } = React.useContext(OperationsContext);

  const getURL = () => buildRepoApiUrl(route)
  const getRepoFetchURL = () => route.version === 'HEAD' ? dropVersion(getURL()) : getURL()
  const getSearchURL = () => {
    if(isCollection && selectedExpansion?.url && ['concepts', 'mappings'].includes(tab))
      return `${selectedExpansion.url}${tab}/`
    return getURL() + tab + '/'
  }

  const replacePath = overrides => {
    const nextPath = buildRepoPath(route, overrides)
    const nextSearch = 'resource' in overrides ? withSourceURI(location.search, '') : (location.search || '')
    if(nextPath !== pathname || nextSearch !== (location.search || '')) {
      panelSourceRef.current = null
      history.replace(toHistoryPath(nextPath) + nextSearch)
    }
  }

  // The list rewrites the query string for its own filters and pages, which must not change the item that is open
  const panelSourceRef = React.useRef(null)
  const searchSourceURI = getSourceURI(location.search)
  if(searchSourceURI)
    panelSourceRef.current = {pathname, uri: searchSourceURI}
  else if(panelSourceRef.current?.pathname !== pathname)
    panelSourceRef.current = null
  const panelSourceURI = panelSourceRef.current?.uri || ''
  React.useEffect(() => {
    if(panelSourceURI && !searchSourceURI)
      history.replace(toHistoryPath(pathname) + withSourceURI(location.search, panelSourceURI) + (location.hash || ''))
  }, [pathname, location.search])

  const pickExpansion = (list, version) =>
    (route.expansion && find(list, {mnemonic: route.expansion})) ||
    find(list, {url: version?.expansion_url}) ||
    false

  const fetchExpansions = React.useCallback((url, version = repo) => {
    const request = ++expansionsRequestRef.current
    setExpansions([])
    setSelectedExpansion(false)

    if (!isCollection || !url) {
      setExpansionsLoading(false)
      return Promise.resolve([])
    }

    setExpansionsLoading(true)
    return APIService.new().overrideURL(url).get(null, null, {includeSummary: true, verbose: true}, true).then(response => {
      if(hasLeftVersion() || request !== expansionsRequestRef.current)
        return []
      let versionExpansions = Array.isArray(response?.data) ? response.data : []
      versionExpansions = orderBy(versionExpansions, ['created_on', 'id'], ['desc', 'desc']).map(expansion => ({...expansion, default: expansion.url === version?.expansion_url}))
      setExpansions(versionExpansions)
      setSelectedExpansion(pickExpansion(versionExpansions, version))
      setExpansionsLoading(false)
      return versionExpansions
    }).catch(() => {
      if(request !== expansionsRequestRef.current)
        return []
      setExpansions([])
      setExpansionsLoading(false)
      setSelectedExpansion(false)
      return []
    })
  }, [getURL, isCollection, repo])

  const toVersionObject = obj => (!obj || (obj.type || '').includes('Version')) ? obj : {...obj, id: obj.version || 'HEAD'}

  const isOwnVersion = (_repo, version) => isOwnRepo({...route, version}, _repo)

  const cacheVersion = _repo => {
    if(isOwnVersion(_repo, _repo?.version || ''))
      versionCacheRef.current[versionCacheKey(_repo.version)] = _repo
  }

  // Without the page's own repository nothing of an answer is kept, and nothing that acts on one stays open
  const dropRepo = (errorStatus, shown = false) => {
    routeLoads.drop()
    setLookingUp(false)
    headReadGuard.invalidate()
    summaryRequestRef.current++
    setRepoSummary(false)
    setRepoSummaryFailed(false)
    setStatus(errorStatus)
    setNotShown(shown)
    setLoading(false)
    setVersionPending(false)
    setRepoState({repo: false, repoRoute: null})
    setExpansions([])
    setExpansionsLoading(false)
    setSelectedExpansion(false)
    ;[setConceptForm, setMappingForm, setVersionForm, setDeleteTarget, setReleaseTarget, setAddReferencesOpen].forEach(close => close(false))
    if(!isCollection)
      setContextRepo(false)
  }

  const showError = (errorStatus, shown = false) => {
    repoReadGuard.invalidate()
    dropRepo(errorStatus, shown)
  }

  const applyRepoData = (_repo, newStatus, sameRepoAsBefore, hasReleasedVersion, isLatestRead) => {
    if(newStatus !== 200 || !isOwnRepo(route, _repo)) {
      const problem = getLoadProblem(newStatus === 200 ? 404 : newStatus)
      if(asksForVersion(route)) {
        // what the page held of another version is gone now, while the repository itself is asked for
        dropRepo(false)
        setLoading(true)
        setLookingUp(true)
        showVersionNotShown(problem, sameRepoAsBefore, isLatestRead)
      }
      else if(problem === FAILED)
        showError(false, {problem})
      else
        showError(newStatus === 200 ? 404 : newStatus)
      return
    }
    setStatus(newStatus)
    setLoading(false)
    setRepoState({repo: _repo, repoRoute: route})
    if(!isCollection)
      setContextRepo(_repo)
    if((!sameRepoAsBefore || !owner) && _repo?.owner_url)
      fetchOwner(_repo).then(setOwner)
    const resolvingLatestVersion = !route.version && !route.resource
    if(!resolvingLatestVersion)
      fetchRepoSummary()
    setTabs(getRepoTabs(_repo))
    if(isCollection) {
      let expansionURL = _repo?.expansions_url
      if(_repo?.version === 'HEAD') {
        expansionURL = _repo?.version_url || _repo.url
        if(!expansionURL.includes('/HEAD/'))
          expansionURL += 'HEAD/'
        expansionURL += 'expansions/'
      }
      fetchExpansions(expansionURL, _repo)
    }
    if(!route.version || route.version === 'HEAD')
      setHeadVersion(toVersionObject(_repo))
    if(!route.version) {
      if(route.resource)
        setVersionPending(false)
      else
        resolveLatestVersion(_repo, hasReleasedVersion, isLatestRead)
    }
  }

  // The address stays as it is. The repository itself is asked for too: for the header, and to know whether it opens for this
  // person at all. Only the page's own repository counts as one.
  const showVersionNotShown = (problem, sameRepoAsBefore, isLatestRead) => {
    APIService.new().overrideURL(routeRepoURL).get(null, null, {verbose: true}, true).then(response => {
      if(!aliveRef.current || hasLeftVersion() || !isLatestRead())
        return
      // no answer at all: the page is on its way to sign in
      if(response === undefined) {
        showError(false)
        return
      }
      const repoStatus = response?.status || response?.response?.status
      const isOwn = repoStatus === 200 && isOwnRepo({...route, version: ''}, response.data)
      const value = getVersionNotShown({problem, repoResponse: isOwn ? response : {status: repoStatus === 200 ? 404 : repoStatus}})
      if(value.repo && !sameRepoAsBefore)
        fetchOwner(value.repo).then(setOwner)
      showError(false, value)
    })
  }

  const onRetry = () => {
    routeLoads.go(route)
    setVersionPending(!route.version)
    fetchRepo(false, {forceRefresh: true})
    if(!versions?.length)
      fetchVersions()
  }

  const stayOnHEAD = () => {
    setVersionPending(false)
    fetchRepoSummary()
  }

  const fetchRepo = (sameRepoAsBefore = false, { forceRefresh = false } = {}) => {
    const cacheKey = versionCacheKey(route.version)
    if(forceRefresh)
      delete versionCacheRef.current[cacheKey]
    // A change can finish after the page left the version it was made to: that one is read when the page is back on it
    if(!aliveRef.current || hasLeftVersion())
      return
    setNotShown(false)
    setLookingUp(false)
    // An earlier read's answer does nothing once this one starts
    const isLatestRead = repoReadGuard.start()
    const hasReleasedVersion = (route.version || route.resource) ? null : fetchHasReleasedVersion()
    const cached = versionCacheRef.current[cacheKey]
    if(cached) {
      applyRepoData(cached, 200, sameRepoAsBefore, hasReleasedVersion, isLatestRead)
      return
    }
    setLoading(true)
    setStatus(false)
    setExpansions([])
    setSelectedExpansion(false)
    const query = {includeSummary: true, verbose: true, ...PROCESSING_QUERY_PARAMS}
    APIService.new().overrideURL(getRepoFetchURL()).get(null, null, query, true).then(response => {
      if(!aliveRef.current || hasLeftVersion() || !isLatestRead())
        return
      // no answer at all: the page is on its way to sign in
      if(response === undefined) {
        showError(false)
        return
      }
      const newStatus = response?.status || response?.response?.status
      const _repo = newStatus === 200 ? response.data : false
      cacheVersion(_repo)
      applyRepoData(_repo, newStatus, sameRepoAsBefore, hasReleasedVersion, isLatestRead)
    })
  }

  // latest/ is a 404 until a version is released, so a bare repo URL first asks whether one is: a one-row
  // versions query, sent alongside HEAD rather than after it, so it adds no round trip for repos with a release
  const fetchHasReleasedVersion = () => APIService.new().overrideURL(dropVersion(getURL())).appendToUrl('versions/').get(null, null, {released: true, limit: 1}, true).then(response => {
    const status = response?.status || response?.response?.status
    return !(status === 200 && Array.isArray(response?.data) && !response.data.length)
  })

  const resolveLatestVersion = (_repo, hasReleasedVersion, isLatestRead) => {
    // HEAD's summary counts every version, HEAD included
    const versionsCount = _repo?.summary?.versions
    if(!_repo?.url || (isNumber(versionsCount) && versionsCount <= 1)) {
      stayOnHEAD()
      return
    }
    const releaseCheck = hasReleasedVersion || fetchHasReleasedVersion()
    releaseCheck.then(hasRelease => {
      if(!aliveRef.current || hasLeftVersion() || !isLatestRead())
        return
      if(hasRelease)
        fetchLatestVersion(_repo, isLatestRead)
      else
        stayOnHEAD()
    })
  }

  // A repository anyone can see may have a latest release that not everyone can: they stay on HEAD, visitors included
  const fetchLatestVersion = (_repo, isLatestRead) => {
    APIService.new().overrideURL(dropVersion(getURL())).appendToUrl('latest/').get(null, null, {includeSummary: true, verbose: true, ...PROCESSING_QUERY_PARAMS}, true).then(response => {
      if(!aliveRef.current || hasLeftVersion() || !isLatestRead())
        return
      const latestStatus = response?.status || response?.response?.status
      const _latest = response?.data || response?.response?.data
      // undefined is a 401 for someone signed in, whose token is being renewed
      if(response !== undefined && getLoadProblem(latestStatus) === FAILED) {
        showError(false, {problem: FAILED, repo: _repo})
        return
      }
      if(latestStatus === 200 && isOwnVersion(_latest, 'latest')) {
        setLatestVersion(_latest)
        cacheVersion(_latest)
        const isSameAsCurrent = (_latest.version_url || _latest.url) === (_repo.version_url || _repo.url)
        // the tab may have changed while this was on its way
        if(!isSameAsCurrent && onVersionChange(_latest, false, wantedTabRef.current))
          return
      }
      stayOnHEAD()
    })
  }

  const fetchHeadVersion = () => {
    const cachedHead = versionCacheRef.current[versionCacheKey('HEAD')]
    if(cachedHead) {
      setHeadVersion(toVersionObject(cachedHead))
      return
    }
    const isStillHead = headReadGuard.start()
    APIService.new().overrideURL(dropVersion(getURL())).appendToUrl('HEAD/').get(null, null, {includeSummary: true, verbose: true, ...PROCESSING_QUERY_PARAMS}, true).then(response => {
      if(!isStillHead())
        return
      const headStatus = response?.status || response?.response?.status
      const _head = response?.data || response?.response?.data
      if(headStatus === 200 && isOwnVersion(_head, 'HEAD')) {
        setHeadVersion(_head)
        cacheVersion(_head)
      }
    })
  }

  const fetchRepoSummary = () => {
    const request = ++summaryRequestRef.current
    setRepoSummary(false)
    setRepoSummaryFailed(false)
    APIService.new().overrideURL(getURL()).appendToUrl('summary/').get(null, null, {verbose: true}, true).then(response => {
      if(!aliveRef.current || hasLeftVersion() || request !== summaryRequestRef.current)
        return
      setRepoSummary(response?.data || false)
      setRepoSummaryFailed(!response?.data)
    })
  }

  const fetchVersions = (page=1, limit=versionsPageSize, append=false) => {
    const request = ++versionsRequestRef.current
    setVersionsLoading(true)
    APIService.new().overrideURL(dropVersion(getURL())).appendToUrl('versions/').get(null, null, {verbose:true, includeSummary: true, limit, page, ...PROCESSING_QUERY_PARAMS}).then(response => {
      // a list asked for after this one is the one that counts
      if(request !== versionsRequestRef.current)
        return
      const _versions = Array.isArray(response?.data) ? response.data : []
      setVersions(prevVersions => append ? [...(prevVersions || []), ..._versions] : _versions)
      setVersionsHeaders(response?.headers || {})
      setVersionsPage(page)
      setVersionsLoading(false)
    })
  }

  const fetchMoreVersions = () => fetchVersions(versionsPage + 1, versionsPageSize, true)
  const hasMoreVersions = Boolean(versionsHeaders?.next)

  React.useEffect(() => {
    prevRouteRef.current = route
    if(!fallbackTabRef.current || route.tab !== fallbackTabRef.current)
      wantedTabRef.current = route.tab
    fallbackTabRef.current = null
    setTab(route.tab || 'concepts')
    const { refused, kept, sameRepo: sameRepoAsBefore } = routeLoads.go(route)
    if(refused)
      showError(404)
    if(refused || kept)
      return
    setVersionPending(!route.version)
    if(!sameRepoAsBefore) {
      versionCacheRef.current = {}
      setHeadVersion(false)
      setLatestVersion(false)
    }
    fetchRepo(sameRepoAsBefore)
    if(!sameRepoAsBefore)
      fetchVersions()
  }, [pathname])

  React.useEffect(() => {
    if(!route.version || route.version === 'HEAD' || !isRepoForRoute || headVersion || versionsLoading)
      return
    if(!find(versions || [], version => (version.version || version.id) === 'HEAD'))
      fetchHeadVersion()
  }, [route.version, isRepoForRoute, headVersion, versionsLoading, versions])

  React.useEffect(() => {
    if(!isCollection || !expansions?.length)
      return
    const next = pickExpansion(expansions, repo)
    if((next?.url || '') !== (selectedExpansion?.url || ''))
      setSelectedExpansion(next)
  }, [expansions, route.expansion])

  React.useEffect(() => {
    aliveRef.current = true
    return () => {
      // runs on unmount
      aliveRef.current = false
      setContextRepo(false);
    };
  }, []);


  const onVersionChange = (version, reload=true, targetTab=null) => {
    const next = getVersionChange(route, version, {reload, tab: targetTab})
    const nextPath = buildRepoPath(route, {version: next.version, expansion: '', tab: next.tab, resource: ''})
    if(nextPath === pathname)
      return false
    if(next.reloads) {
      setExpansions([])
      setSelectedExpansion(false)
      if(reload)
        setLoading(true)
    }
    if(next.tab !== tab)
      setTab(next.tab)
    // without `reload` the page moves on by itself, from an address without a version: Back must not return there to move on again
    const move = reload ? history.push : history.replace
    move(nextPath + withSourceURI(location.search, '') + (location.hash || ''))
    return true
  }

  const onExpansionChange = expansion => {
    setSelectedExpansion(expansion)
    if(!expansion?.mnemonic)
      return
    replacePath({tab, expansion: (expansion.default && !route.expansion) ? '' : expansion.mnemonic, resource: ''})
  }

  // Opening a version from the versions tab means "go look at this version", so it
  // lands on its content rather than back on the list it was picked from.
  const onExploreVersion = version => onVersionChange(version, true, 'concepts')

  // A tab carried over from a collection (references) must not stay selected on a
  // source, or it queries an endpoint that cannot exist there.
  // The About tab depends on the loaded version, so wait for it before deciding a tab is missing.
  React.useEffect(() => {
    const fallbackTab = getFallbackTab({tabs, tab, route, repoRoute})
    if(!fallbackTab)
      return
    setTab(fallbackTab)
    if(RESOURCE_TABS.includes(route.tab) || route.tab === 'about') {
      fallbackTabRef.current = fallbackTab
      replacePath({tab: fallbackTab, expansion: '', resource: ''})
    }
  }, [tabs, tab, repoRoute, pathname])

  const onTabChange = (event, newTab) => {
    if(newTab) {
      setTab(newTab)
      history.push(buildRepoPath(route, {
        tab: newTab,
        expansion: ['concepts', 'mappings'].includes(newTab) ? route.expansion : '',
        resource: ''
      }))
    }
  }

  const onShowItem = item => {
    setConceptForm(false)
    setMappingForm(false)
    setSeedItem(item || false)
    replacePath({tab, resource: (item?.id && getStoredId(item, tab)) || ''})
  }

  const closeItem = () => {
    setSeedItem(false)
    replacePath({tab, resource: ''})
  }

  const onCreateConceptClick = () => {
    setVersionForm(false)
    closeItem()
    setMappingForm(false)
    setConceptForm(true)
  }

  const onCreateMappingClick = () => {
    setVersionForm(false)
    closeItem()
    setConceptForm(false)
    setMappingForm(true)
  }

  const onCreateMappingFromConceptsClick = concepts => {
    setVersionForm(false)
    closeItem()
    setConceptForm(false)
    setMappingForm({selectedConcepts: concepts})
  }

  const onCreateSimilarClick = item => {
    setVersionForm(false)
    closeItem()
    if(tab === 'mappings') {
      setConceptForm(false)
      setMappingForm({copyFrom: item})
    } else {
      setMappingForm(false)
      setConceptForm({copyFrom: item})
    }
  }

  const refreshSummaryAfterSave = resource => {
    const before = repoSummary
    let shown = repoSummary
    const request = ++summaryRequestRef.current
    const attempt = retry => {
      if(!aliveRef.current || request !== summaryRequestRef.current)
        return
      APIService.new().overrideURL(getURL()).appendToUrl('summary/').get(null, null, {verbose: true}, true).then(response => {
        if(!aliveRef.current || hasLeftVersion() || request !== summaryRequestRef.current)
          return
        const summary = response?.data
        if(summary) {
          shown = summary
          setRepoSummary(summary)
          setRepoSummaryFailed(false)
        } else if(!shown)
          setRepoSummaryFailed(true)
        if(retry < SUMMARY_RECOUNT_DELAYS.length && !hasCountedNewItem(before, summary, resource))
          setTimeout(() => attempt(retry + 1), SUMMARY_RECOUNT_DELAYS[retry])
      })
    }
    attempt(0)
  }

  const getSavedItemPath = saved => toScopedItemPath(saved?.url, route)

  const onResourceFormClose = (setForm, resource, saved) => {
    setForm(false)
    if(saved?.url) {
      setSearchReloadKey(key => key + 1)
      refreshSummaryAfterSave(resource)
    }
  }

  const onCreateVersionClick = () => {
    closeItem()
    setConceptForm(false)
    setMappingForm(false)
    setVersionForm({edit: false, version: repo, expansions: []})
  }

  const onVersionFormClose = postUpsert => {
    if(postUpsert) {
      fetchVersions()
      setVersionsRefreshKey(key => key + 1)
    }
    setVersionForm(false)
  }

  const getTargetVersion = target => target || repo
  const isVersionObject = target => target?.version && target.version !== 'HEAD'
  const isVersion = isVersionObject(repo)

  const onDeleteRepo = () => {
    const target = getTargetVersion(deleteTarget)
    const deletingVersion = isVersionObject(target)
    const url = getOwnRepoWriteURL(route, target)
    if(!url) {
      setDeleteTarget(false)
      setAlert({severity: 'error', message: t('common.generic_error')})
      return
    }
    GAService.recordActionEvent(deletingVersion ? 'Repo Version' : 'Repo', deletingVersion ? 'delete_repo_version' : 'delete_repo', target.short_code || target.id, {
      url
    })
    setDeletingRepo(true)
    APIService.new().overrideURL(url).delete().then(response => {
      setDeletingRepo(false)
      if(!response || response?.status === 204) {
        // deleting a repository or a version can change which content is read-only
        refreshNotices()
        setDeleteTarget(false)
        setAlert({severity: 'success', message: deletingVersion ? t('repo.success_delete_version') : t('repo.success_delete')})
        if(deletingVersion)
          setVersionsRefreshKey(key => key + 1)
        history.push(deletingVersion ? routeRepoURL : (owner?.url || repo.owner_url))
      }
      else if(response?.status === 202 || response?.detail === 'Already Queued') {
        // a queued deletion changes the notices once its task has ended
        const taskId = response?.data?.id || response?.data?.task
        if(taskId)
          refreshNoticesWhenTaskEnds(taskId)
        else
          refreshNotices()
        setDeleteTarget(false)
        setAlert({severity: 'warning', message: deletingVersion ? t('repo.delete_accepted_version') : t('repo.delete_accepted')})
      }
      else if(!showRefusalNotice(response))
        setAlert({severity: 'error', message: response?.data?.detail || t('common.generic_error')})
    })
  }

  const onReleaseVersion = () => {
    const target = getTargetVersion(releaseTarget)
    const url = isVersionObject(target) && getOwnRepoWriteURL(route, target)
    if(!url) {
      setReleaseTarget(false)
      setAlert({severity: 'error', message: t('common.generic_error')})
      return
    }
    GAService.recordActionEvent('Repo Version', target.released ? 'unrelease_version' : 'release_version', target.short_code || target.id, {
      version: url
    })
    APIService.new().overrideURL(url).put({released: !target.released}).then(response => {
      setReleaseTarget(false)
      if(response?.status === 200) {
        fetchVersions()
        setVersionsRefreshKey(key => key + 1)
        fetchRepo(true, {forceRefresh: true})
        setAlert({severity: 'success', message: t('common.success_update')})
      }
      else if(response?.status === 202 || response?.detail === 'Already Queued' || response?.__all__ === 'Already Queued') {
        setAlert({severity: 'warning', message: t('errors.already_queued')})
      } else if(!showRefusalNotice(response)) {
        setAlert({severity: 'error', message: getReleaseError(t, response)})
      }
    })
  }

  const onSaveAsDefaultFilters = appliedFilters => {
    const url = getOwnRepoWriteURL(route, repo)
    if(!currentUserHasAccess() || !url)
      return
    let meta = {...repo?.meta, display: {...repo?.meta?.display, default_filter: appliedFilters}}
    // the saved defaults change here only once the API has saved them
    APIService.new().overrideURL(url).patch({meta: meta}).then(response => {
      if(response?.status === 200) {
        setRepoState(prev => prev.repo?.version_url === repo.version_url ? {...prev, repo: {...prev.repo, meta: meta}} : prev)
        setAlert({severity: 'success', message: t('common.success_update')})
      } else if(!showRefusalNotice(response))
        setAlert({severity: 'error', message: response?.detail || t('common.generic_error')})
    })
  }

  const requiresExpansionSelection = isCollection && ['concepts', 'mappings'].includes(tab)
  const processingTargets = React.useMemo(() => (repo?.url || repo?.version_url) ? [repo] : [], [repo])
  const { versions: [liveRepo] = [] } = useProcessingVersions(processingTargets)
  const currentRepo = liveRepo || repo
  // Release waits for the version's default expansion to be built (getReleaseWait): on the page's menu, and in the
  // edit form, for the version it edits, which a Versions row may open for another version
  const canRelease = isCollection && isVersion && currentUserHasAccess()
  // a released version is never waited on (getReleaseWait), so its default expansion isn't read
  const readsDefault = version => (version && !version.released ? version : null)
  const { processing: defaultProcessing, buildFailed: defaultBuildFailed, refresh: refreshDefaultProcessing } = useDefaultExpansionProcessing(canRelease ? readsDefault(currentRepo) : null)
  const releaseWait = canRelease ? getReleaseWait(t, currentRepo, defaultProcessing, defaultBuildFailed) : null
  // the versions an open edit form and release confirmation act on (a Versions row may open either for another
  // version, and both can be open), each read when it opens
  const toLiveVersion = target => (isCollection && target) ?
    (target.version_url === currentRepo?.version_url ? currentRepo : target) : null
  const ownFormURL = versionForm ? getOwnRepoWriteURL(route, versionForm.version) : null
  const versionFormWriteURL = ownFormURL && !versionForm.edit ? routeRepoURL : ownFormURL // a new version is posted to its repository
  const formVersion = toLiveVersion(versionForm?.edit ? versionForm.version : null)
  const { processing: formDefaultProcessing, buildFailed: formDefaultBuildFailed } = useDefaultExpansionProcessing(readsDefault(formVersion))
  const formReleaseWait = formVersion ? getReleaseWait(t, formVersion, formDefaultProcessing, formDefaultBuildFailed) : null
  const confirmVersion = toLiveVersion(releaseTarget || null)
  const { processing: confirmDefaultProcessing, buildFailed: confirmDefaultBuildFailed } = useDefaultExpansionProcessing(readsDefault(confirmVersion))
  const confirmReleaseWait = confirmVersion ? getReleaseWait(t, confirmVersion, confirmDefaultProcessing, confirmDefaultBuildFailed) : null
  // The repository's notices (OpenConceptLab/ocl_online#702), HEAD's and, on a version's page, that version's: a strip
  // at the top of the panel for the version shown while a state lasts, and locks on the edit actions they name
  // (NoticeLocks). The panel's contents are sized from --app-height, so inside it that is the page's height less the
  // strip, but never less than enough to browse the results: when the account strips and this one leave too little
  // room, the panel scrolls within the page instead.
  const headNotices = useResourceNotices(repo?.id ? repo.url : null)
  const versionNotices = useResourceNotices(repo?.id && isVersion ? repo.version_url : null)
  const resourceNotices = isVersion ? versionNotices : headNotices
  const noticeRef = usePublishedHeight('--resource-notice-height', resourceNotices.length > 0)
  const noticeHeightSx = resourceNotices.length > 0 ? {
    '--app-height': 'max(calc(var(--page-height) - var(--resource-notice-height, 0px)), 600px)',
    maxHeight: 'calc(var(--page-height) - 102px)',
    overflowY: 'auto',
  } : {}

  const canRenderSearch = !versionPending && (!requiresExpansionSelection || (!expansionsLoading && Boolean(selectedExpansion)))
  const expansionURL = (isCollection && selectedExpansion?.url) ? selectedExpansion.url : false
  const toExpansionURL = (resourceType, id) => (expansionURL && id) ? `${expansionURL}${resourceType}/${encodeURIComponent(id)}/` : false
  // The panel's resource type comes from the URL, like its id. The tab state only catches up a render
  // later, so after "Add Mapping" routed to mappings/<id>/ it asked for concepts/<id>/ first.
  const panelTab = hasResourcePanel(route) ? route.tab : ''
  const panelRequiresExpansion = isCollection && ['concepts', 'mappings'].includes(panelTab)
  const panelReady = isPanelReady({route, repoRoute, versionPending, expansionRequired: panelRequiresExpansion, expansionURL})
  const resourceReadURL = resourceType => toExpansionURL(resourceType, route.resource) || (getURL() + resourceType + '/' + encodeURIComponent(route.resource) + '/')
  const showConceptURL = (panelTab === 'concepts' && panelReady) ? resourceReadURL('concepts') : false
  const showMappingURL = (panelTab === 'mappings' && panelReady) ? resourceReadURL('mappings') : false
  const showReferenceURL = (panelTab === 'references' && panelReady) ? (getURL() + 'references/' + encodeURIComponent(route.resource) + '/') : false
  const seed = (seedItem && String(getStoredId(seedItem, panelTab)) === String(route.resource)) ? seedItem : undefined
  const isSplitView = conceptForm || mappingForm || showConceptURL || showMappingURL || showReferenceURL || versionForm

  const onVersionEditClick = () => isVersion && setVersionForm({edit: true, version: repo, expansions: []})
  const onReleaseVersionClick = () => isVersion && setReleaseTarget(repo)
  // References are collection-only, so never query them on a source.
  // Search reads the repo's saved defaults when it mounts, so wait for the version the route asks for
  const _canRenderSearch = repo?.id && ['concepts', 'mappings', 'references'].includes(tab) && (tab !== 'references' || isCollection) && canRenderSearch && isRepoForRoute && isSameRepoScope(repoRoute, route)
  const showProcessingBanner = _canRenderSearch && isVersionProcessing(currentRepo)
  const heightTakenInProcessingBanner = showProcessingBanner ? 43 : 0
  const page = (
    <div className='col-xs-12 padding-0' style={{borderRadius: '10px'}}>
      <Paper component="div" className={isSplitView ? 'col-xs-7 split padding-0' : 'col-xs-12 split padding-0'} sx={{backgroundColor: 'white', borderRadius: '10px', boxShadow: 'none', p: 0, border: 'solid 0.3px', borderColor: 'surface.nv80', ...noticeHeightSx}}>
        {
          resourceNotices.length > 0 &&
            <div ref={noticeRef} className='col-xs-12 padding-0' style={{borderRadius: '10px 10px 0 0', overflow: 'hidden'}}>
              {resourceNotices.map(notice => <LimitNotice key={getNoticeKey(notice)} size='strip' notice={notice} />)}
            </div>
        }
        {
          (repo?.id || loading) && !lookingUp &&
            <React.Fragment>
              <RepoHeader
                squareTop={resourceNotices.length > 0}
                isVersion={isVersion}
                owner={owner}
                repo={currentRepo}
                repoHref={buildRepoPath(route, {version: 'HEAD', expansion: '', tab: '', resource: ''})}
                versions={versions}
                versionsLoading={versionsLoading}
                previewVersions={compact([headVersion, latestVersion])}
                hasMoreVersions={hasMoreVersions}
                onLoadMoreVersions={fetchMoreVersions}
                onVersionChange={onVersionChange}
                onCreateConceptClick={onCreateConceptClick}
                onCreateMappingClick={onCreateMappingClick}
                onCreateVersionClick={onCreateVersionClick}
                onDeleteRepoClick={() => setDeleteTarget(repo)}
                onVersionEditClick={() => onVersionEditClick()}
                onReleaseVersionClick={() => onReleaseVersionClick()}
                releaseWait={releaseWait}
                onActionsOpen={refreshDefaultProcessing}
              />
              <div ref={tabStripRef} className='padding-0 col-xs-12' style={{width: isSplitView ? '100%' : (showSummary ? 'calc(100% - 272px)' : 'calc(100% - 12px)')}}>
                <CommonTabs TABS={tabs} value={tab} onChange={onTabChange} {...(!tabsFit && {variant: 'scrollable'})} />
                {
                  repo?.id && requiresExpansionSelection && !canRenderSearch &&
                    <div style={{padding: '12px 16px', borderBottom: '1px solid rgba(224, 224, 224, 1)', minHeight: '56px', display: 'flex', alignItems: 'center'}}>
                      <ExpansionDropDown
                        expansions={expansions}
                        loading={expansionsLoading}
                        selectedExpansion={selectedExpansion}
                        onChange={onExpansionChange}
                      />
                    </div>
                }
                {
                  showProcessingBanner &&
                    <ProcessingBanner version={currentRepo} resource={t(`search.${tab}`)} />
                }
                {
                  _canRenderSearch &&
                    <Search
                      key={getSearchURL()}
                      refreshKey={searchReloadKey}
                      loading={loading}
                      summary={repoSummary || repo?.summary}
                      resource={tab}
                      url={getSearchURL()}
                      defaultFiltersOpen={defaultFiltersOpen}
                      onFiltersOpenChange={onFiltersOpenChange}
                      nested
                      repo={repo}
                      noTabs
                      onSaveAsDefaultFilters={(!isCollection && (!tab || tab === 'concepts')) ? onSaveAsDefaultFilters : undefined}
                      repoDefaultFilters={(!tab || tab === 'concepts') ? repo?.meta?.display?.default_filter : {}}
                      onShowItem={onShowItem}
                      showItem={seed || false}
                      onSelectItem={setSelectedItem}
                      onCreateSimilarClick={!isCollection ? onCreateSimilarClick : undefined}
                      onCreateMappingClick={(!isCollection && !isVersion && tab === 'concepts') ? onCreateMappingFromConceptsClick : undefined}
                      filtersHeightToSubtract={268 + heightTakenInProcessingBanner}
                      resultContainerStyle={{height: `calc(var(--app-height) - 356px - ${heightTakenInProcessingBanner}px)`, overflow: 'auto', maxWidth: showSummary ? 'calc(100vw - 300px)' : 'calc(100vw - 40px)'}}
                      containerStyle={{padding: 0}}
                      properties={(!tab || tab === 'concepts') ? repo?.meta?.display?.concept_summary_properties : []}
                      propertyDefinition={(!tab || tab === 'concepts') ? repo?.properties : []}
                      propertyFilters={(!tab || tab === 'concepts') ? repo?.filters : []}
                      fixedLeftControls={
                        // on the left, so it shows before any row is ticked and stays in view at phone width
                        (isCollection && !isVersion && tab === 'references' && currentUserHasAccess()) ?
                          <AddReferencesButton onClick={() => setAddReferencesOpen(true)} /> :
                        Boolean(isCollection && !selectedItem?.length && ['concepts', 'mappings'].includes(tab)) &&
                          <ExpansionDropDown
                            expansions={expansions}
                            loading={expansionsLoading}
                            selectedExpansion={selectedExpansion}
                            onChange={onExpansionChange}
                          />
                      }
                    />
                }
                {
                  tab === 'versions' && isCollection && isRepoForRoute &&
                    <CollectionVersionsTab
                      repo={repo}
                      route={route}
                      loading={loading}
                      refreshKey={versionsRefreshKey}
                      onVersionChange={onExploreVersion}
                      onEditVersion={version => setVersionForm({edit: true, version, expansions: []})}
                      onReleaseVersion={version => setReleaseTarget(version)}
                      onDeleteVersion={version => setDeleteTarget(version)}
                      onDataChange={() => {
                        // HEAD too, when the route is on another version
                        headReadGuard.invalidate()
                        dropCachedHead(versionCacheRef.current)
                        setHeadVersion(false)
                        fetchRepo(true, {forceRefresh: true})
                        fetchVersions()
                        setVersionsRefreshKey(key => key + 1)
                      }}
                    />
                }
                {
                  tab === 'versions' && !isCollection && isRepoForRoute &&
                    <SourceVersionsTab
                      repo={repo}
                      route={route}
                      loading={loading}
                      refreshKey={versionsRefreshKey}
                      onVersionChange={onExploreVersion}
                      onEditVersion={version => setVersionForm({edit: true, version, expansions: []})}
                      onReleaseVersion={version => setReleaseTarget(version)}
                      onDeleteVersion={version => setDeleteTarget(version)}
                      onDataChange={() => {
                        fetchRepo(true, {forceRefresh: true})
                        fetchVersions()
                        setVersionsRefreshKey(key => key + 1)
                      }}
                    />
                }
                {
                  tab === 'about' && isRepoForRoute && isSameRepoScope(repoRoute, route) &&
                    <RepoAbout repo={currentRepo} height='calc(var(--app-height) - 268px)' />
                }
              </div>
              {
                !isSplitView &&
                  <Paper component="div" className='col-xs-12' sx={[{
                    backgroundColor: 'surface.main',
                    boxShadow: 'none',
                    borderLeft: 'solid 0.5px',
                    borderTop: 'solid 0.5px',
                    borderColor: 'surface.nv80',
                    height: 'calc(var(--app-height) - 218px)',
                    borderRadius: '0 0 10px 0'
                  }, showSummary ? {
                    padding: '16px !important'
                  } : {
                    padding: '0px !important'
                  }, showSummary ? {
                    width: '272px !important'
                  } : {
                    width: '12px !important'
                  }]}>
                    <RepoSummary repo={repo} writeURL={getOwnRepoWriteURL(route, repo)} summary={repoSummary} failed={repoSummaryFailed} show={showSummary} onShow={() => setShowSummary(!showSummary)} />
                  </Paper>
              }
            </React.Fragment>
        }
        {
          !loading && notShown &&
            <React.Fragment>
              {
                notShown.repo &&
                  <RepoHeader
                    owner={owner}
                    repo={notShown.repo}
                    version={{url: notShown.repo.url, version: getAskedVersion(route), version_url: getURL()}}
                    repoHref={buildRepoPath(route, {version: 'HEAD', expansion: '', tab: '', resource: ''})}
                    versions={versions}
                    versionsLoading={versionsLoading}
                    hasMoreVersions={hasMoreVersions}
                    onLoadMoreVersions={fetchMoreVersions}
                    onVersionChange={getAskedVersion(route) ? onVersionChange : undefined}
                    hideActions
                  />
              }
              <div className='col-xs-12 padding-0' style={{height: `calc(var(--app-height) - ${notShown.repo ? 220 : 102}px)`, overflow: 'auto'}}>
                <RepoNotShown {...notShown} route={route} onRetry={onRetry} />
              </div>
            </React.Fragment>
        }
        {
          !loading && status && <Error40X status={status} />
        }
      </Paper>
      <div className={'col-xs-5 padding-0' + (isSplitView ? ' split-appear' : '')} style={{marginLeft: '16px', width: isSplitView ? 'calc(41.66666667% - 16px)' : 0, backgroundColor: WHITE, borderRadius: '10px', height: isSplitView ? 'calc(var(--app-height) - 102px)' : 0, opacity: isSplitView ? 1 : 0, overflow: 'auto'}}>
        {
          Boolean(showConceptURL && !conceptForm) &&
            <ConceptHome repoSummary={repoSummary} repo={repo} repoURL={getURL()} url={showConceptURL} expansionURL={expansionURL} concept={seed} version={route.resourceVersion} sourceURI={panelSourceURI} onClose={closeItem} nested />
        }
        {
          Boolean(showMappingURL && !mappingForm) &&
            <MappingHome repoSummary={repoSummary} repo={repo} repoURL={getURL()} url={showMappingURL} expansionURL={expansionURL} mapping={seed} version={route.resourceVersion} sourceURI={panelSourceURI} onClose={closeItem} nested />
        }
        {
          showReferenceURL &&
            <ReferenceHome repoSummary={repoSummary} repo={repo} repoURL={getURL()} url={showReferenceURL} reference={seed} onClose={closeItem} onDelete={() => setSearchReloadKey(key => key + 1)} repoVersions={versions} nested />
        }
        {
          conceptForm &&
            <ConceptForm t={t} repoSummary={repoSummary} copyFrom={conceptForm?.copyFrom} source={repo} repo={repo} onClose={saved => onResourceFormClose(setConceptForm, 'concepts', saved)} getSavedItemPath={getSavedItemPath} />
        }
        {
          mappingForm &&
            <MappingForm t={t} repoSummary={repoSummary} copyFrom={mappingForm?.copyFrom} selectedConcepts={mappingForm?.selectedConcepts} source={repo} repo={repo} onClose={saved => onResourceFormClose(setMappingForm, 'mappings', saved)} getSavedItemPath={getSavedItemPath} />
        }
        {
          versionForm &&
            <VersionForm
              edit={Boolean(versionForm?.edit)}
              resource={isCollection ? 'collection' : 'source'}
              resourceType={isCollection ? 'collection' : 'source'}
              version={versionForm?.version || repo}
              writeURL={versionFormWriteURL}
              expansions={versionForm?.expansions || []}
              releaseWait={formReleaseWait}
              onClose={(postUpsert) => onVersionFormClose(postUpsert)}
            />
        }
        {
          isCollection &&
            <AddReferencesDialog
              open={addReferencesOpen}
              onClose={() => setAddReferencesOpen(false)}
              collectionUrl={getURL()}
              onSuccess={() => setSearchReloadKey(k => k + 1)}
            />
        }
        {
        repo?.id &&
            <DeleteEntityDialog
              open={deleteTarget}
              onClose={() => setDeleteTarget(false)}
              onSubmit={onDeleteRepo}
              loading={deletingRepo}
              entityType={isVersionObject(getTargetVersion(deleteTarget)) ? getTargetVersion(deleteTarget).type : repo.type.replace(' Version', '')}
              entityId={isVersionObject(getTargetVersion(deleteTarget)) ? `${getTargetVersion(deleteTarget).short_code} [${getTargetVersion(deleteTarget).version}]` : (repo.short_code || repo.id)}
              relationship={isVersionObject(getTargetVersion(deleteTarget)) ? '' :  'versions, '}
              associationsLabel='concepts and mappings'
              warning={!isVersionObject(getTargetVersion(deleteTarget))}
            />
        }
        {
          Boolean(releaseTarget) &&
            <ReleaseVersion open={releaseTarget} onClose={() => setReleaseTarget(false)} repo={getTargetVersion(releaseTarget)} onSubmit={onReleaseVersion} releaseWait={confirmReleaseWait} />
        }
      </div>
    </div>
  );
  return <NoticeLocksProvider notices={headNotices} shownNotices={resourceNotices}>{page}</NoticeLocksProvider>
}
export default RepoHome;
