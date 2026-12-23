/* eslint-disable spellcheck/spell-checker */
import React from 'react';
import { useHistory } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tooltip,
  Toolbar,
  Typography
} from '@mui/material';
import {
  AttachFile as ExternalExportIcon,
  ContentCopy as CopyIcon,
  DeleteOutlined as DeleteIcon,
  Download as ExportIcon,
  EditOutlined as EditIcon,
  ListAlt as AttributesIcon,
  MoreVert as MoreVertIcon,
  NewReleases as ReleaseIcon,
  Newspaper as ChangelogIcon,
  OpenInNew as OpenInNewIcon,
  LayersClear as ClearProcessingIcon,
  ManageSearch as SemanticSearchIcon,
  QueryStats as ReindexIcon,
  Summarize as SummaryIcon,
  Sync as SyncVectorsIcon,
  Visibility as VisibilityIcon
} from '@mui/icons-material';
import get from 'lodash/get';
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
import { getOwnRepoWriteURL, getOwnVersionURL } from '../../common/ownAnswer';
import { OperationsContext } from '../app/LayoutContext';
import AccessIcon from '../common/AccessIcon';
import EntityAttributesDialog from '../common/EntityAttributesDialog';
import LazyMarkdownDocument from '../common/LazyMarkdownDocument';
import ExternalExportsDialog from './ExternalExportsDialog';
import ClearProcessingDialog from './ClearProcessingDialog';
import ProcessingFlag from './ProcessingFlag';
import VerifiedChip from './VerifiedChip';
import RepoContentSummary, { VERSION_STATS } from './RepoContentSummary';
import ProcessingProgress from './ProcessingProgress';
import ReindexVersionDialog from './ReindexVersionDialog';
import SemanticSearchDialog from './SemanticSearchDialog';
import { isSemanticVersion } from './semanticSearch';
import VersionExportDialog from './VersionExportDialog';
import VersionStatusIndicator from './VersionStatusIndicator';
import GAService from '../../services/GAService';
import { useProcessingVersions } from '../../hooks/useProcessingState';
import useQueuedTasks from '../../hooks/useQueuedTasks';
import { LockMark, useNoticeLocks } from '../common/NoticeLocks';
import { useResourceNotices } from '../common/useNotices';
import { PROCESSING_QUERY_PARAMS, areSeedStagesComplete, isChangelogAvailable, isExportAvailable, isVersionProcessing } from './processingStages';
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
  isHeadVersion
} from './versionsTab.styles';

