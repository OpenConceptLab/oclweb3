import React from 'react';
import { useLocation, useHistory } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button as MuiButton,
  Chip,
  CircularProgress,
  Collapse,
  IconButton,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Toolbar,
  Tooltip,
  Typography
} from '@mui/material';
import {
  Add as AddIcon,
  AspectRatio as ExpansionIcon,
  AttachFile as ExternalExportIcon,
  CheckCircleOutlined as DefaultIcon,
  ContentCopy as CopyIcon,
  DeleteOutlined as DeleteIcon,
  Download as ExportIcon,
  EditOutlined as EditIcon,
  ExpandLess as CollapseIcon,
  ExpandMore as ExpandIcon,
  InfoOutlined as InfoIcon,
  ListAlt as AttributesIcon,
  MoreVert as MoreVertIcon,
  NewReleases as ReleaseIcon,
  OpenInNew as OpenInNewIcon,
  Summarize as SummaryIcon,
  Sync as ProcessingIcon,
  Visibility as VisibilityIcon,
  LayersClear as ClearProcessingIcon,
  WarningAmberOutlined as WarningIcon
} from '@mui/icons-material';
import find from 'lodash/find';
import get from 'lodash/get';
import isEqual from 'lodash/isEqual';
import map from 'lodash/map';

import APIService from '../../services/APIService';
import {
  copyToClipboard,
  currentUserHasAccess,
  dropVersion,
  formatDate,
  headFirst,
  isLoggedIn,
  isStaffUser,
  toFullAPIURL
} from '../../common/utils';
import { OperationsContext } from '../app/LayoutContext';
import DeleteEntityDialog from '../common/DeleteEntityDialog';
import EntityAttributesDialog from '../common/EntityAttributesDialog';
import ExpansionForm from './ExpansionForm';
import ExpansionDetailsDialog from './ExpansionDetailsDialog';
import ExpansionRowList from './ExpansionRowList';
import ExpansionRowListWithoutMarks from './ExpansionRowListWithoutMarks';
import ExpansionHealthChip from './ExpansionHealthChip';
import { findDefaultExpansion, getDefaultExpansionLabel, getReleaseWait } from './defaultExpansion';
import { getHealthChips, getVersionHealthStatus, isCheckingHealth, pollHealth } from './expansionHealth';
import { getVersionWarning, showsExpansionMarks } from './expansionMarks';
import ExternalExportsDialog from './ExternalExportsDialog';
import ClearProcessingDialog from './ClearProcessingDialog';
import ProcessingFlag from './ProcessingFlag';
import VerifiedChip from './VerifiedChip';
import RepoContentSummary, { VERSION_STATS } from './RepoContentSummary';
import { getVersionCount, getCountLabel } from './expansionCounts';
import ProcessingProgress from './ProcessingProgress';
import RebuildExpansionDialog from './RebuildExpansionDialog';
import { closeIfShowing, createRebuildGuard, getRebuildOutcome, withoutExpansionState } from './rebuildExpansion';
import ReindexVersionDialog from './ReindexVersionDialog';
import RepoVersionRowMenu from './RepoVersionRowMenu';
import { useNoticeLocks } from '../common/NoticeLocks';
import { useResourceNoticeLookup, useResourceNotices } from '../common/useNotices';
import { showRefusalNotice } from '../common/LimitNotice';
import VersionExportDialog from './VersionExportDialog';
import VersionStatusIndicator from './VersionStatusIndicator';
import GAService from '../../services/GAService';
import { PROCESSING_POLL_INTERVAL_MS, useProcessingVersions } from '../../hooks/useProcessingState';
import useQueuedTasks from '../../hooks/useQueuedTasks';
import { PROCESSING_QUERY_PARAMS, areSeedStagesComplete, isExportAvailable, isProcessing as isExpansionProcessing, isVersionProcessing, parseProcessingValue } from './processingStages';
import {
  REPO_VERSIONS_PAGE_SIZE,
  bodyCellSx,
  formatError,
  getPreviousVersionURL,
  getVersionAttributeFields,
  getVersionKey,
  getVersionLabel,
  headerCellSx,
  menuOpenRowSx,
  isHeadVersion,
  isCollectionURL
} from './versionsTab.styles';

const PROCESSED_CHIP_FADE_MS = 6000;
const VISIBLE_WIDTH_VAR = '--versions-visible-width';

const isStaleExpansion = expansion =>
  Boolean(
    expansion?.is_stale ||
      expansion?.stale ||
      expansion?.extras?.__stale_expansion ||
      expansion?.extras?.stale
  );

const getVersionEndpoint = version => {
  const versionURL = version?.version_url || version?.url || '';
  return version?.version === 'HEAD' ? `${dropVersion(versionURL)}HEAD/` : versionURL;
};

const matchesByValue = (value, candidates = []) => {
  if (!value) return false;
  const expected = value.toLowerCase();
  return candidates.filter(Boolean).some(candidate => String(candidate).toLowerCase() === expected);
};

const findVersionFromQuery = (versions, value) =>
  find(versions, version => matchesByValue(value, [version?.version, version?.id, version?.url, version?.version_url]));

const findExpansionFromQuery = (expansions, value) =>
  find(expansions, expansion => matchesByValue(value, [expansion?.mnemonic, expansion?.id, expansion?.url]));

const formatExpansions = (version, versionExpansions = []) => {
  let expansions = [...versionExpansions]
    .sort((a, b) => new Date(b.created_on) - new Date(a.created_on))
    .map(expansion => ({ ...expansion, default: false, auto: false }));

  if (version?.autoexpand && expansions.length > 0) {
    const [latestExpansion, ...rest] = expansions;
    expansions = [{ ...latestExpansion, auto: true }, ...rest];
  }

  if (version?.expansion_url) {
    const defaultExpansion = find(expansions, { url: version.expansion_url });
    if (defaultExpansion) {
      expansions = [
        { ...defaultExpansion, default: true },
        ...expansions.filter(expansion => expansion.url !== version.expansion_url)
      ];
    }
  }

  return expansions;
};

