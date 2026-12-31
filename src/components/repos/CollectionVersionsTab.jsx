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
import useMediaQuery from '@mui/material/useMediaQuery';
import {
  AspectRatio as ExpansionIcon,
  CheckCircleOutlined as DefaultIcon,
  ExpandLess as CollapseIcon,
  ExpandMore as ExpandIcon,
  InfoOutlined as InfoIcon,
  MoreVert as MoreVertIcon,
  OpenInNew as CompareIcon,
  Sync as ProcessingIcon,
  WarningAmberOutlined as WarningIcon
} from '@mui/icons-material';
import find from 'lodash/find';
import get from 'lodash/get';
import map from 'lodash/map';

import APIService from '../../services/APIService';
import {
  copyToClipboard,
  currentUserHasAccess,
  dropVersion,
  formatDate,
  headFirst,
  isStaffUser,
  toFullAPIURL
} from '../../common/utils';
import { getOwnExpansionWriteURL, getOwnRepoWriteURL, getOwnVersionURL } from '../../common/ownAnswer';
import { OperationsContext } from '../app/LayoutContext';
import DeleteEntityDialog from '../common/DeleteEntityDialog';
import EntityAttributesDialog from '../common/EntityAttributesDialog';
import ExpansionForm from './ExpansionForm';
import NewExpansion from './NewExpansion';
import VersionIcon from '@mui/icons-material/AccountTreeOutlined';
import { COPY, NONE, isHeadDefault, isLatestFromHeadDefault, isReleaseCreate } from './newExpansionPresets';
import ExpansionDetailsDialog from './ExpansionDetailsDialog';
import ExpansionsUnderVersions from './ExpansionsUnderVersions';
import ExpansionRowListWithoutMarks from './ExpansionRowListWithoutMarks';
import {
  BuildFailedChip, ComparisonChip, MarkChip, RepoVersionTags, getComparisonWaitLine, getNewExpansionLabel, getWaitReason, sayPhrase, showsBuildFailed
} from './ExpansionChips';
import { createBuildReadGuard, findDefaultExpansion, getDefaultExpansionLabel, getReleaseWait, isDefaultBuildFailed } from './defaultExpansion';
import { getDefaultExpansionHealthStatus, isCheckingHealth, pollHealth } from './expansionHealth';
import { getVersionWarning, showsExpansionMarks } from './expansionMarks';
import { EXPANSIONS_QUERY, applyExpansionsRead, shouldReadExpansions, withCreatedExpansion } from './expansionReads';
import { NEW_EXPANSION, REFERENCES, SIMILAR, getMarkWords } from './markWords';
import { withRepoUpdatesRead } from './releaseUpdates';
import useReleaseExpansion from './useReleaseExpansion';
import ExternalExportsDialog from './ExternalExportsDialog';
import ClearProcessingDialog from './ClearProcessingDialog';
import ProcessingFlag from './ProcessingFlag';
import ProcessingChip from '../common/ProcessingChip';
import VerifiedChip from './VerifiedChip';
import RepoContentSummary, { VERSION_STATS } from './RepoContentSummary';
import { getExpansionCount, getVersionCount, getCountLabel } from './expansionCounts';
import ProcessingProgress from './ProcessingProgress';
import RebuildExpansionDialog from './RebuildExpansionDialog';
import { closeIfShowing, createRebuildGuard, getRebuildNotices, getRebuildOutcome, withoutExpansionState } from './rebuildExpansion';
import ReindexVersionDialog from './ReindexVersionDialog';
import RepoVersionRowMenu, { getExpansionMenuItems, getVersionMenuItems } from './RepoVersionRowMenu';
import { useNoticeLocks } from '../common/NoticeLocks';
import { useResourceNoticeLookup, useResourceNotices } from '../common/useNotices';
import { showRefusalNotice } from '../common/LimitNotice';
import VersionExportDialog from './VersionExportDialog';
import VersionStatusIndicator from './VersionStatusIndicator';
import GAService from '../../services/GAService';
import { PROCESSING_POLL_INTERVAL_MS, useProcessingVersions } from '../../hooks/useProcessingState';
import useQueuedTasks from '../../hooks/useQueuedTasks';
import { PROCESSING_QUERY_PARAMS, isProcessing as isExpansionProcessing, isVersionProcessing } from './processingStages';
import { readExpansion, readProcessing } from '../../hooks/useDefaultExpansionProcessing';
import {
  REPO_VERSIONS_PAGE_SIZE,
  bodyCellSx,
  formatCount,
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

// what a version expands itself into when it's created: an auto-expansion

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
  route,
  loading,
  refreshKey,
  onVersionChange,
  onEditVersion,
  onReleaseVersion,
  onDeleteVersion,
  onDataChange
}) => {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const history = useHistory();
  const { setAlert, toggles } = React.useContext(OperationsContext);
  // with the marks on, every expansion is listed under its version (ExpansionsUnderVersions); off, it's the table of versions
  const showMarks = showsExpansionMarks(toggles);
  const isPhone = useMediaQuery(theme => theme.breakpoints.down('sm'));
  const hasAccess = currentUserHasAccess();
  const baseRepoURL = dropVersion(repo?.version_url || repo?.url || '');

  // A write goes only to one of the page's own versions, or an expansion of one, as does a dialog that writes
  const isOwn = version => Boolean(getOwnRepoWriteURL(route, version));
  const refuse = () => setAlert({ severity: 'error', message: t('common.generic_error') });
  const ifOwn = callback => version => isOwn(version) ? callback?.(version) : refuse();

  const [headVersion, setHeadVersion] = React.useState(isHeadVersion(repo) ? repo : null);
  const [versions, setVersions] = React.useState([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(REPO_VERSIONS_PAGE_SIZE);
  const [isLoadingVersions, setIsLoadingVersions] = React.useState(true);

  // each version's expansions as read, and the versions whose read failed, by version key (expansionReads.js)
  const [expansionReads, setExpansionReads] = React.useState({ loaded: {}, failed: {} });
  const loadedExpansions = expansionReads.loaded;
  // a default expansion's build_failed_at read since its version's list, by URL, until a build of it starts or ends
  const [buildReads, setBuildReads] = React.useState({});
  const buildReadGuardRef = React.useRef(createBuildReadGuard());
  const [loadingByVersion, setLoadingByVersion] = React.useState({});
  const [repoUpdatesByExpansion, setRepoUpdatesByExpansion] = React.useState({});
  const [processingStatusByExpansion, setProcessingStatusByExpansion] = React.useState({});

  const [expansionFormState, setExpansionFormState] = React.useState({ open: false, version: null, copyFrom: null });
  // with the marks on, the New Expansion screen: the version it's for, and {base, preset} it opens with (newExpansionPresets.js)
  const [newExpansionState, setNewExpansionState] = React.useState({ open: false, version: null, start: null });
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

  // force: a refresh or a retry. onlyIfChanged: an answer with nothing new leaves the list alone, so a row someone
  // closed isn't opened again by it
  const fetchExpansions = React.useCallback((version, force = false, onlyIfChanged = false) => {
    const versionKey = getVersionKey(version);
    if (!shouldReadExpansions(expansionReads, loadingByVersion, versionKey, force)) return;

    const versionURL = getVersionEndpoint(version);
    if (!versionURL || !isCollectionURL(versionURL)) return;

    const read = (expansionReadsRef.current[versionKey] || 0) + 1;
    expansionReadsRef.current[versionKey] = read;
    setLoadingByVersion(prev => ({ ...prev, [versionKey]: true }));
    APIService.new()
      .overrideURL(versionURL)
      .appendToUrl('expansions/')
      .get(null, null, EXPANSIONS_QUERY)
      .then(response => {
        // a read sent after a change has the newer answer, whichever lands first
        if (expansionReadsRef.current[versionKey] !== read) return;
        // a failed read isn't taken as no expansions: the version says so and offers a retry
        setExpansionReads(prev => applyExpansionsRead(prev, versionKey, Array.isArray(response?.data) ? response.data : null, onlyIfChanged));
        setLoadingByVersion(prev => ({ ...prev, [versionKey]: false }));
      });
  }, [expansionReads, loadingByVersion]);

  React.useEffect(() => {
    displayVersions.forEach(version => fetchExpansions(version));
  }, [displayVersions, fetchExpansions]);

  // once a later versions load lands, its cached rows' expansions are read again, so health is never older than
  // the version's summary, and those that couldn't be read are tried again; rows not read yet are fetched by the
  // effect above
  React.useEffect(() => {
    if (!refreshedVersionsRef.current) return;
    refreshedVersionsRef.current = false;
    if (!showMarks) return;
    displayVersions.forEach(version => {
      const versionKey = getVersionKey(version);
      if (expansionsByVersion[versionKey] || expansionReads.failed[versionKey]) fetchExpansions(version, true);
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
    // raw, so a failed read isn't taken for no updates: the last answer stays, or the releases count as not read
    APIService.new()
      .overrideURL(`${versionURL}expansions/${expansion.mnemonic}/resolved-repo-updates/`)
      .get(null, null, {}, true)
      .then(response => setRepoUpdatesByExpansion(prev => withRepoUpdatesRead(prev, expansion.url, response)));
  }, [hasAccess]);

  // Only fetch resolved-repo-updates for each visible row's default expansion,
  // not every expansion of every version. With the marks on, a newer release is news on HEAD's only.
  React.useEffect(() => {
    displayVersions.forEach(version => {
      if (showMarks && !isHeadVersion(version)) return;
      const defaultExpansion = getDefaultExpansion(version);
      if (defaultExpansion) fetchResolvedRepoUpdates(version, defaultExpansion);
    });
  }, [displayVersions, expansionsByVersion, fetchResolvedRepoUpdates, getDefaultExpansion, repoUpdatesByExpansion, showMarks]);

  // Auto-expand any row whose default expansion has something worth flagging
  // (resolved repo updates available, or stale) so the warning isn't hidden a click away. With the marks on, every
  // expansion is listed already.
  React.useEffect(() => {
    if (showMarks) return;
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
    if (showMarks) return;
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
    buildReadGuardRef.current.invalidate(url);
    setBuildReads(prev => withoutExpansionState(prev, url));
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
    buildReadGuardRef.current.invalidate(url);
    setBuildReads(prev => withoutExpansionState(prev, url));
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
    readProcessing(expansion.url).then(isProcessing => {
      if (isProcessing === null) return;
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

  // onDone(succeeded): for a caller that waits for the answer
  const onMarkExpansionDefault = (version, expansion, onDone) => {
    if (!getOwnExpansionWriteURL(route, version, expansion)) {
      onDone?.(false);
      return refuse();
    }
    APIService.new().overrideURL(getOwnVersionURL(route, version)).put({ expansion_url: expansion.url }).then(response => {
      onDone?.(response?.status === 200);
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

  // HEAD's default expansion when newer releases are out (useReleaseExpansion), for editors, with the marks on. Making a
  // new expansion and setting it as default write to HEAD, so they follow HEAD's notices and processing as Set as
  // default and Rebuild do, a rebuild this page started included.
  const headRow = find(displayVersions, isHeadVersion) || null;
  const headExpansions = (headRow && expansionsByVersion[getVersionKey(headRow)]) || [];
  const headDefault = showMarks && hasAccess && headRow ? findDefaultExpansion(headRow, headExpansions) : null;
  const headNotices = useResourceNoticeLookup(headDefault ? baseRepoURL : null);
  const headLock = useNoticeLocks(headNotices.notices)('editExpansions');
  const headProcessing = Boolean(headRow) && (isVersionProcessing(headRow) || Boolean(headDefault && (
    isExpansionProcessing(headDefault) || processingStatusByExpansion[headDefault.url]?.state === 'processing' ||
    rebuildingURLs.includes(headDefault.url))));
  const getMarkOptions = version => ({
    released: Boolean(version?.released), isHead: isHeadVersion(version), canEdit: hasAccess, isStaff: isStaffUser()
  });
  const headMark = headDefault ?
    getMarkWords(getDefaultExpansionHealthStatus(headDefault), headDefault, getMarkOptions(headRow)) : null;
  const release = useReleaseExpansion({
    defaultExpansion: headDefault,
    expansions: headExpansions,
    repoUpdates: headDefault ? repoUpdatesByExpansion[headDefault.url] : null,
    versionURL: getOwnVersionURL(route, headRow) || '',
    head: headRow,
    // with the marks off, none of this shows, and every Set as default is the tab's own
    canEdit: showMarks && hasAccess && isOwn(headRow),
    markAsks: headMark?.action === NEW_EXPANSION,
    lock: headLock,
    pending: headNotices.pending,
    processing: headProcessing,
    isBuilding: expansion => processingStatusByExpansion[expansion.url]?.state === 'processing' ||
      isExpansionProcessing(expansion) || rebuildingURLs.includes(expansion.url),
    // as Release reads it: nothing is compared with a default whose last build failed
    defaultBuildFailed: headRow ? isDefaultBuildFailed(headRow, headExpansions, buildReads) : false,
    // the new expansion is listed as its create answered, then HEAD's expansions are read again: if that read fails,
    // HEAD says so and offers a retry
    onCreated: expansion => {
      if (!headRow) return;
      const now = new Date().toISOString();
      setExpansionReads(prev => withCreatedExpansion(prev, getVersionKey(headRow), expansion, now));
      fetchExpansions(headRow, true);
    },
    // something changed since the new expansion was made: HEAD, its default's releases and its expansions are read again
    onStale: () => {
      if (headDefault?.url) forgetRepoUpdates(headDefault.url);
      onDataChange?.();
      if (headRow) fetchExpansions(headRow, true);
    },
    onSetDefault: (expansion, done) => onMarkExpansionDefault(headRow, expansion, done),
    onCreateRefused: response => {
      if (!showRefusalNotice(response?.response?.data ?? response?.data))
        setAlert({ severity: 'error', message: t('repo.release_expansion.not_made') });
    },
    onSetDefaultRefused: reason => setAlert({ severity: 'error', message: t(`repo.release_expansion.refused_${reason}`) })
  });
  // a release can come out while the page is open: HEAD's default's releases are read again when the editor comes back
  React.useEffect(() => {
    if (!headDefault?.url) return;
    const onFocus = () => {
      fetchedRepoUpdatesRef.current.delete(headDefault.url);
      fetchResolvedRepoUpdates(headRow, headDefault);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [headDefault?.url]);

  // Every "New Expansion…" opens the New Expansion screen, for the version it's for, opening with a copy of an expansion
  // or none (the latest released versions, with no parameters). With the marks off, it's the expansion form as before.
  const openNewExpansion = (version, base = null, similar = false) => {
    if (!isOwn(version)) return refuse();
    // the old form starts blank, but for Create similar
    if (!showMarks) return setExpansionFormState({ open: true, version, copyFrom: similar ? base : null });
    setNewExpansionState({ open: true, version, start: { base, preset: base ? COPY : NONE } });
  };
  // The expansions a copy can be made of, as collection version and expansion pairs, HEAD's default first
  const getCopyOptions = () => displayVersions
    .flatMap(version => (expansionsByVersion[getVersionKey(version)] || []).map(expansion => ({ version: getVersionLabel(version), expansion })))
    .sort((a, b) => Number(isHeadDefault(b.expansion)) - Number(isHeadDefault(a.expansion)));
  // A new expansion of HEAD from its default, with the latest released versions and no repo version named, while there's
  // news of newer releases: it's the new expansion for newer releases (useReleaseExpansion), compared with the default
  // and set as default through its checks, one at a time (getReleaseCreateWait says why it waits). Any other is a plain create.
  const isReleaseChoice = ({ base, preset, pinned }) => isReleaseCreate({
    isHead: isHeadVersion(newExpansionState.version), base, headDefault, preset, pinned, release
  });
  const getReleaseCreateWait = choice => {
    // whether there's news isn't known until HEAD's default's newer releases are read: it waits for them
    const isHead = isHeadVersion(newExpansionState.version);
    if (headDefault && repoUpdatesByExpansion[headDefault.url] === undefined && isLatestFromHeadDefault({ ...choice, isHead, headDefault }))
      return t('repo.new_expansion_screen.checking_releases');
    if (!isReleaseChoice(choice) || release.canCreate) return null;
    if (release.phase === 'answered')
      return t('repo.release_expansion.news_made', { mnemonic: release.expansion?.mnemonic, interpolation: { escapeValue: false } });
    return getWaitReason(t, release.writeState) || t('repo.release_expansion.waits_for_build');
  };
  // the preset an expansion's own New Expansion… opens with: the latest released versions for HEAD's default with news
  const isSimilar = expansion => !(headDefault && expansion.url === headDefault.url && release.news);

  const onDeleteExpansionSubmit = () => {
    if (!deleteExpansion?.url) return;
    const url = getOwnExpansionWriteURL(route, deleteExpansion.__version, deleteExpansion);
    if (!url) {
      setDeleteExpansion(false);
      return refuse();
    }
    GAService.recordActionEvent('Expansion', 'delete_expansion', deleteExpansion.mnemonic || deleteExpansion.url, {
      expansion: deleteExpansion.url
    });
    APIService.new().overrideURL(url).delete().then(response => {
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
    const url = getOwnExpansionWriteURL(route, expansion.__version, expansion);
    if (!url) {
      setRebuildExpansion(false);
      return refuse();
    }
    // the API holds the request while the rebuild runs, so a second click would only get a 409
    if (!rebuildGuard.start(expansion.url)) return;
    setRebuildingURLs(rebuildGuard.list());
    // the row shows it processing even if the dialog is closed while the request waits
    markExpansionProcessing(expansion.url);
    GAService.recordActionEvent('Expansion', 'rebuild_expansion', expansion.mnemonic || expansion.url, {
      expansion: expansion.url
    });
    APIService.new().overrideURL(`${url}re-evaluate/`).post(null, null, {}, null, true).then(response => {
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
  // the menu's read stays on its version while the rebuild confirmation it opened is up, so it isn't asked again
  const menuNotices = useResourceNoticeLookup(noticesURL(rowMenu.version || expansionMenu.version || rebuildExpansion?.__version));
  const lockFor = useNoticeLocks(menuNotices.notices);
  const exportsLockFor = useNoticeLocks(useResourceNotices(noticesURL(externalExportsVersion)));
  // the rebuild confirmation asks for its version's notices each time it opens; until they answer, it follows the
  // menu's read of them, as soon as that answers (Rebuild chosen before it did included), and only without it does its
  // Rebuild wait for its own
  const rebuildLookup = getRebuildNotices(
    useResourceNoticeLookup(noticesURL(rebuildExpansion?.__version)), menuNotices.pending ? null : menuNotices.notices
  );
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
    APIService.new().overrideURL(getOwnRepoWriteURL(route, version)).appendToUrl('summary/').put().then(response => {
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
      addReindexWip(getReindexKey(target.expansionURL, target.contentType), result.taskId);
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
    const isLatest = buildReadGuardRef.current.start(url);
    readProcessing(url).then(isProcessing => {
      if (!mountedRef.current || isProcessing === null || !isLatest()) return;
      if (!isProcessing) {
        // a build may have failed, or been rebuilt, elsewhere since the expansions were read
        readExpansion(url).then(data => {
          if (mountedRef.current && data && isLatest()) setBuildReads(prev => ({ ...prev, [url]: { buildFailedAt: data.build_failed_at || null } }));
        });
        return;
      }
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
    const expansions = expansionsByVersion[getVersionKey(version)] || [];
    // by the URL the version names, so a status read before its expansions are in counts
    const defaultExpansion = findDefaultExpansion(version, expansions) || { url: version.expansion_url };
    const defaultProcessing = Boolean(version.expansion_url) && getExpansionProcessingState(defaultExpansion) === 'processing';
    const items = getVersionMenuItems({
      t, version, expansions, hasAccess, lockFor,
      // HEAD is never released, so it waits for nothing
      releaseWait: isHeadVersion(version) ? null : getReleaseWait(t, version, defaultProcessing, isDefaultBuildFailed(version, expansions, buildReads)),
      on: {
        explore: onVersionChange,
        viewAttributes: setAttributesVersion,
        copyURL: copyVersionURL,
        exportVersion: ifOwn(setExportVersion),
        viewExternalExports: ifOwn(setExternalExportsVersion),
        compare: compareVersion,
        addExpansion: () => openNewExpansion(version),
        toggleExpansions: toggleVersionExpand,
        edit: ifOwn(editVersion),
        release: ifOwn(onReleaseVersion),
        recomputeSummary: ifOwn(computeSummary),
        clearProcessing: ifOwn(setClearProcessingVersion),
        remove: ifOwn(onDeleteVersion)
      }
    });
    // with every expansion listed under its version, there are none to show or hide
    if (!showMarks) return items;
    return items.filter(item => item.key !== 'manage-expansions');
  };

  // What a newer release adds to the menu of one of HEAD's expansions: on HEAD's default, the new expansion with it; on
  // that new expansion, Compare with the default expansion, and Set as default with its checks once it's compared; on
  // any other made for newer releases, from whichever default, a Set as default that refuses. Both wait while the page
  // knows HEAD or its default is being built.
  const getReleaseMenu = (expansion, version) => {
    if (!isHeadVersion(version)) return {};
    // HEAD's default's New Expansion… is its own item (isSimilar): the news adds nothing to its menu
    if (headDefault && expansion.url === headDefault.url) return {};
    const path = release.setDefaultPath?.(expansion);
    if (path === 'refused')
      return { setDefaultItem: {
        label: t('repo.set_as_default'), disabled: headProcessing,
        tooltip: headProcessing ? t('repo.action_disabled_while_processing') : undefined,
        lock: lockFor('editExpansions'), onClick: release.refuseSetDefault
      } };
    if (path !== 'checked') return {};
    const compared = release.phase === 'answered';
    const failed = release.phase === 'failed';
    const waitReason = getWaitReason(t, release.writeState);
    let setDefaultTooltip = compared && release.writeState?.disabled ? waitReason : undefined;
    if (!compared) setDefaultTooltip = failed ? t('repo.release_expansion.failed_statement') :
      (getComparisonWaitLine(t, release) || t('repo.release_expansion.set_default_waits'));
    return {
      leading: [{
        key: 'compare-default', label: t('repo.release_expansion.compare_with_default'), icon: <CompareIcon />,
        disabled: release.phase === 'running', onClick: () => window.open(release.compareURL, '_blank')
      }],
      // only once it's compared: a build or comparison that didn't finish can't be set as default
      setDefaultItem: {
        label: t('repo.set_as_default'),
        disabled: !compared || release.settingDefault || Boolean(release.writeState?.disabled),
        tooltip: setDefaultTooltip,
        lock: release.writeState?.lock,
        onClick: release.setDefault
      }
    };
  };

  const buildExpansionMenuItems = () => {
    const { version, expansion } = expansionMenu;
    if (!version || !expansion) return [];

    return getExpansionMenuItems({
      t, expansion, hasAccess, lockFor,
      processing: isExpansionProcessing(expansion) || isVersionProcessing(version) || getExpansionProcessingState(expansion) === 'processing',
      getReindexWip: contentType => reindexWip[getReindexKey(expansion.url, contentType)],
      newExpansionLabel: showMarks ? getNewExpansionLabel(t) : undefined,
      ...(hasAccess ? getReleaseMenu(expansion, version) : {}),
      on: {
        setDefault: () => onMarkExpansionDefault(version, expansion),
        createSimilar: () => {
          const similar = isSimilar(expansion);
          if (similar)
            GAService.recordActionEvent('Expansion', 'create_similar_expansion', expansion.mnemonic || expansion.url, { expansion: expansion.url });
          openNewExpansion(version, expansion, similar);
        },
        // the confirmation follows the notices this menu reads
        rebuild: () => setRebuildExpansion({ ...expansion, __version: version }),
        viewDetails: () => setDetailsExpansion(expansion),
        reindex: contentType => {
          const targetUrl = getOwnExpansionWriteURL(route, version, expansion);
          if (!targetUrl) return refuse();
          setReindexTarget({ targetUrl, expansionURL: expansion.url, repoId: expansion.mnemonic, contentType, indexPath: 'index' });
        },
        remove: () => setDeleteExpansion({ ...expansion, __version: version })
      }
    });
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

  // ---- With the marks on: every expansion listed under its version (ExpansionsUnderVersions), from what this tab draws
  // all members, and how many are retired once the API says (see expansionCounts.js)
  const getCountText = (expansion, resource) => {
    const count = getExpansionCount(expansion.summary, resource);
    if (Number.isFinite(count.retired))
      return t(`repo.summary_${resource}_with_retired`, { total: formatCount(count.total), retired: formatCount(count.retired) });
    return `${formatCount(count.total)} ${t(`search.${resource}`).toLowerCase()}`;
  };
  // what a mark's action does here (markWords.js): New Expansion… from this expansion, with the latest released versions
  // or its own parameters, or the version's references
  const getMarkActions = (version, expansion) => ({
    [NEW_EXPANSION]: { label: getNewExpansionLabel(t), onClick: () => openNewExpansion(version, expansion) },
    [REFERENCES]: {
      label: t('repo.open_references'),
      onClick: () => history.push(`${baseRepoURL}${getVersionLabel(version)}/references`)
    },
    [SIMILAR]: { label: getNewExpansionLabel(t), onClick: () => openNewExpansion(version, expansion, true) }
  });
  const renderKebab = (onClick, isOpen, props = {}) => (
    <Tooltip title={t('common.actions')}>
      <IconButton size="small" aria-label={t('common.actions')} aria-haspopup="menu" aria-expanded={isOpen ? 'true' : undefined} onClick={onClick} {...props}>
        <MoreVertIcon fontSize="small" />
      </IconButton>
    </Tooltip>
  );
  const layoutCtx = {
    keyOf: getVersionKey,
    expansionsOf: version => expansionsByVersion[getVersionKey(version)] || [],
    versionTitle: version => (
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.25, minWidth: 0 }}>
        <MuiButton
          size="small"
          startIcon={<VersionIcon sx={{ fontSize: '16px !important' }} />}
          onClick={() => onVersionChange?.(version)}
          sx={{ minWidth: 0, p: 0, textTransform: 'none', fontWeight: 700, '& .MuiButton-startIcon': { mr: 0.5 } }}
        >
          {getVersionLabel(version)}
        </MuiButton>
        <ProcessingFlag entity={version} />
        <VerifiedChip version={version} />
        <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: { xs: '100%', md: '420px' } }}>
          {[version.description, version.created_on ? formatDate(version.created_on) : '', version.created_by].filter(Boolean).join(' · ')}
        </Typography>
      </Stack>
    ),
    status: version => (
      <>
        <VersionStatusIndicator isHead={isHeadVersion(version)} released={Boolean(version.released)} retired={version.retired} />
        <ProcessingProgress version={version} />
      </>
    ),
    versionKebab: version => renderKebab(
      event => openRowMenu(event, version),
      Boolean(rowMenu.anchorEl) && getVersionKey(rowMenu.version) === getVersionKey(version)
    ),
    // what's under a version's line before its expansions: that they couldn't be read (the last read failed, even over
    // what an earlier one listed), that they're being read, or none
    versionNote: version => {
      const versionKey = getVersionKey(version);
      if (!expansionReads.failed[versionKey]) {
        if (!expansionsByVersion[versionKey]) return <CircularProgress size={14} />;
        return expansionsByVersion[versionKey].length ? null : (
          <Typography sx={{ fontSize: '12px', color: 'secondary.main' }}>{t(hasAccess ? 'repo.no_expansion_editor' : 'repo.no_expansion')}</Typography>
        );
      }
      return (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <WarningIcon sx={{ fontSize: '16px', color: 'warning.main' }} />
          <Typography sx={{ fontSize: '12px', color: 'surface.contrastText' }}>{t('repo.expansions_not_loaded')}</Typography>
          <MuiButton size="small" disabled={Boolean(loadingByVersion[versionKey])} onClick={() => fetchExpansions(version, true)} sx={{ textTransform: 'none', p: '0 4px', minWidth: 0 }}>
            {t('common.try_again')}
          </MuiButton>
        </Stack>
      );
    },
    expansionIcon: expansion => (
      <Tooltip title={t('repo.expansion_named', { mnemonic: expansion.mnemonic, interpolation: { escapeValue: false } })}>
        <ExpansionIcon aria-label={expansion.mnemonic} sx={{ fontSize: '16px', color: 'secondary.main' }} />
      </Tooltip>
    ),
    // what it contains (its counts), its resolved repo versions (HEAD's default's with the news, whose action opens the
    // New Expansion screen), and its status: its one mark, how a new expansion made for newer releases compares, and its
    // own building state, each only when there's one
    parts: (version, expansion) => {
      const processingState = getExpansionProcessingState(expansion);
      const stageVersion = (expansion.default || expansion.auto) && isExpansionProcessing(version) ? version : expansion;
      const healthStatus = getDefaultExpansionHealthStatus(expansion);
      const isHeadDefault = Boolean(headDefault) && expansion.url === headDefault.url;
      const compared = release.expansion?.url === expansion.url && ['running', 'failed', 'answered'].includes(release.phase);
      const buildFailed = showsBuildFailed(expansion, { processingState, rebuilding: rebuildingURLs.includes(expansion.url) });
      const canRebuild = hasAccess && !isVersionProcessing(version);
      return {
        // on a narrow screen it wraps between the two counts, never inside one
        contains: (
          <Typography component="span" sx={{ fontSize: '12px', color: 'secondary.main' }}>
            <span style={{ whiteSpace: 'nowrap' }}>{getCountText(expansion, 'concepts')} ·</span>{' '}
            <span style={{ whiteSpace: 'nowrap' }}>{getCountText(expansion, 'mappings')}</span>
          </Typography>
        ),
        repoVersions: (
          <RepoVersionTags
            expansion={expansion}
            release={isHeadDefault ? release : null}
            onNewExpansion={isHeadDefault ? () => openNewExpansion(version, expansion) : undefined}
          />
        ),
        status: [
          healthStatus && getMarkWords(healthStatus, expansion, getMarkOptions(version)) &&
            <MarkChip key="mark" expansion={expansion} options={getMarkOptions(version)} actions={getMarkActions(version, expansion)} />,
          // a failed build takes the place of a failed comparison, and of the Processed chip after it
          compared && !(buildFailed && release.phase === 'failed') && <ComparisonChip key="comparison" release={release} />,
          buildFailed && (
            <BuildFailedChip
              key="build-failed"
              onRebuild={canRebuild ? () => setRebuildExpansion({ ...expansion, __version: version }) : undefined}
            />
          ),
          processingState === 'processing' ?
            <ProcessingFlag key="processing" entity={stageVersion} processing /> :
            processingState && !buildFailed && <ProcessingChip key="processing" processed={processingState === 'processed'} fading={processingState === 'processed'} />
        ].filter(Boolean)
      };
    },
    expansionKebab: (version, expansion) => renderKebab(
      event => openExpansionMenu(event, version, expansion),
      Boolean(expansionMenu.anchorEl) && expansionMenu.expansion?.url === expansion.url
    )
  };

  const renderVersionRow = version => {
    const versionKey = getVersionKey(version);
    const isHead = isHeadVersion(version);
    const released = Boolean(version.released);
    const versionExpansions = expansionsByVersion[versionKey] || [];
    const versionLoading = loadingByVersion[versionKey];
    const defaultExpansion = getDefaultExpansion(version);
    const expansionUpdates = defaultExpansion ? repoUpdatesByExpansion[defaultExpansion.url] : null;
    const warning = getVersionWarning({
      showMarks, hasAccess, expansion: defaultExpansion, repoUpdates: expansionUpdates, isStale: isStaleExpansion(defaultExpansion)
    });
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
            <Tooltip title={t('common.actions')}>
              <IconButton size="small" onClick={event => openRowMenu(event, version)}>
                <MoreVertIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          </TableCell>
        </TableRow>
        <TableRow>
          <TableCell
            colSpan={5}
            sx={[{ p: 0, borderColor: 'surface.nv80' }, expanded ? { borderBottom: '1px solid' } : { borderBottom: 0 }]}
          >
            <Collapse in={expanded} timeout="auto" unmountOnExit>
              <Box sx={{ px: 2, py: 1, backgroundColor: 'surface.n96' }}>
                <ExpansionRowListWithoutMarks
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
                  isRebuilding={expansion => rebuildingURLs.includes(expansion.url)}
                  canRebuild={hasAccess && !isVersionProcessing(version)}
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
  // With the marks on, the details lead with what the expansion's mark says, and its action
  const getDetailsWords = () => {
    if (!showMarks || !shownDetails) return null;
    if (!shownDetails.default) return { statement: shownDetails.mnemonic, line: t('repo.expansion_details.not_default') };
    const status = getDefaultExpansionHealthStatus(shownDetails);
    if (!status) return { statement: t('repo.expansion_details.not_checked'), line: t('repo.expansion_marks.checking.line') };
    const detailsVersion = find(displayVersions, version =>
      (expansionsByVersion[getVersionKey(version)] || []).some(item => item.url === shownDetails.url));
    const words = getMarkWords(status, shownDetails, getMarkOptions(detailsVersion));
    if (!words) return { statement: t('repo.expansion_details.nothing_to_fix'), line: t('repo.expansion_details.nothing_to_fix_line') };
    return {
      statement: sayPhrase(t, i18n, words.statement),
      line: sayPhrase(t, i18n, words.line),
      action: (detailsVersion && words.action && getMarkActions(detailsVersion, shownDetails)[words.action]) || null,
      problem: words.problem
    };
  };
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
      {showMarks && (isLoading ? (
        <Box sx={{ p: 2 }}><Skeleton height={32} /><Skeleton height={32} /></Box>
      ) : displayVersions.length ? (
        <ExpansionsUnderVersions ctx={layoutCtx} versions={displayVersions} />
      ) : (
        <Box sx={{ p: 2 }}><Alert severity="info">{t('repo.no_versions_found')}</Alert></Box>
      ))}
      {!showMarks && <TableContainer sx={{ flex: 1, minHeight: 0 }}>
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
      </TableContainer>}
      {/* on a phone, the page and its arrows only: the rows-per-page selector would push them off the screen */}
      <TablePagination
        rowsPerPageOptions={isPhone ? [] : [10, 25, 50, 100]}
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
          '& .MuiTablePagination-actions': { ml: { xs: 1, sm: 2.5 } },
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
          writeURL={getOwnVersionURL(route, exportVersion)}
          canEdit={hasAccess}
          open={Boolean(exportVersion)}
          onClose={() => setExportVersion(null)}
          titleKey="repo.export_collection_version_title"
        />
      )}
      {Boolean(externalExportsVersion) && (
        <ExternalExportsDialog
          version={externalExportsVersion}
          writeURL={getOwnVersionURL(route, externalExportsVersion)}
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
        versions={displayVersions.filter(isOwn)}
        getWriteURL={version => getOwnVersionURL(route, version)}
        copyFrom={expansionFormState.copyFrom}
        onSubmitSuccess={() => {
          refreshSelectedExpansions(expansionFormState.version);
          onDataChange?.();
        }}
      />
      {showMarks && (
        <NewExpansion
          open={newExpansionState.open}
          onClose={() => setNewExpansionState(prev => ({ ...prev, open: false }))}
          version={newExpansionState.version}
          writeURL={getOwnVersionURL(route, newExpansionState.version)}
          versionLabel={newExpansionState.version ? getVersionLabel(newExpansionState.version) : ''}
          expansions={newExpansionState.version ? (expansionsByVersion[getVersionKey(newExpansionState.version)] || []) : []}
          copyFrom={newExpansionState.open ? getCopyOptions() : undefined}
          start={newExpansionState.start}
          releases={release.news?.releases || []}
          onCreate={(payload, choice) => (isReleaseChoice(choice) ? release.create(payload) : undefined)}
          getWait={getReleaseCreateWait}
          onCreated={() => {
            refreshSelectedExpansions(newExpansionState.version);
            onDataChange?.();
          }}
        />
      )}
      <ExpansionDetailsDialog
        expansion={shownDetails}
        words={getDetailsWords()}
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
          openNewExpansion(expansion.__version, expansion, true);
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
          writeURL={getOwnVersionURL(route, clearProcessingVersion)}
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