const ChangelogDialog = ({ version, open, onClose }) => {
  const { t } = useTranslation();
  const [loading, setLoading] = React.useState(false);
  const [markdown, setMarkdown] = React.useState('');
  const [error, setError] = React.useState('');
  const [showLongMessage, setShowLongMessage] = React.useState(false);
  const timerRef = React.useRef(null);
  const previousVersionURL = getPreviousVersionURL(version);
  React.useEffect(() => {
    if(!open || !version || !previousVersionURL) return undefined;
    setLoading(true);
    setMarkdown('');
    setError('');
    setShowLongMessage(false);
    timerRef.current = setTimeout(() => setShowLongMessage(true), 10000);
    APIService.new().overrideURL('/sources/$changelog/').post(
      { version1: previousVersionURL, version2: version.version_url || version.url, verbosity: 4 },
      null,
      null,
      { inline: true, output: 'markdown', verbosity: 4 }
    ).then(response => {
      const nextMarkdown = get(response, 'data.markdown') || get(response, 'markdown');
      if(nextMarkdown) setMarkdown(nextMarkdown);
      else setError(formatError(get(response, 'detail') || get(response, 'error'), t('repo.could_not_load_changelog')));
    }).catch(() => setError(t('repo.could_not_load_changelog'))).finally(() => {
      if(timerRef.current) clearTimeout(timerRef.current);
      setLoading(false);
    });
    return () => {
      if(timerRef.current) clearTimeout(timerRef.current);
    };
  }, [open, previousVersionURL, t, version]);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>{`Changelog: ${previousVersionURL?.split('/').filter(Boolean).pop()} -> ${getVersionLabel(version)}`}</DialogTitle>
      <DialogContent dividers sx={{ height: '70vh', overflow: 'auto' }}>
        {loading && (
          <Box sx={{ display: 'flex', minHeight: 240, alignItems: 'center', justifyContent: 'center', flexDirection: 'column' }}>
            <CircularProgress />
            {showLongMessage && <Typography sx={{ mt: 2, color: 'text.secondary' }}>{t('repo.large_sources_take_a_while')}</Typography>}
          </Box>
        )}
        {!loading && Boolean(error) && <Alert severity="error">{error}</Alert>}
        {!loading && Boolean(markdown) && (
          <LazyMarkdownDocument markdown={markdown} />
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.close')}</Button>
      </DialogActions>
    </Dialog>
  );
};
// A disabled MenuItem emits no pointer events, so the tooltip goes on a wrapping span.
// That span must be display:block — left inline inside the <ul> it adds line-height
// leading above and below the item, which shows up as stray gaps between menu rows.
// `lock` is the reason a repository notice locks the action (NoticeLocks): it disables
// the item, shows a lock and is the tooltip.
const GatedMenuItem = ({ reason: _reason, disabled: _disabled, lock, children, ...rest }) => {
  const disabled = _disabled || Boolean(lock);
  const reason = lock || _reason;
  const item = <MenuItem disabled={disabled} {...rest}>{children}{lock && <LockMark />}</MenuItem>;
  if(!disabled || !reason) return item;
  return (
    <Tooltip title={reason} placement="left">
      <span style={{ display: 'block' }}>{item}</span>
    </Tooltip>
  );
};

const SourceVersionsTab = ({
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
  const { t } = useTranslation();
  const history = useHistory();
  const { setAlert } = React.useContext(OperationsContext);
  const [menuState, setMenuState] = React.useState({ anchorEl: null, version: null });
  const [exportVersion, setExportVersion] = React.useState(null);
  const [externalExportsVersion, setExternalExportsVersion] = React.useState(null);
  const [attributesVersion, setAttributesVersion] = React.useState(null);
  const [changelogVersion, setChangelogVersion] = React.useState(null);
  const [reindexTarget, setReindexTarget] = React.useState(null);
  const [semanticSearchVersion, setSemanticSearchVersion] = React.useState(null);
  const [clearProcessingVersion, setClearProcessingVersion] = React.useState(null);
  const { tasks: reindexWip, add: addReindexWip, check: checkReindexWip } = useQueuedTasks();
  const [headVersion, setHeadVersion] = React.useState(isHeadVersion(repo) ? repo : null);
  const [versions, setVersions] = React.useState([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(REPO_VERSIONS_PAGE_SIZE);
  const [isLoadingVersions, setIsLoadingVersions] = React.useState(true);
  const baseRepoURL = dropVersion(repo?.version_url || repo?.url || '');

  const fetchVersionsPage = (nextPage, nextPageSize) => {
    if(!baseRepoURL) return;
    setIsLoadingVersions(true);
    APIService.new()
      .overrideURL(baseRepoURL)
      .appendToUrl('versions/')
      .get(null, null, { verbose: true, includeSummary: true, limit: nextPageSize, page: nextPage, includeExternalExports: true, ...PROCESSING_QUERY_PARAMS })
      .then(response => {
        const _versions = Array.isArray(response?.data) ? response.data : [];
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
    if(!baseRepoURL) {
      setHeadVersion(null);
      return;
    }
    if(isHeadVersion(repo)) {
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
  const rawSortedVersions = React.useMemo(() => {
    const versionList = Array.isArray(versions) ? versions : [];
    const normalizedHeadVersion = headVersion ? {
      ...headVersion,
      id: 'HEAD',
      version: 'HEAD',
      version_url: headVersion.url || headVersion.version_url || baseRepoURL
    } : null;
    const pagedVersions = page === 1
      ? [normalizedHeadVersion, ...versionList].filter(Boolean)
      : versionList.filter(version => !isHeadVersion(version));
    return headFirst(pagedVersions);
  }, [baseRepoURL, headVersion, page, versions]);
  const { versions: sortedVersions } = useProcessingVersions(rawSortedVersions);
  const hasAccess = currentUserHasAccess();
  // A row's actions write to its own version, so its menu asks for that version's notices (HEAD's for the HEAD row) and
  // locks what they name (NoticeLocks); so does the external exports dialog
  const noticesURL = version => version && (isHeadVersion(version) ? baseRepoURL : version.version_url);
  const lockFor = useNoticeLocks(useResourceNotices(noticesURL(menuState.version)));
  const exportsLockFor = useNoticeLocks(useResourceNotices(noticesURL(externalExportsVersion)));
  const isLoading = loading || isLoadingVersions;
  const closeMenu = () => setMenuState({ anchorEl: null, version: null });
  const withClose = callback => {
    const version = menuState.version;
    closeMenu();
    callback(version);
  };
  // For an action that writes to the version, or opens a dialog that does: only for one of the page's own
  const withOwn = (callback, getVersion = version => version) => withClose(version => {
    if(getOwnRepoWriteURL(route, getVersion(version))) callback(version);
    else setAlert({ severity: 'error', message: t('common.generic_error') });
  });
  // Editing HEAD means editing the repo itself, which is a route rather than the
  // version form — same destination as Manage Repository > Edit.
  const editVersion = version => {
    if(isHeadVersion(version)) history.push(`${baseRepoURL}edit`);
    else onEditVersion(version);
  };
  const compareVersion = version => {
    const previousVersionURL = getPreviousVersionURL(version);
    if(previousVersionURL) {
      GAService.recordActionEvent('Version Compare', 'compare_with_previous', version.short_code || version.id, {
        version1: previousVersionURL,
        version2: version.version_url || version.url,
        resource: 'source'
      });
      history.push(`${repo.url}compare-versions?version1=${previousVersionURL}&version2=${version.version_url || version.url}`);
    }
  };
  const copyVersionURL = version => {
    copyToClipboard(toFullAPIURL(version.version_url || version.url));
    setAlert({ severity: 'success', message: t('repo.copied_version_url') });
  };
  const computeSummary = version => {
    GAService.recordActionEvent('Version Summary', 'refresh_repo_summary', version.short_code || version.id, {
      version: version.version_url || version.url,
      resource: 'source'
    });
    APIService.new().overrideURL(getOwnRepoWriteURL(route, version)).appendToUrl('summary/').put().then(response => {
      if(response.detail || response.error)
        setAlert({ severity: 'error', message: formatError(response.detail || response.error, t('common.generic_error')) });
      else if(response.status === 202)
        setAlert({ severity: 'success', message: t('repo.summary_request_queued') });
      else
        setAlert({ severity: 'warning', message: t('repo.summary_request_submitted') });
    });
  };
  const onExternalExportsChange = updatedVersion => {
    if(onDataChange) onDataChange(updatedVersion);
  };
  const getReindexKey = (version, key) => `${getVersionKey(version)}:${key}`;
  const closeReindexDialog = result => {
    const target = reindexTarget;
    setReindexTarget(null);
    if(!target || !result) return;
    if(result.taskId || result.status === 409)
      addReindexWip(getReindexKey(target.version, target.key), result.taskId);
  };
  const openMenu = (event, version) => {
    setMenuState({ anchorEl: event.currentTarget, version });
    checkReindexWip(['concepts', 'mappings', 'vectors'].map(key => getReindexKey(version, key)));
  };
  const closeSemanticSearchDialog = changed => {
    setSemanticSearchVersion(null);
    if(changed && onDataChange) onDataChange();
  };
  const menuVersion = menuState.version
    ? sortedVersions.find(version => getVersionKey(version) === getVersionKey(menuState.version)) || menuState.version
    : null;
  const menuVersionProcessing = isVersionProcessing(menuVersion);
  const processingReason = t('repo.action_disabled_while_processing');
  const exportPending = menuVersionProcessing && !isExportAvailable(menuVersion);
  // Changelog/compare read the version's content, which isn't there until seeding ends.
  const seedPending = menuVersionProcessing && !areSeedStagesComplete(menuVersion);
  const seedPendingReason = t('repo.action_disabled_until_seeded');
  const changelogPending = menuVersionProcessing &&
    (!areSeedStagesComplete(menuVersion) || !isChangelogAvailable(menuVersion));
  const changelogPendingReason = seedPending ? seedPendingReason : t('repo.action_disabled_until_changelog_ready');
  const versionsCount = totalCount || sortedVersions.length;
  const countLabel = versionsCount === 1
    ? t('repo.source_version_count', { count: versionsCount.toLocaleString() })
    : t('repo.source_versions_count', { count: versionsCount.toLocaleString() });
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
        <Typography
          sx={{ flex: '1 1 100%', whiteSpace: 'nowrap', fontSize: 'inherit', marginLeft: '8px'}}
          variant="h6"
          component="div"
        >
          {countLabel}
        </Typography>
      </Toolbar>
      <TableContainer sx={{ flex: 1, minHeight: 0 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell sx={headerCellSx}>{t('common.id')}</TableCell>
              <TableCell sx={headerCellSx}>{t('common.content_summary')}</TableCell>
              <TableCell sx={headerCellSx}>{t('repo.visibility')}</TableCell>
              <TableCell sx={headerCellSx}>{t('common.status')}</TableCell>
              <TableCell sx={headerCellSx}>{t('common.created')}</TableCell>
              <TableCell align="right" sx={headerCellSx}>{t('common.actions')}</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && [1, 2, 3].map(index => (
              <TableRow key={index}>
                <TableCell colSpan={6} sx={bodyCellSx}><Skeleton height={32} /></TableCell>
              </TableRow>
            ))}
            {!isLoading && sortedVersions.map(version => {
              const isHEAD = isHeadVersion(version);
              const isPublic = ['view', 'edit'].includes((version.public_access || '').toLowerCase());
              const isRowMenuOpen = Boolean(menuState.anchorEl) &&
                getVersionKey(menuState.version) === getVersionKey(version);
              return (
                <TableRow
                  hover
                  selected={isRowMenuOpen}
                  sx={menuOpenRowSx}
                  key={version.version_url || version.url || version.id}
                >
                  <TableCell sx={bodyCellSx}>
                    <Button
                      size="small"
                      onClick={() => onVersionChange(version)}
                      sx={{ minWidth: 0, p: 0, textTransform: 'none', fontWeight: 700 }}
                    >
                      {getVersionLabel(version)}
                    </Button>
                    <ProcessingFlag entity={version} sx={{ ml: 1 }} />
                    <VerifiedChip version={version} sx={{ ml: 1 }} />
                    {version?.match_algorithms?.includes('llm') && <Chip size="small" label={t('repo.mapper')} variant="outlined" sx={{ ml: 1, height: 20 }} />}
                    {version.description && (
                      <Typography
                        variant="caption"
                        sx={{
                          color: "text.secondary",
                          display: 'block',
                          mt: 0.25
                        }}>
                        {version.description}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell sx={bodyCellSx}>
                    <RepoContentSummary summary={version?.summary} stats={VERSION_STATS} summaries={map(sortedVersions, 'summary')} />
                  </TableCell>
                  <TableCell sx={bodyCellSx}>
                    <Stack direction="row" spacing={0.5} sx={{
                      alignItems: "center"
                    }}>
                      <AccessIcon sx={{ width: 17, height: 17 }} public_access={version.public_access} />
                      <Typography variant="body2">{isPublic ? t('common.public') : t('common.private')}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell sx={bodyCellSx}>
                    <VersionStatusIndicator isHead={isHEAD} released={version.released} retired={version.retired} />
                    <ProcessingProgress version={version} />
                  </TableCell>
                  <TableCell sx={bodyCellSx}>
                    <Typography variant="body2">{version.created_on ? formatDate(version.created_on) : '-'}</Typography>
                    <Typography variant="caption" sx={{
                      color: "text.secondary"
                    }}>{version.created_by || ''}</Typography>
                  </TableCell>
                  <TableCell align="right" sx={bodyCellSx}>
                    <Tooltip title={t('common.actions')}>
                      <IconButton size="small" onClick={event => openMenu(event, version)}>
                        <MoreVertIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              );
            })}
            {!isLoading && sortedVersions.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} sx={bodyCellSx}>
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
        rowsPerPage={pageSize || 25}
        page={Math.max((page || 1) - 1, 0)}
        onPageChange={handleChangePage}
        onRowsPerPageChange={handleChangeRowsPerPage}
        showFirstButton
        showLastButton
        sx={{
          width: '100%',
          borderTop: '1px solid',
          borderColor: 'divider',
          '.MuiToolbar-root': {
            height: '40px',
            minHeight: '40px'
          },
          '& .MuiTablePagination-actions svg': { color: 'surface.contrastText' },
          '& .MuiTablePagination-actions .Mui-disabled.MuiIconButton-root svg': { color: 'rgba(0, 0, 0, 0.26)' }
        }}
      />
      <Menu anchorEl={menuState.anchorEl} open={Boolean(menuState.anchorEl)} onClose={closeMenu}>
        <MenuItem onClick={() => withClose(version => onVersionChange(version))}><VisibilityIcon fontSize="small" sx={{ mr: 1 }} />{t('repo.explore_version')}</MenuItem>
        <MenuItem onClick={() => withClose(version => setAttributesVersion(version))}><AttributesIcon fontSize="small" sx={{ mr: 1 }} />{t('common.view_attributes')}</MenuItem>
        <MenuItem onClick={() => withClose(version => copyVersionURL(version))}><CopyIcon fontSize="small" sx={{ mr: 1 }} />{t('common.copy_api_url')}</MenuItem>
        <GatedMenuItem onClick={() => withOwn(version => setExportVersion(version))} disabled={!(isHeadVersion(menuState.version) ? hasAccess : isLoggedIn()) || exportPending} reason={exportPending ? t('repo.export_not_ready_tooltip') : undefined}><ExportIcon fontSize="small" sx={{ mr: 1 }} />{t('repo.export_version')}</GatedMenuItem>
        <MenuItem onClick={() => withOwn(version => setExternalExportsVersion(version))} disabled={!isLoggedIn() || isHeadVersion(menuState.version)}><ExternalExportIcon fontSize="small" sx={{ mr: 1 }} />{t('repo.external_exports')}</MenuItem>
        {
          Boolean(getPreviousVersionURL(menuState.version)) &&
            <GatedMenuItem onClick={() => withClose(version => {
              GAService.recordActionEvent('Version Changelog', 'changelog', version.short_code || version.id, {
                version1: getPreviousVersionURL(version),
                version2: version.version_url || version.url
              });
              setChangelogVersion(version);
            })} disabled={!isLoggedIn() || changelogPending} reason={isLoggedIn() ? changelogPendingReason : t('errors.401')}><ChangelogIcon fontSize="small" sx={{ mr: 1 }} />{t('repo.changelog')}</GatedMenuItem>
        }
        <GatedMenuItem onClick={() => withClose(compareVersion)} disabled={!getPreviousVersionURL(menuState.version) || seedPending} reason={seedPendingReason}><OpenInNewIcon fontSize="small" sx={{ mr: 1 }} />{t('repo.compare_with_previous')}</GatedMenuItem>
        {hasAccess && <Divider />}
        {hasAccess && <GatedMenuItem onClick={() => withOwn(editVersion)} disabled={!isHeadVersion(menuState.version) && menuVersionProcessing} reason={processingReason} lock={lockFor(isHeadVersion(menuState.version) ? 'editRepo' : 'editVersion')}><EditIcon fontSize="small" sx={{ mr: 1 }} />{t('common.edit')}</GatedMenuItem>}
        {hasAccess && <GatedMenuItem onClick={() => withOwn(onReleaseVersion)} disabled={isHeadVersion(menuState.version) || menuVersionProcessing} reason={processingReason} lock={isHeadVersion(menuState.version) ? null : lockFor('releaseVersion')}><ReleaseIcon fontSize="small" sx={{ mr: 1 }} />{menuState.version?.released ? t('repo.unrelease_version') : t('repo.release_version')}</GatedMenuItem>}
        {hasAccess && <GatedMenuItem onClick={() => withOwn(computeSummary)} disabled={menuVersionProcessing} reason={processingReason}><SummaryIcon fontSize="small" sx={{ mr: 1 }} />{t('repo.recompute_summary')}</GatedMenuItem>}
        {hasAccess && isStaffUser() && [
          { key: 'concepts', contentType: 'concepts', label: t('repo.reindex_concepts') },
          { key: 'mappings', contentType: 'mappings', label: t('repo.reindex_mappings') },
          ...(isSemanticVersion(menuVersion) ? [
            { key: 'vectors', contentType: 'concepts', syncVectors: true, label: t('repo.version.semantic_search.sync_vectors') }
          ] : [])
        ].map(({ key, contentType, syncVectors, label }) => {
          const wip = menuState.version ? reindexWip[getReindexKey(menuState.version, key)] : null;
          const tooltip = wip
            ? (wip.taskId ? t('repo.reindex_in_progress_tooltip_with_id', { id: wip.taskId }) : t('repo.reindex_in_progress_tooltip'))
            : (menuVersionProcessing ? processingReason : '');
          const Icon = syncVectors ? SyncVectorsIcon : ReindexIcon;
          return (
            <Tooltip key={key} title={tooltip} placement="left">
              <span style={{ display: 'block' }}>
                <MenuItem
                  disabled={Boolean(wip) || menuVersionProcessing}
                  onClick={() => withOwn(version => setReindexTarget({ version, key, contentType, syncVectors, label }))}
                >
                  <Icon fontSize="small" sx={{ mr: 1 }} />{label}
                </MenuItem>
              </span>
            </Tooltip>
          );
        })}
        {
          hasAccess && isStaffUser() && !isHeadVersion(menuState.version) &&
            <GatedMenuItem onClick={() => withOwn(() => setSemanticSearchVersion(menuVersion), () => menuVersion)} disabled={menuVersionProcessing} reason={processingReason}>
              <SemanticSearchIcon fontSize="small" sx={{ mr: 1 }} />
              {t(isSemanticVersion(menuVersion) ? 'repo.version.semantic_search.turn_off' : 'repo.version.semantic_search.turn_on')}
            </GatedMenuItem>
        }
        {
          isStaffUser() && menuVersionProcessing && [
            <Divider key="clear-processing-divider" sx={{margin: '8px 0'}} />,
            <MenuItem key="clear-processing" onClick={() => withOwn(version => setClearProcessingVersion(version))}>
              <ClearProcessingIcon fontSize="small" sx={{ mr: 1 }} />{t('repo.clear_processing')}
            </MenuItem>
          ]
        }
        {
          hasAccess && !isHeadVersion(menuState.version) &&
            <>
              <Divider sx={{margin: '8px 0'}} />
              <GatedMenuItem
                onClick={() => withOwn(onDeleteVersion)}
                disabled={menuState.version?.retired || menuVersionProcessing}
                reason={processingReason}
                lock={menuState.version?.retired ? null : lockFor('deleteVersion')}
                sx={{ color: 'error.main', '& .MuiSvgIcon-root': { color: 'error.main' } }}
              >
                <DeleteIcon fontSize="small" sx={{ mr: 1 }} />
                {t('repo.delete_repo_version')}
              </GatedMenuItem>
            </>
        }
      </Menu>
      {Boolean(attributesVersion) && (
        <EntityAttributesDialog
          fields={getVersionAttributeFields(attributesVersion, t)}
          entity={attributesVersion}
          open={Boolean(attributesVersion)}
          onClose={() => setAttributesVersion(null)}
        />
      )}
      {Boolean(exportVersion) && <VersionExportDialog version={exportVersion} writeURL={getOwnVersionURL(route, exportVersion)} canEdit={hasAccess} open={Boolean(exportVersion)} onClose={() => setExportVersion(null)} />}
      {Boolean(externalExportsVersion) && <ExternalExportsDialog version={externalExportsVersion} writeURL={getOwnVersionURL(route, externalExportsVersion)} canEdit={hasAccess} lock={exportsLockFor('manageExternalExports')} open={Boolean(externalExportsVersion)} onClose={() => setExternalExportsVersion(null)} onChange={onExternalExportsChange} />}
      {Boolean(changelogVersion) && <ChangelogDialog version={changelogVersion} open={Boolean(changelogVersion)} onClose={() => setChangelogVersion(null)} />}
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
          targetUrl={getOwnVersionURL(route, reindexTarget.version)}
          repoId={`${reindexTarget.version.short_code || reindexTarget.version.id} [${getVersionLabel(reindexTarget.version)}]`}
          contentType={reindexTarget.contentType}
          label={reindexTarget.label}
          syncVectors={reindexTarget.syncVectors}
          onClose={closeReindexDialog}
        />
      )}
      {Boolean(semanticSearchVersion) && (
        <SemanticSearchDialog
          version={semanticSearchVersion}
          writeURL={getOwnVersionURL(route, semanticSearchVersion)}
          repoId={`${semanticSearchVersion.short_code || semanticSearchVersion.id} [${getVersionLabel(semanticSearchVersion)}]`}
          onClose={closeSemanticSearchDialog}
        />
      )}
    </Box>
  );
};

export default SourceVersionsTab;
