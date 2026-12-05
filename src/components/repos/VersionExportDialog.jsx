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
import { formatError, getVersionLabel, getVersionURL } from './versionsTab.styles';
import { canMakeNewExport, createExportWatch, getCheckState, getExportQuery, getQueueState, isWaitingForExport } from './versionExport';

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

// canEdit: whether the person can edit the version, and so make a new export over the one there
const VersionExportDialog = ({ version, open, onClose, canEdit, titleKey = 'repo.export_source_version_title' }) => {
  const { t } = useTranslation();
  const [loading, setLoading] = React.useState(false);
  const [state, setState] = React.useState(null);
  const [error, setError] = React.useState('');
  const exportURL = `${getVersionURL(version)}export/`;

  // Downloads the file if it's there. While waiting, it's checked again in the background, and the answer says whether
  // to go on; isActive is false once the window stopped waiting, so a late answer changes nothing
  const checkExport = React.useCallback(({ waiting = false, isActive = () => true } = {}) => {
    if(!open || !version) return Promise.resolve(false);
    if(!waiting) {
      setLoading(true);
      setState(null);
    }
    setError('');
    return APIService.new().overrideURL(exportURL).request('GET', null, null, { responseType: 'blob' })
      .then(response => {
        if(!isActive()) return false;
        const checkState = getCheckState(response.status);
        if(checkState === 'downloaded') {
          GAService.recordActionEvent('Version Export', 'export_version_download', version?.short_code || version?.id, {
            version: getVersionURL(version)
          });
          downloadBlob(response);
        }
        if(!checkState)
          setError(formatError(response, t('repo.could_not_check_export')));
        // still being made: the state stays as it is, so the window keeps waiting
        else if(!(waiting && checkState === 'processing'))
          setState(checkState);
        return checkState === 'processing';
      })
      .catch(err => {
        if(isActive()) {
          setState(null);
          setError(formatError(get(err, 'response.data') || err, t('repo.could_not_check_export')));
        }
        return false;
      })
      .finally(() => setLoading(false));
  }, [exportURL, open, t, version]);

  React.useEffect(() => {
    checkExport();
  }, [checkExport]);

  // while an export is being made, it's checked again until the file downloads, for as long as the window is open
  const waiting = open && isWaitingForExport(state);
  React.useEffect(() => {
    if(!waiting) return undefined;
    const watch = createExportWatch(() => checkExport({ waiting: true, isActive: () => !watch.isStopped() }));
    watch.start();
    return watch.stop;
  }, [waiting, checkExport]);

  // fresh: a new export over the one there
  const queueExport = fresh => {
    GAService.recordActionEvent(
      'Version Export', fresh ? 'export_version_remake' : 'export_version_queue', version?.short_code || version?.id, {
        version: getVersionURL(version)
      });
    setLoading(true);
    setError('');
    APIService.new().overrideURL(exportURL).post(null, null, null, getExportQuery(fresh), true).then(response => {
      const queueState = getQueueState(response?.status || response?.response?.status);
      if(queueState === 'exists')
        checkExport();
      else if(queueState)
        setState(queueState);
      else
        setError(formatError(response?.data || response, t('repo.could_not_queue_export')));
    }).finally(() => setLoading(false));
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