const CollectionVersionsTab = ({
  repo,
  loading,
  refreshKey,
  onVersionChange,
  onEditVersion,
  onReleaseVersion,
  onDeleteVersion,
  onDataChange
}) => {
  const { t } = useTranslation();
  const location = useLocation();
  const history = useHistory();
  const { setAlert, toggles } = React.useContext(OperationsContext);
  const showMarks = showsExpansionMarks(toggles);
  const RowList = showMarks ? ExpansionRowList : ExpansionRowListWithoutMarks;
  const hasAccess = currentUserHasAccess();
  const baseRepoURL = dropVersion(repo?.version_url || repo?.url || '');

  const [headVersion, setHeadVersion] = React.useState(isHeadVersion(repo) ? repo : null);
  const [versions, setVersions] = React.useState([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(REPO_VERSIONS_PAGE_SIZE);
  const [isLoadingVersions, setIsLoadingVersions] = React.useState(true);

  const [loadedExpansions, setLoadedExpansions] = React.useState({});
  const [loadingByVersion, setLoadingByVersion] = React.useState({});
  const [repoUpdatesByExpansion, setRepoUpdatesByExpansion] = React.useState({});
  const [processingStatusByExpansion, setProcessingStatusByExpansion] = React.useState({});

  const [expansionFormState, setExpansionFormState] = React.useState({ open: false, version: null, copyFrom: null });
  const [exportVersion, setExportVersion] = React.useState(null);
  const [attributesVersion, setAttributesVersion] = React.useState(null);
  const [externalExportsVersion, setExternalExportsVersion] = React.useState(null);
  const [deleteExpansion, setDeleteExpansion] = React.useState(null);
  const [detailsExpansion, setDetailsExpansion] = React.useState(null);
  const [rebuildExpansion, setRebuildExpansion] = React.useState(null);
  const [rebuildingURLs, setRebuildingURLs] = React.useState([]);
  const rebuildGuard = React.useRef(createRebuildGuard()).current;
  const [reindexTarget, setReindexTarget] = React.useState(null);
  const [clearProcessingVersion, setClearProcessingVersion] = React.useState(null);
  const { tasks: reindexWip, add: addReindexWip, check: checkReindexWip } = useQueuedTasks();
  const [expandedVersionKeys, setExpandedVersionKeys] = React.useState(new Set());
  const [rowMenu, setRowMenu] = React.useState({ anchorEl: null, version: null });
  const [expansionMenu, setExpansionMenu] = React.useState({ anchorEl: null, version: null, expansion: null });

  const fetchedRepoUpdatesRef = React.useRef(new Set());
  const expansionReadsRef = React.useRef({});
  const healthPollsRef = React.useRef({});
  const readHealthRef = React.useRef(null);
  const tableContainerRef = React.useRef(null);
  const loadedVersionsOnceRef = React.useRef(false);
  const refreshedVersionsRef = React.useRef(false);
  const processingStatusRef = React.useRef({});
  const processingPollsRef = React.useRef({});
  const processedCleanupRef = React.useRef({});
  const handledDeepLinkRef = React.useRef(false);

  const searchParams = React.useMemo(() => new URLSearchParams(location.search), [location.search]);
  const notificationVersion = searchParams.get('version_url') || searchParams.get('version') || searchParams.get('version_id');
  const notificationExpansion = searchParams.get('expansion_url') || searchParams.get('expansion') || searchParams.get('expansion_id');

  const fetchVersionsPage = (nextPage, nextPageSize) => {
    if (!baseRepoURL) return;
    setIsLoadingVersions(true);
    APIService.new()
      .overrideURL(baseRepoURL)
      .appendToUrl('versions/')
      .get(null, null, { verbose: true, includeSummary: true, limit: nextPageSize, page: nextPage, includeExternalExports: true, ...PROCESSING_QUERY_PARAMS })
      .then(response => {
        const _versions = Array.isArray(response?.data) ? response.data : [];
        // a later load (refresh or another page) re-reads cached expansions; the first load fetches them anyway
        refreshedVersionsRef.current = loadedVersionsOnceRef.current;
        loadedVersionsOnceRef.current = true;
        setVersions(_versions);
        setTotalCount(parseInt(response?.headers?.['num_found'] || _versions.length || 0));
      })
      .finally(() => setIsLoadingVersions(false));
  };

  React.useEffect(() => {
    setPage(1);
    fetchVersionsPage(1, pageSize);
  }, [baseRepoURL, refreshKey]);

  React.useEffect(() => {
    if (!baseRepoURL) {
      setHeadVersion(null);
      return;
    }
    if (isHeadVersion(repo)) {
      setHeadVersion(repo);
      return;
    }
    APIService.new()
      .overrideURL(baseRepoURL)
      .get(null, null, { includeSummary: true, ...PROCESSING_QUERY_PARAMS }, true)
      .then(response => {
        setHeadVersion(response?.data || response?.response?.data || null);
      });
  }, [baseRepoURL, repo]);

  const rawDisplayVersions = React.useMemo(() => {
    const normalizedHeadVersion = headVersion ? {
      ...headVersion,
      id: 'HEAD',
      version: 'HEAD',
      version_url: headVersion.url || headVersion.version_url || baseRepoURL
    } : null;
    const versionList = Array.isArray(versions) ? versions : [];
    const pagedVersions = page === 1
      ? [normalizedHeadVersion, ...versionList].filter(Boolean)
      : versionList.filter(version => !isHeadVersion(version));
    return headFirst(pagedVersions);
  }, [baseRepoURL, headVersion, page, versions]);

  const { versions: displayVersions } = useProcessingVersions(rawDisplayVersions);

  // which expansion is the default follows the version, which can change without its expansions being read again
  const expansionsByVersion = React.useMemo(() => Object.fromEntries(
    displayVersions.map(version => [version, loadedExpansions[getVersionKey(version)]])
      .filter(([, expansions]) => expansions)
      .map(([version, expansions]) => [getVersionKey(version), formatExpansions(version, expansions)])
  ), [displayVersions, loadedExpansions]);

  // a row's details span the whole table, which can be wider than a phone, so they are held to the visible width
  React.useLayoutEffect(() => {
    const element = tableContainerRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const update = () => element.style.setProperty(VISIBLE_WIDTH_VAR, `${element.clientWidth}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // onlyIfChanged: an answer with nothing new leaves the list alone, so a row someone closed isn't opened again by it
  const fetchExpansions = React.useCallback((version, force = false, onlyIfChanged = false) => {
    const versionKey = getVersionKey(version);
    if (!versionKey || (!force && (loadingByVersion[versionKey] || loadedExpansions[versionKey]))) return;

    const versionURL = getVersionEndpoint(version);
    if (!versionURL || !isCollectionURL(versionURL)) return;

    const read = (expansionReadsRef.current[versionKey] || 0) + 1;
    expansionReadsRef.current[versionKey] = read;
    setLoadingByVersion(prev => ({ ...prev, [versionKey]: true }));
    APIService.new()
      .overrideURL(versionURL)
      .appendToUrl('expansions/')
      .get(null, null, { includeSummary: true, verbose: true })
      .then(response => {
        // a read sent after a change has the newer answer, whichever lands first
        if (expansionReadsRef.current[versionKey] !== read) return;
        // a failed refresh keeps its cache; a failed first load caches an empty list, so it isn't retried in a loop
        const data = Array.isArray(response?.data) ? response.data : null;
        setLoadedExpansions(prev => ((data || !prev[versionKey]) && !(onlyIfChanged && isEqual(prev[versionKey], data))
          ? { ...prev, [versionKey]: data || [] } : prev));
        setLoadingByVersion(prev => ({ ...prev, [versionKey]: false }));
      });
  }, [loadedExpansions, loadingByVersion]);

  React.useEffect(() => {
    displayVersions.forEach(version => fetchExpansions(version));
  }, [displayVersions, fetchExpansions]);

  // once a later versions load lands, its cached rows' expansions are read again, so health is never older than
  // the version's summary; rows not cached yet are fetched by the effect above
  React.useEffect(() => {
    if (!refreshedVersionsRef.current) return;
    refreshedVersionsRef.current = false;
    if (!showMarks) return;
    displayVersions.forEach(version => {
      if (expansionsByVersion[getVersionKey(version)]) fetchExpansions(version, true);
    });
  }, [versions]);

  // what a version's line is about: its default expansion, or else its first
  const getDefaultExpansion = React.useCallback(version => {
    const versionExpansions = expansionsByVersion[getVersionKey(version)] || [];
    return find(versionExpansions, exp => exp.default || exp.auto) || versionExpansions[0] || null;
  }, [expansionsByVersion]);

  const fetchResolvedRepoUpdates = React.useCallback((version, expansion) => {
    if (!hasAccess || !expansion?.url || !expansion?.mnemonic) return;
    if (fetchedRepoUpdatesRef.current.has(expansion.url)) return;
    fetchedRepoUpdatesRef.current.add(expansion.url);

    const versionURL = getVersionEndpoint(version);
    APIService.new()
      .overrideURL(`${versionURL}expansions/${expansion.mnemonic}/resolved-repo-updates/`)
      .get()
      .then(response => {
        const data = response?.data || {};
        setRepoUpdatesByExpansion(prev => ({ ...prev, [expansion.url]: data }));
      });
  }, [hasAccess]);

  // Only fetch resolved-repo-updates for each visible row's default expansion,
  // not every expansion of every version.
  React.useEffect(() => {
    displayVersions.forEach(version => {
      const defaultExpansion = getDefaultExpansion(version);
      if (defaultExpansion) fetchResolvedRepoUpdates(version, defaultExpansion);
    });
  }, [displayVersions, expansionsByVersion, fetchResolvedRepoUpdates, getDefaultExpansion, repoUpdatesByExpansion]);

  // Auto-expand any row whose default expansion has something worth flagging
  // (resolved repo updates available, or stale) so the warning isn't hidden a click away.
  React.useEffect(() => {
    const toExpand = [];
    displayVersions.forEach(version => {
      const defaultExpansion = getDefaultExpansion(version);
      if (!defaultExpansion) return;
      const warning = getVersionWarning({
        showMarks, hasAccess, expansion: defaultExpansion, repoUpdates: repoUpdatesByExpansion[defaultExpansion.url],
        isStale: isStaleExpansion(defaultExpansion)
      });
      if (warning) toExpand.push(getVersionKey(version));
    });
    if (!toExpand.length) return;
    setExpandedVersionKeys(prev => {
      const next = new Set([...prev, ...toExpand]);
      return next.size === prev.size ? prev : next;
    });
  }, [displayVersions, getDefaultExpansion, hasAccess, repoUpdatesByExpansion, showMarks]);

  // When a version's row is expanded, fetch resolved-repo-updates for every one of
  // its expansions (not just the default) so the inline list can show full detail.
  React.useEffect(() => {
    expandedVersionKeys.forEach(versionKey => {
      const version = find(displayVersions, item => getVersionKey(item) === versionKey);
      if (!version) return;
      (expansionsByVersion[versionKey] || []).forEach(expansion => fetchResolvedRepoUpdates(version, expansion));
    });
    // repoUpdatesByExpansion: a rebuilt expansion's updates, once forgotten, are fetched again
  }, [expandedVersionKeys, expansionsByVersion, displayVersions, fetchResolvedRepoUpdates, repoUpdatesByExpansion]);

  React.useEffect(() => {
    if (handledDeepLinkRef.current) return;
    if (!displayVersions.length || !notificationVersion) return;
    const version = findVersionFromQuery(displayVersions, notificationVersion);
    if (!version) return;
    const versionExpansions = expansionsByVersion[getVersionKey(version)];
    if (!versionExpansions) return;

    handledDeepLinkRef.current = true;
    if (notificationExpansion) {
      const expansion = findExpansionFromQuery(versionExpansions, notificationExpansion);
      if (expansion) {
        setDetailsExpansion(expansion);
        return;
      }
    }
    if (versionExpansions.length) {
      setExpandedVersionKeys(prev => new Set([...prev, getVersionKey(version)]));
    }
  }, [displayVersions, expansionsByVersion, notificationExpansion, notificationVersion]);

  React.useEffect(() => {
    processingStatusRef.current = processingStatusByExpansion;
  }, [processingStatusByExpansion]);

  const clearProcessingPoll = React.useCallback(url => {
    if (!processingPollsRef.current[url]) return;
    window.clearInterval(processingPollsRef.current[url]);
    delete processingPollsRef.current[url];
  }, []);

  const clearProcessedCleanup = React.useCallback(url => {
    if (!processedCleanupRef.current[url]) return;
    window.clearTimeout(processedCleanupRef.current[url]);
    delete processedCleanupRef.current[url];
  }, []);

  const markExpansionProcessing = React.useCallback(url => {
    if (!url) return;
    clearProcessedCleanup(url);
    setProcessingStatusByExpansion(prev => {
      if (prev[url]?.state === 'processing') return prev;
      return { ...prev, [url]: { state: 'processing' } };
    });
  }, [clearProcessedCleanup]);

  // a rebuild keeps the expansion's URL, so what it was locked to is read again once it finishes
  const forgetRepoUpdates = React.useCallback(url => {
    if (!showMarks) return;
    fetchedRepoUpdatesRef.current.delete(url);
    setRepoUpdatesByExpansion(prev => withoutExpansionState(prev, url));
  }, [showMarks]);

  const markExpansionProcessed = React.useCallback((url, onlyIfTracked = false) => {
    if (!url) return;
    const currentState = processingStatusRef.current[url]?.state;
    if (onlyIfTracked && currentState !== 'processing') {
      clearProcessingPoll(url);
      return;
    }
    forgetRepoUpdates(url);
    clearProcessingPoll(url);
    clearProcessedCleanup(url);
    setProcessingStatusByExpansion(prev => ({ ...prev, [url]: { state: 'processed', processedAt: Date.now() } }));
    processedCleanupRef.current[url] = window.setTimeout(() => {
      setProcessingStatusByExpansion(prev => {
        if (!prev[url]) return prev;
        const next = { ...prev };
        delete next[url];
        return next;
      });
      delete processedCleanupRef.current[url];
    }, PROCESSED_CHIP_FADE_MS);
  }, [clearProcessedCleanup, clearProcessingPoll, forgetRepoUpdates]);

  React.useEffect(() => () => {
    Object.keys(processingPollsRef.current).forEach(clearProcessingPoll);
    Object.keys(processedCleanupRef.current).forEach(clearProcessedCleanup);
  }, [clearProcessedCleanup, clearProcessingPoll]);

  // false once the tab is gone, so an answer that comes back later starts no poll
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const refreshSelectedExpansions = React.useCallback(version => {
    if (version) fetchExpansions(version, true);
  }, [fetchExpansions]);

  const pollExpansionProcessing = React.useCallback((version, expansion) => {
    if (!expansion?.url) return;
    APIService.new().overrideURL(expansion.url + 'processing/').get(null, null, null, true).then(response => {
      if (response?.status !== 200) return;
      const isProcessing = parseProcessingValue(response?.data);
      if (isProcessing) {
        markExpansionProcessing(expansion.url);
        return;
      }
      markExpansionProcessed(expansion.url, true);
      refreshSelectedExpansions(version);
    });
  }, [markExpansionProcessed, markExpansionProcessing, refreshSelectedExpansions]);

  const ensureProcessingPoll = React.useCallback((version, expansion) => {
    if (!expansion?.url || processingPollsRef.current[expansion.url]) return;
    processingPollsRef.current[expansion.url] = window.setInterval(() => {
      pollExpansionProcessing(version, expansion);
    }, PROCESSING_POLL_INTERVAL_MS);
  }, [pollExpansionProcessing]);

  React.useEffect(() => {
    const activeProcessingUrls = new Set();
    Object.entries(expansionsByVersion).forEach(([versionKey, versionExpansions]) => {
      const version = find(displayVersions, item => getVersionKey(item) === versionKey);
      if (!version) return;
      versionExpansions.forEach(expansion => {
        if (!expansion?.url) return;
        if (isExpansionProcessing(expansion)) {
          activeProcessingUrls.add(expansion.url);
          markExpansionProcessing(expansion.url);
          ensureProcessingPoll(version, expansion);
          return;
        }
        clearProcessingPoll(expansion.url);
        markExpansionProcessed(expansion.url, true);
      });
    });
    Object.keys(processingPollsRef.current).forEach(url => {
      if (!activeProcessingUrls.has(url)) clearProcessingPoll(url);
    });
  }, [clearProcessingPoll, displayVersions, ensureProcessingPoll, expansionsByVersion, markExpansionProcessed, markExpansionProcessing]);

  // a version whose health is being checked is read again until it's there, the page is left or it has been long enough
  const checkingHealthVersions = showMarks ? displayVersions.filter(
    version => isCheckingHealth(version, findDefaultExpansion(version, expansionsByVersion[getVersionKey(version)]))
  ) : [];
  const checkingHealthURLs = map(checkingHealthVersions, 'expansion_url');
  readHealthRef.current = url => {
    const version = find(checkingHealthVersions, { expansion_url: url });
    if (version && !loadingByVersion[getVersionKey(version)]) fetchExpansions(version, true, true);
  };
  React.useEffect(() => {
    const polls = healthPollsRef.current;
    Object.keys(polls).filter(url => !checkingHealthURLs.includes(url)).forEach(url => {
      polls[url]();
      delete polls[url];
    });
    checkingHealthURLs.filter(url => !polls[url]).forEach(url => {
      polls[url] = pollHealth(() => readHealthRef.current(url), PROCESSING_POLL_INTERVAL_MS);
    });
  }, [checkingHealthURLs.join()]);
  React.useEffect(() => () => Object.values(healthPollsRef.current).forEach(stop => stop()), []);

  const onMarkExpansionDefault = (version, expansion) => {
    APIService.new().overrideURL(getVersionEndpoint(version)).put({ expansion_url: expansion.url }).then(response => {
      if (response?.status === 200) {
        // kept in the version itself, so that whatever default its next read has replaces this one
        const isSame = item => isHeadVersion(version) ? isHeadVersion(item) : getVersionKey(item) === getVersionKey(version);
        const withDefault = item => isSame(item) ? { ...item, expansion_url: expansion.url } : item;
        setHeadVersion(withDefault);
        setVersions(prev => prev.map(withDefault));
        setAlert({ severity: 'success', message: t('repo.default_expansion_updated') });
        onDataChange?.();
      } else if (!showRefusalNotice(response)) {
        setAlert({ severity: 'error', message: response?.data?.detail || response?.detail || t('repo.unable_set_default_expansion') });
      }
    });
  };

  const onDeleteExpansionSubmit = () => {
    if (!deleteExpansion?.url) return;
    GAService.recordActionEvent('Expansion', 'delete_expansion', deleteExpansion.mnemonic || deleteExpansion.url, {
      expansion: deleteExpansion.url
    });
    APIService.new().overrideURL(deleteExpansion.url).delete().then(response => {
      if (!response || response?.status === 204) {
        setDeleteExpansion(false);
        setAlert({ severity: 'success', message: t('repo.expansion_deleted') });
        refreshSelectedExpansions(deleteExpansion.__version);
        onDataChange?.();
      } else if (!showRefusalNotice(response)) {
        setAlert({ severity: 'error', message: response?.data?.detail || response?.detail || t('repo.unable_delete_expansion') });
      }
    });
  };

  const onRebuildExpansion = expansion => {
    // the API holds the request while the rebuild runs, so a second click would only get a 409
    if (!rebuildGuard.start(expansion.url)) return;
    setRebuildingURLs(rebuildGuard.list());
    // the row shows it processing even if the dialog is closed while the request waits
    markExpansionProcessing(expansion.url);
    GAService.recordActionEvent('Expansion', 'rebuild_expansion', expansion.mnemonic || expansion.url, {
      expansion: expansion.url
    });
    APIService.new().overrideURL(`${expansion.url}re-evaluate/`).post(null, null, {}, null, true).then(response => {
      rebuildGuard.finish(expansion.url);
      setRebuildingURLs(rebuildGuard.list());
      setRebuildExpansion(current => closeIfShowing(current, expansion.url));
      const outcome = getRebuildOutcome(response);
      if (!(outcome.severity === 'error' && showRefusalNotice(response)))
        setAlert({ severity: outcome.severity, message: outcome.detail || t(outcome.messageKey) });
      // the 204 answers once the rebuild ran, so what it's locked to is read again even if it was marked done early
      if (outcome.severity === 'success') forgetRepoUpdates(expansion.url);
      if (outcome.refresh) refreshSelectedExpansions(expansion.__version);
      else setProcessingStatusByExpansion(prev => withoutExpansionState(prev, expansion.url));
    });
  };

  // Editing HEAD means editing the repo itself, which is a route rather than the
  // version form — same destination as Manage Repository > Edit.
  const editVersion = version => {
    if(isHeadVersion(version)) history.push(`${baseRepoURL}edit`);
    else onEditVersion?.(version);
  };
  // A row's actions, and its expansions', write to its own version, so the open menu asks for that version's notices
  // (HEAD's for the HEAD row) and locks what they name (NoticeLocks); so does the external exports dialog, and the
  // rebuild dialog for its expansion's version
  const noticesURL = version => version && (isHeadVersion(version) ? baseRepoURL : version.version_url);
  const lockFor = useNoticeLocks(useResourceNotices(noticesURL(rowMenu.version || expansionMenu.version)));
  const exportsLockFor = useNoticeLocks(useResourceNotices(noticesURL(externalExportsVersion)));
  // the rebuild confirmation asks for its version's notices each time it opens, and its Rebuild waits for them
  const rebuildLookup = useResourceNoticeLookup(noticesURL(rebuildExpansion?.__version));
  const rebuildLock = useNoticeLocks(rebuildLookup.notices)('editExpansions');
  const compareVersion = version => {
    const previousVersionURL = getPreviousVersionURL(version);
    if (previousVersionURL) {
      GAService.recordActionEvent('Version Compare', 'compare_with_previous', version.short_code || version.id, {
        version1: previousVersionURL,
        version2: version.version_url || version.url,
        resource: 'collection'
      });
      history.push(`${baseRepoURL}compare-versions?version1=${previousVersionURL}&version2=${version.version_url || version.url}`);
    }
  };

  const copyVersionURL = version => {
    copyToClipboard(toFullAPIURL(version.version_url || version.url));
    setAlert({ severity: 'success', message: t('repo.copied_version_url') });
  };

  const computeSummary = version => {
    GAService.recordActionEvent('Version Summary', 'refresh_repo_summary', version.short_code || version.id, {
      version: version.version_url || version.url,
      resource: 'collection'
    });
    APIService.new().overrideURL(version.version_url).appendToUrl('summary/').put().then(response => {
      if (response.detail || response.error)
        setAlert({ severity: 'error', message: formatError(response.detail || response.error, t('common.generic_error')) });
      else if (response.status === 202)
        setAlert({ severity: 'success', message: t('repo.summary_request_queued') });
      else
        setAlert({ severity: 'warning', message: t('repo.summary_request_submitted') });
    });
  };

  const onExternalExportsChange = updatedVersion => {
    onDataChange?.(updatedVersion);
  };

  const getReindexKey = (targetUrl, contentType) => `${targetUrl}:${contentType}`;
  const closeReindexDialog = result => {
    const target = reindexTarget;
    setReindexTarget(null);
    if (!target || !result) return;
    if (result.taskId || result.status === 409)
      addReindexWip(getReindexKey(target.targetUrl, target.contentType), result.taskId);
  };

  const toggleVersionExpand = version => {
    const versionKey = getVersionKey(version);
    setExpandedVersionKeys(prev => {
      const next = new Set(prev);
      if (next.has(versionKey)) next.delete(versionKey);
      else next.add(versionKey);
      return next;
    });
  };

  // a rebuild can start elsewhere after the expansions were read (or before they're in), so whether the default the
  // version names is being built is asked again when the menu opens; when it is, Release waits at once, its processing
  // is polled from there, and the version's expansions are read again
  const openRowMenu = (event, version) => {
    setRowMenu({ anchorEl: event.currentTarget, version });
    const url = version?.expansion_url;
    if (!url || processingStatusRef.current[url]?.state === 'processing') return;
    APIService.new().overrideURL(url + 'processing/').get(null, null, null, true).then(response => {
      if (!mountedRef.current || response?.status !== 200 || !parseProcessingValue(response.data)) return;
      markExpansionProcessing(url);
      ensureProcessingPoll(version, { url });
      fetchExpansions(version, true, true);
    });
  };
  const closeRowMenu = () => setRowMenu({ anchorEl: null, version: null });
  const openExpansionMenu = (event, version, expansion) => {
    setExpansionMenu({ anchorEl: event.currentTarget, version, expansion });
    checkReindexWip(['concepts', 'mappings'].map(contentType => getReindexKey(expansion.url, contentType)));
  };
  const closeExpansionMenu = () => setExpansionMenu({ anchorEl: null, version: null, expansion: null });

  const buildRowMenuItems = version => {
    const versionKey = getVersionKey(version);
    const isHead = isHeadVersion(version);
    const released = Boolean(version.released);
    const versionExpansions = expansionsByVersion[versionKey] || [];
    const canDeleteVersion = !isHead && !released && versionExpansions.length === 0;
    const processing = isVersionProcessing(version);
    const processingReason = t('repo.action_disabled_while_processing');
    // by the URL the version names, so a status read before its expansions are in counts
    const defaultExpansion = findDefaultExpansion(version, versionExpansions) || { url: version.expansion_url };
    // HEAD is never released, so it waits for nothing
    const releaseWait = isHead ? null : getReleaseWait(t, version, Boolean(version.expansion_url) && getExpansionProcessingState(defaultExpansion) === 'processing');
    const exportPending = processing && !isExportAvailable(version);
    // Compare reads the version's content, which isn't there until seeding ends.
    const seedPending = processing && !areSeedStagesComplete(version);

    const items = [
      { key: 'explore', label: t('repo.explore_version'), icon: <VisibilityIcon />, onClick: () => onVersionChange?.(version) },
      { key: 'attributes', label: t('common.view_attributes'), icon: <AttributesIcon />, onClick: () => setAttributesVersion(version) },
      { key: 'copy', label: t('common.copy_api_url'), icon: <CopyIcon />, onClick: () => copyVersionURL(version) },
      { key: 'export', label: t('repo.export_version'), icon: <ExportIcon />, disabled: !isLoggedIn() || exportPending, tooltip: exportPending ? t('repo.export_not_ready_tooltip') : undefined, onClick: () => setExportVersion(version) },
      { key: 'external-exports', label: t('repo.external_exports'), icon: <ExternalExportIcon />, disabled: !isLoggedIn() || isHead, onClick: () => setExternalExportsVersion(version) },
      { key: 'compare', label: t('repo.compare_with_previous'), icon: <OpenInNewIcon />, disabled: !getPreviousVersionURL(version) || seedPending, tooltip: seedPending ? t('repo.action_disabled_until_seeded') : undefined, onClick: () => compareVersion(version) },
      { divider: true },
      { key: 'new-expansion', label: t('repo.new_expansion'), icon: <AddIcon />, disabled: processing, tooltip: processing ? processingReason : undefined, onClick: () => setExpansionFormState({ open: true, version, copyFrom: null }) },
      { key: 'manage-expansions', label: t('repo.expansions'), icon: <ExpansionIcon />, disabled: !versionExpansions.length, onClick: () => toggleVersionExpand(version) }
    ];

    if (hasAccess) {
      items.push(
        { divider: true },
        { key: 'edit', label: t('common.edit'), icon: <EditIcon />, disabled: !isHead && processing, tooltip: (!isHead && processing) ? processingReason : undefined, lock: lockFor(isHead ? 'editRepo' : 'editVersion'), onClick: () => editVersion(version) },
        { key: 'release', label: released ? t('repo.unrelease_version') : t('repo.release_version'), icon: <ReleaseIcon />, disabled: isHead || processing || Boolean(releaseWait), tooltip: releaseWait || (processing ? processingReason : undefined), lock: isHead ? null : lockFor('releaseVersion'), onClick: () => onReleaseVersion?.(version) },
        { key: 'recompute-summary', label: t('repo.recompute_summary'), icon: <SummaryIcon />, disabled: processing, tooltip: processing ? processingReason : undefined, onClick: () => computeSummary(version) }
      );
    }

    if (isStaffUser() && processing) {
      items.push(
        { divider: true },
        { key: 'clear-processing', label: t('repo.clear_processing'), icon: <ClearProcessingIcon />, onClick: () => setClearProcessingVersion(version) }
      );
    }

    if (hasAccess) {
      items.push(
        { divider: true },
        { key: 'delete', label: t('repo.delete_repo_version'), icon: <DeleteIcon />, disabled: !canDeleteVersion || processing, tooltip: processing ? processingReason : undefined, lock: canDeleteVersion ? lockFor('deleteVersion') : null, danger: true, onClick: () => onDeleteVersion?.(version) }
      );
    }

    return items;
  };

  const buildExpansionMenuItems = () => {
    const { version, expansion } = expansionMenu;
    if (!version || !expansion) return [];

    const processing = isExpansionProcessing(expansion) || isVersionProcessing(version) ||
      getExpansionProcessingState(expansion) === 'processing';
    const processingReason = t('repo.action_disabled_while_processing');

    const items = [];
    if (!expansion.default) {
      items.push({ key: 'set-default', label: t('repo.set_as_default'), disabled: processing, tooltip: processing ? processingReason : undefined, lock: lockFor('editExpansions'), onClick: () => onMarkExpansionDefault(version, expansion) });
    }
    items.push(
      { key: 'create-similar', label: t('repo.create_similar'), disabled: processing, tooltip: processing ? processingReason : undefined, onClick: () => {
        GAService.recordActionEvent('Expansion', 'create_similar_expansion', expansion.mnemonic || expansion.url, { expansion: expansion.url });
        setExpansionFormState({ open: true, version, copyFrom: expansion });
      } },
      { key: 'rebuild', label: t('repo.rebuild'), disabled: processing, tooltip: processing ? processingReason : undefined, lock: lockFor('editExpansions'), onClick: () => setRebuildExpansion({ ...expansion, __version: version }) },
      { key: 'details', label: t('common.details'), onClick: () => setDetailsExpansion(expansion) }
    );
    if (isStaffUser()) {
      [
        { contentType: 'concepts', label: t('repo.reindex_concepts') },
        { contentType: 'mappings', label: t('repo.reindex_mappings') }
      ].forEach(({ contentType, label }) => {
        const wip = reindexWip[getReindexKey(expansion.url, contentType)];
        items.push({
          key: `reindex-${contentType}`,
          label,
          disabled: Boolean(wip) || processing,
          tooltip: wip
            ? (wip.taskId ? t('repo.reindex_in_progress_tooltip_with_id', { id: wip.taskId }) : t('repo.reindex_in_progress_tooltip'))
            : (processing ? processingReason : undefined),
          onClick: () => setReindexTarget({ targetUrl: expansion.url, repoId: expansion.mnemonic, contentType, indexPath: 'index' })
        });
      });
    }
    items.push(
      { key: 'delete', label: t('common.delete_label'), danger: true, disabled: Boolean(expansion.default) || processing, tooltip: processing ? processingReason : undefined, lock: expansion.default ? null : lockFor('editExpansions'), onClick: () => setDeleteExpansion({ ...expansion, __version: version }) }
    );
    return items;
  };

  const getExpansionProcessingState = React.useCallback(
    expansion => processingStatusByExpansion[expansion.url]?.state || (isExpansionProcessing(expansion) ? 'processing' : null),
    [processingStatusByExpansion]
  );

  /* a version's counts come from its default expansion when it has one (see expansionCounts.js) */
  const getVersionCounts = React.useCallback(version => {
    const expansionSummary = get(getDefaultExpansion(version), 'summary');
    return {
      concepts: getVersionCount(expansionSummary, version?.summary, 'concepts'),
      mappings: getVersionCount(expansionSummary, version?.summary, 'mappings')
    };
  }, [getDefaultExpansion]);

  const getVersionSummary = React.useCallback(version => {
    const defaultExpansion = getDefaultExpansion(version);
    const fromExpansion = key => get(defaultExpansion, `summary.${key}`) ?? get(version, `summary.${key}`);
    const counts = getVersionCounts(version);
    return {
      // RepoContentSummary shows these keys; getVersionCountLabels says what each count is
      active_concepts: counts.concepts.total,
      active_mappings: counts.mappings.total,
      active_references: fromExpansion('active_references'),
      expansions: get(version, 'summary.expansions')
    };
  }, [getDefaultExpansion, getVersionCounts]);

  const getVersionCountLabels = version => {
    const counts = getVersionCounts(version);
    return { concepts: getCountLabel(t, 'concepts', counts.concepts), mappings: getCountLabel(t, 'mappings', counts.mappings) };
  };

  const renderVersionRow = version => {
    const versionKey = getVersionKey(version);
    const isHead = isHeadVersion(version);
    const released = Boolean(version.released);
    const versionExpansions = expansionsByVersion[versionKey] || [];
    // with the marks, a refresh keeps showing what is cached rather than a spinner
    const versionLoading = loadingByVersion[versionKey] && !(showMarks && versionExpansions.length);
    const defaultExpansion = getDefaultExpansion(version);
    const expansionUpdates = defaultExpansion ? repoUpdatesByExpansion[defaultExpansion.url] : null;
    const warning = getVersionWarning({
      showMarks, hasAccess, expansion: defaultExpansion, repoUpdates: expansionUpdates, isStale: isStaleExpansion(defaultExpansion)
    });
    // only the version's own default expansion carries its health
    const healthExpansion = findDefaultExpansion(version, versionExpansions);
    const healthStatus = showMarks ? getVersionHealthStatus(version, healthExpansion) : null;
    const expanded = expandedVersionKeys.has(versionKey);
    const isRowMenuOpen = Boolean(rowMenu.anchorEl) && getVersionKey(rowMenu.version) === versionKey;
    const processingExpansionsCount = versionExpansions.filter(
      expansion => getExpansionProcessingState(expansion) === 'processing'
    ).length;
    const expansionsLabel = versionExpansions.length > 1
      ? t('repo.show_expansions', { count: versionExpansions.length })
      : t('repo.expansions');

    return (
      <React.Fragment key={versionKey}>
        <TableRow hover selected={isRowMenuOpen} sx={menuOpenRowSx}>
          <TableCell sx={bodyCellSx}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
              <MuiButton
                size="small"
                onClick={() => onVersionChange?.(version)}
                sx={{ minWidth: 0, p: 0, textTransform: 'none', fontWeight: 700 }}
              >
                {getVersionLabel(version)}
              </MuiButton>
              <ProcessingFlag entity={version} />
              <VerifiedChip version={version} />
              <Chip
                size="small"
                variant="outlined"
                icon={<DefaultIcon sx={{ fontSize: '14px !important' }} />}
                label={t('repo.default_expansion_label', { expansion: getDefaultExpansionLabel(t, version, expansionsByVersion[versionKey]) })}
                sx={{ height: '22px', fontWeight: 600 }}
              />
            </Stack>
            {version.description && (
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}>
                {version.description}
              </Typography>
            )}
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}>
              {version.created_on ? formatDate(version.created_on) : ''}{version.created_by ? ` · ${version.created_by}` : ''}
            </Typography>
          </TableCell>
          <TableCell sx={bodyCellSx}>
            <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
              <RepoContentSummary summary={getVersionSummary(version)} labels={getVersionCountLabels(version)} stats={VERSION_STATS} summaries={map(displayVersions, getVersionSummary)} />
              {versionLoading && <CircularProgress size={14} />}
              {!versionLoading && versionExpansions.length > 0 && (
                <Tooltip title={processingExpansionsCount ? t('repo.expansions_processing', { count: processingExpansionsCount }) : ''}>
                  <Chip
                    size="small"
                    variant="outlined"
                    color={processingExpansionsCount ? 'warning' : 'primary'}
                    icon={expanded ? <CollapseIcon sx={{ fontSize: '16px !important' }} /> : <ExpandIcon sx={{ fontSize: '16px !important' }} />}
                    label={processingExpansionsCount ? (
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                        <span>{expansionsLabel}</span>
                        <ProcessingIcon sx={{ fontSize: '14px !important', animation: 'ocl-spin 1.6s linear infinite' }} />
                      </Stack>
                    ) : expansionsLabel}
                    onClick={() => toggleVersionExpand(version)}
                    sx={{ height: '24px', cursor: 'pointer', fontWeight: 600 }}
                  />
                </Tooltip>
              )}
            </Stack>
          </TableCell>
          <TableCell sx={bodyCellSx}>
            <VersionStatusIndicator isHead={isHead} released={released} retired={version.retired} />
            {getHealthChips(healthStatus, healthExpansion?.health).length > 0 && (
              <Box sx={{ mt: 0.5 }}>
                <ExpansionHealthChip
                  status={healthStatus}
                  health={healthExpansion?.health}
                  onClick={healthExpansion ? () => setDetailsExpansion(healthExpansion) : undefined}
                />
              </Box>
            )}
            <ProcessingProgress version={version} />
          </TableCell>
          <TableCell sx={{ ...bodyCellSx, width: '1%' }}>
            {warning && (
              <Tooltip title={t(warning.key, { count: warning.count })}>
                <IconButton
                  size="small"
                  onClick={() => defaultExpansion && setRebuildExpansion({ ...defaultExpansion, __version: version })}
                >
                  {warning.icon === 'warning' ? <WarningIcon fontSize="small" color="warning" /> : <InfoIcon fontSize="small" color="info" />}
                </IconButton>
              </Tooltip>
            )}
          </TableCell>
          <TableCell align="right" sx={{ ...bodyCellSx, width: '1%', whiteSpace: 'nowrap' }}>
            {hasAccess && (
              <IconButton size="small" onClick={event => openRowMenu(event, version)}>
                <MoreVertIcon fontSize="small" />
              </IconButton>
            )}
          </TableCell>
        </TableRow>
        <TableRow>
          <TableCell
            colSpan={5}
            sx={[{ p: 0, borderColor: 'surface.nv80' }, expanded ? { borderBottom: '1px solid' } : { borderBottom: 0 }]}
          >
            <Collapse in={expanded} timeout="auto" unmountOnExit>
              <Box sx={{ px: 2, py: 1, backgroundColor: 'surface.n96', ...(showMarks ? { position: 'sticky', left: 0, maxWidth: `var(${VISIBLE_WIDTH_VAR}, none)` } : {}) }}>
                <RowList
                  expansions={versionExpansions}
                  loading={versionLoading}
                  isStale={isStaleExpansion}
                  processingState={getExpansionProcessingState}
                  getStageVersion={expansion => (expansion.default || expansion.auto) ? version : null}
                  isMenuOpen={expansion => Boolean(expansionMenu.anchorEl) && expansionMenu.expansion?.url === expansion.url}
                  getRepoUpdates={expansion => repoUpdatesByExpansion[expansion.url]}
                  onSelectExpansion={expansion => setDetailsExpansion(expansion)}
                  onOpenExpansionMenu={(event, expansion) => openExpansionMenu(event, version, expansion)}
                  onRebuild={expansion => setRebuildExpansion({ ...expansion, __version: version })}
                  onCreateSimilar={expansion => {
                    GAService.recordActionEvent('Expansion', 'create_similar_expansion', expansion.mnemonic || expansion.url, { expansion: expansion.url });
                    setExpansionFormState({ open: true, version, copyFrom: expansion });
                  }}
                  version={version}
                  canEdit={hasAccess}
                />
              </Box>
            </Collapse>
          </TableCell>
        </TableRow>
      </React.Fragment>
    );
  };

  // the open details window follows the list, so a health that comes shows there too
  const shownDetails = detailsExpansion &&
    (find(Object.values(expansionsByVersion).flat(), { url: detailsExpansion.url }) || detailsExpansion);
  const versionsCount = totalCount || displayVersions.length;
  const countLabel = `${versionsCount.toLocaleString()} ${t('repo.versions').toLowerCase()}`;
  const isLoading = loading || isLoadingVersions;

  const handleChangePage = (event, nextPageIndex) => {
    const nextPage = nextPageIndex + 1;
    setPage(nextPage);
    fetchVersionsPage(nextPage, pageSize);
  };

  const handleChangeRowsPerPage = event => {
    const nextPageSize = parseInt(event.target.value, 10);
    setPage(1);
    setPageSize(nextPageSize);
    fetchVersionsPage(1, nextPageSize);
  };

  return (
    <Box sx={{ height: 'calc(var(--app-height) - 268px)', overflow: 'hidden', display: 'flex', flexDirection: 'column', backgroundColor: 'background.paper', borderBottomLeftRadius: '10px' }}>
      <Toolbar
        sx={{
          bgcolor: 'background.paper',
          borderBottom: '1px solid',
          borderColor: 'divider',
          minHeight: '48px !important',
          pl: { sm: 1 },
          pr: { xs: 1, sm: 1 }
        }}
      >
        <Typography sx={{ fontSize: 'inherit', marginLeft: '8px' }} variant="h6" component="div">
          {countLabel}
        </Typography>
      </Toolbar>
      <TableContainer ref={tableContainerRef} sx={{ flex: 1, minHeight: 0 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell sx={headerCellSx}>{t('common.id')}</TableCell>
              <TableCell sx={headerCellSx}>{t('common.content_summary')}</TableCell>
              <TableCell sx={headerCellSx}>{t('common.status')}</TableCell>
              <TableCell sx={headerCellSx} />
              <TableCell align="right" sx={headerCellSx}>{t('common.actions')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && [1, 2, 3].map(index => (
              <TableRow key={index}>
                <TableCell colSpan={5} sx={bodyCellSx}><Skeleton height={32} /></TableCell>
              </TableRow>
            ))}
            {!isLoading && displayVersions.map(renderVersionRow)}
            {!isLoading && displayVersions.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} sx={bodyCellSx}>
                  <Alert severity="info">{t('repo.no_versions_found')}</Alert>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        rowsPerPageOptions={[10, 25, 50, 100]}
        component="div"
        count={versionsCount}
        rowsPerPage={pageSize || REPO_VERSIONS_PAGE_SIZE}
        page={Math.max((page || 1) - 1, 0)}
        onPageChange={handleChangePage}
        onRowsPerPageChange={handleChangeRowsPerPage}
        showFirstButton
        showLastButton
        sx={{
          width: '100%',
          borderTop: '1px solid',
          borderColor: 'divider',
          '.MuiToolbar-root': { height: '40px', minHeight: '40px' },
          '& .MuiTablePagination-actions svg': { color: 'surface.contrastText' },
          '& .MuiTablePagination-actions .Mui-disabled.MuiIconButton-root svg': { color: 'rgba(0, 0, 0, 0.26)' }
        }}
      />

      <RepoVersionRowMenu
        anchorEl={rowMenu.anchorEl}
        open={Boolean(rowMenu.anchorEl)}
        onClose={closeRowMenu}
        items={rowMenu.version ? buildRowMenuItems(find(displayVersions, item => getVersionKey(item) === getVersionKey(rowMenu.version)) || rowMenu.version) : []}
      />

      <RepoVersionRowMenu
        anchorEl={expansionMenu.anchorEl}
        open={Boolean(expansionMenu.anchorEl)}
        onClose={closeExpansionMenu}
        items={buildExpansionMenuItems()}
      />

      {Boolean(attributesVersion) && (
        <EntityAttributesDialog
          fields={getVersionAttributeFields(attributesVersion, t)}
          entity={attributesVersion}
          open={Boolean(attributesVersion)}
          onClose={() => setAttributesVersion(null)}
        />
      )}
      {Boolean(exportVersion) && (
        <VersionExportDialog
          version={exportVersion}
          canEdit={hasAccess}
          open={Boolean(exportVersion)}
          onClose={() => setExportVersion(null)}
          titleKey="repo.export_collection_version_title"
        />
      )}
      {Boolean(externalExportsVersion) && (
        <ExternalExportsDialog
          version={externalExportsVersion}
          canEdit={hasAccess}
          lock={exportsLockFor('manageExternalExports')}
          open={Boolean(externalExportsVersion)}
          onClose={() => setExternalExportsVersion(null)}
          onChange={onExternalExportsChange}
        />
      )}
      <ExpansionForm
        open={expansionFormState.open}
        onClose={() => setExpansionFormState({ open: false, version: null, copyFrom: null })}
        version={expansionFormState.version}
        versions={displayVersions}
        copyFrom={expansionFormState.copyFrom}
        onSubmitSuccess={() => {
          refreshSelectedExpansions(expansionFormState.version);
          onDataChange?.();
        }}
      />
      <ExpansionDetailsDialog
        expansion={shownDetails}
        onClose={() => setDetailsExpansion(false)}
      />
      <RebuildExpansionDialog
        expansion={rebuildExpansion}
        lock={rebuildLock}
        pending={rebuildLookup.pending}
        rebuilding={Boolean(rebuildExpansion?.url) && rebuildingURLs.includes(rebuildExpansion.url)}
        onClose={() => setRebuildExpansion(false)}
        onRebuild={onRebuildExpansion}
        onCreateSimilar={expansion => {
          setRebuildExpansion(false);
          setExpansionFormState({ open: true, version: expansion.__version, copyFrom: expansion });
        }}
      />
      <DeleteEntityDialog
        open={deleteExpansion}
        onClose={() => setDeleteExpansion(false)}
        onSubmit={onDeleteExpansionSubmit}
        entityType={t('repo.collection_expansion')}
        entityId={deleteExpansion?.mnemonic || ''}
        relationship=""
        associationsLabel={t('repo.concepts_and_mappings')}
        warning={false}
      />
      {Boolean(clearProcessingVersion) && (
        <ClearProcessingDialog
          version={clearProcessingVersion}
          open={Boolean(clearProcessingVersion)}
          onClose={() => setClearProcessingVersion(null)}
          onCleared={() => fetchVersionsPage(page, pageSize)}
        />
      )}
      {Boolean(reindexTarget) && (
        <ReindexVersionDialog
          open={Boolean(reindexTarget)}
          targetUrl={reindexTarget.targetUrl}
          repoId={reindexTarget.repoId}
          contentType={reindexTarget.contentType}
          indexPath={reindexTarget.indexPath}
          label={reindexTarget.contentType === 'mappings' ? t('repo.reindex_mappings') : t('repo.reindex_concepts')}
          onClose={closeReindexDialog}
        />
      )}
    </Box>
  );
};

export default CollectionVersionsTab;
