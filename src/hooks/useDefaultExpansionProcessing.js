import React from 'react';
import APIService from '../services/APIService';
import { PROCESSING_POLL_INTERVAL_MS } from './useProcessingState';
import { parseProcessingValue } from '../components/repos/processingStages';
import { createRequestGuard } from '../components/common/limitNoticePayload';

// Whether the expansion at `url` is processing, from its processing/; null when the read fails
export const readProcessing = url => APIService.new().overrideURL(`${url}processing/`).get(null, null, null, true)
  .then(response => (response?.status === 200 ? parseProcessingValue(response.data) : null))
  .catch(() => null);

// The expansion at `url` as its detail answers it; null when the read fails
export const readExpansion = url => APIService.new().overrideURL(url).get(null, null, null, true)
  .then(response => (response?.status === 200 ? response.data || null : null))
  .catch(() => null);

// Whether the expansion at `url` last failed to build, from its build_failed_at; null when the read fails
export const readBuildFailed = url => readExpansion(url).then(data => (data ? Boolean(data.build_failed_at) : null));

// processing/ has no build_failed_at, so the expansion itself is read once it isn't processing
export const readBuildState = url => readProcessing(url).then(processing => (
  processing === false ?
    readBuildFailed(url).then(buildFailed => ({ processing, buildFailed })) :
    { processing, buildFailed: null }
));

// what failed to read keeps the last answer; with none yet it counts as built, so nothing waits on a failed request
export const nextBuildState = (prev, url, { processing, buildFailed }) => {
  const last = prev.url === url ? prev : { processing: false, buildFailed: false };
  return {
    url,
    processing: processing === null ? last.processing : processing,
    buildFailed: buildFailed === null ? last.buildFailed : buildFailed,
    // a failure kept only because its read failed is read again, so a rebuild that succeeded turns Release on
    unsettled: processing === null ?
      Boolean(last.unsettled) :
      processing === false && buildFailed === null && Boolean(last.buildFailed),
    confirmed: true,
  };
};

// Whether the default expansion a collection version names is processing, for what waits for its build
// (getReleaseWait). It's read whenever the version it's given names one, and until that read answers it counts as
// processing; again on refresh(), as when a menu opens, since a rebuild can start elsewhere meanwhile; and then on the
// processing poll's interval while it's processing, so what waits for it turns on once it's built, without a reload.
// With no version, nothing is read.
const useDefaultExpansionProcessing = version => {
  const url = version?.expansion_url || null;
  const urlRef = React.useRef(url);
  urlRef.current = url;
  const guardRef = React.useRef(createRequestGuard());
  // the last answer read, and whether it's been answered since this visit to its version began
  const [read, setRead] = React.useState({ url: null, processing: false, buildFailed: false, unsettled: false, confirmed: false });

  const refresh = React.useCallback(() => {
    const target = urlRef.current;
    if(!target) return;
    const isLatest = guardRef.current.start();
    readBuildState(target).then(state => {
      if(urlRef.current !== target || !isLatest()) return;
      setRead(prev => nextBuildState(prev, target, state));
    });
  }, []);

  React.useEffect(() => {
    // an answer from an earlier visit stands only once this one's read answers, or fails
    setRead(prev => ({ ...prev, confirmed: false }));
    refresh();
  }, [url, refresh]);

  const current = Boolean(url) && read.url === url && read.confirmed;
  const processing = Boolean(url) && (!current || read.processing);
  const buildFailed = current && !read.processing && read.buildFailed;
  const polls = processing || (current && read.unsettled);
  React.useEffect(() => {
    if(!polls) return undefined;
    const timer = window.setInterval(refresh, PROCESSING_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [polls, refresh]);

  return { processing, buildFailed, refresh };
};

export default useDefaultExpansionProcessing;
