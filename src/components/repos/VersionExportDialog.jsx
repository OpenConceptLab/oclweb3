import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Tooltip
} from '@mui/material';
import { Download as ExportIcon } from '@mui/icons-material';
import get from 'lodash/get';

import APIService from '../../services/APIService';
import GAService from '../../services/GAService';
import { formatError, getVersionLabel } from './versionsTab.styles';
import {
  MAX_FAILED_CHECKS, canMakeNewExport, createExportWatch, getCheckState, getExportQuery, getFileStamp, getQueueState,
  isWaitingForExport, readWaitingCheck, skipFileStamped
} from './versionExport';

const getFilenameFromContentDisposition = contentDisposition => {
  if(!contentDisposition) return null;
  const filenameMatch = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i) || contentDisposition.match(/filename="?([^";]+)"?/i);
  return filenameMatch?.[1] ? decodeURIComponent(filenameMatch[1].replace(/"/g, '').trim()) : null;
};

const getFilenameFromURL = url => {
  if(!url) return null;
  try {
    const parsedURL = new URL(url);
    const filename = getFilenameFromContentDisposition(parsedURL.searchParams.get('response-content-disposition'));
    if(filename) return filename;
    const lastSegment = parsedURL.pathname.split('/').filter(Boolean).pop();
    return lastSegment ? decodeURIComponent(lastSegment) : null;
  } catch (e) {
    const lastSegment = url.split('?')[0].split('/').filter(Boolean).pop();
    return lastSegment ? decodeURIComponent(lastSegment) : null;
  }
};

export const downloadBlob = (response, fallbackName) => {
  const contentType = get(response, 'headers.content-type') || get(response, 'data.type') || 'application/octet-stream';
  const filename = getFilenameFromContentDisposition(get(response, 'headers.content-disposition')) ||
        fallbackName ||
        getFilenameFromURL(get(response, 'headers.location')) ||
        getFilenameFromURL(get(response, 'request.responseURL')) ||
        'export.zip';
  const blob = response.data instanceof Blob ? response.data : new Blob([response.data], { type: contentType });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
};

// writeURL: the version's own address, checked by the tab (getOwnVersionURL)
// canEdit: whether the person can edit the version, and so make a new export over the one there
const VersionExportDialog = ({ version, writeURL, open, onClose, canEdit, titleKey = 'repo.export_source_version_title' }) => {
  const { t } = useTranslation();
  const [loading, setLoading] = React.useState(false);
  const [state, setState] = React.useState(null);
  const [error, setError] = React.useState('');
  const exportURL = `${writeURL}export/`;

  // false once the window is closed (it's unmounted then), so an answer that comes later changes nothing
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  // the export the window waits for: whether it replaces a file (fresh) and that file's stamp (previous), whether a
  // check saw it being made, since when
  const pending = React.useRef(null);
  // the stamp of the file the window downloaded
  const downloadedStamp = React.useRef(null);
  const waitFor = (fresh, seenRunning) => {
    pending.current = {
      fresh: Boolean(fresh), previous: fresh ? downloadedStamp.current : null, seenRunning, since: Date.now(), failures: 0
    };
  };

  const getExport = React.useCallback(
    (config = {}) => APIService.new().overrideURL(exportURL).request('GET', null, null, { responseType: 'blob', ...config }),
    [exportURL]);

  const downloadExport = React.useCallback(response => {
    GAService.recordActionEvent('Version Export', 'export_version_download', version?.short_code || version?.id, {
      version: writeURL
    });
    downloadBlob(response);
    downloadedStamp.current = getFileStamp(response);
    setState('downloaded');
  }, [version, writeURL]);

  // when the window opens: downloads the file if it's there
  const checkExport = React.useCallback(() => {
    if(!open || !version) return;
    setLoading(true);
    setState(null);
    setError('');
    getExport()
      .then(response => {
        if(!alive.current) return;
        const checkState = getCheckState(response.status);
        if(!checkState)
          return setError(formatError(response, t('repo.could_not_check_export')));
        if(checkState === 'processing')
          waitFor(false, true);
        if(checkState === 'downloaded')
          downloadExport(response);
        else
          setState(checkState);
      })
      .catch(err => alive.current && setError(formatError(get(err, 'response.data') || err, t('repo.could_not_check_export'))))
      .finally(() => alive.current && setLoading(false));
  }, [open, version, getExport, downloadExport, t]);

  React.useEffect(() => {
    checkExport();
  }, [checkExport]);

  // one check while waiting (readWaitingCheck), which says whether to go on: a failed one is tried again, up to
  // MAX_FAILED_CHECKS in a row. The file a new export replaces is read only as far as its headers.
  const checkWhileWaiting = React.useCallback(isActive => {
    const wait = pending.current;
    const skip = skipFileStamped(wait?.fresh ? wait.previous : null);
    return getExport({ signal: skip.signal, onDownloadProgress: skip.onDownloadProgress })
      .catch(err => skip.wasSkipped() ?
        { status: 200, headers: { 'last-modified': wait.previous } } :
        { status: get(err, 'response.status') || null, failure: err })
      .then(response => {
        if(!isActive() || !wait) return false;
        const outcome = readWaitingCheck(response.status, wait, { stamp: getFileStamp(response) });
        if(response.status === 208)
          wait.seenRunning = true;
        if(outcome === 'retry') {
          wait.failures += 1;
          if(wait.failures < MAX_FAILED_CHECKS) return true;
          setState(null);
          setError(formatError(get(response, 'failure.response.data') || response.failure || response, t('repo.could_not_check_export')));
          return false;
        }
        wait.failures = 0;
        if(outcome === 'failed') {
          setState(null);
          setError(t('repo.new_export_failed'));
          return false;
        }
        if(outcome === 'download')
          downloadExport(response);
        else if(outcome === 'missing')
          setState('missing');
        return outcome === 'wait';
      });
  }, [getExport, downloadExport, t]);

  // while an export is queued or being made, it's checked again until the file downloads, for as long as the window is
  // open
  const waiting = open && isWaitingForExport(state);
  React.useEffect(() => {
    if(!waiting) return undefined;
    const watch = createExportWatch(() => checkWhileWaiting(() => alive.current && !watch.isStopped()));
    watch.start();
    return watch.stop;
  }, [waiting, checkWhileWaiting]);

  // fresh: a new export over the one there
  const queueExport = fresh => {
    GAService.recordActionEvent(
      'Version Export', fresh ? 'export_version_remake' : 'export_version_queue', version?.short_code || version?.id, {
        version: writeURL
      });
    setLoading(true);
    setError('');
    APIService.new().overrideURL(exportURL).post(null, null, null, getExportQuery(fresh), true).then(response => {
      if(!alive.current) return;
      const queueState = getQueueState(response?.status || response?.response?.status);
      // the file is there: downloaded as when the window opens
      if(queueState === 'exists')
        return checkExport();
      setLoading(false);
      if(!queueState)
        return setError(formatError(response?.data || response, t('repo.could_not_queue_export')));
      waitFor(fresh, queueState === 'processing');
      setState(queueState);
    }).catch(err => {
      if(!alive.current) return;
      setLoading(false);
      setError(formatError(get(err, 'response.data') || err, t('repo.could_not_queue_export')));
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t(titleKey, { repo: version?.short_code || version?.id, version: getVersionLabel(version) })}</DialogTitle>
      <DialogContent dividers>
        {loading && <Alert severity="warning" icon={<CircularProgress size={16} />}>{t('repo.checking_export_status')}</Alert>}
        {!loading && state === 'downloaded' && <Alert severity="success">{t('repo.downloaded_cached_export')}</Alert>}
        {!loading && waiting && <Alert severity="info" icon={<CircularProgress size={16} />}>{t('repo.export_being_made')}</Alert>}
        {!loading && state === 'missing' && (
          <Stack spacing={2}>
            <Alert severity="warning">{t('repo.no_cached_export')}</Alert>
            <Button variant="contained" onClick={() => queueExport()} startIcon={<ExportIcon />}>{t('repo.queue_export')}</Button>
          </Stack>
        )}
        {Boolean(error) && <Alert severity="error">{error}</Alert>}
      </DialogContent>
      <DialogActions>
        {!loading && canMakeNewExport(state, canEdit) && (
          <Tooltip title={t('repo.make_new_export_tooltip')} describeChild>
            <Button onClick={() => queueExport(true)}>{t('repo.make_new_export')}</Button>
          </Tooltip>
        )}
        <Button onClick={onClose}>{t('common.close')}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default VersionExportDialog;
