import React from 'react';
import APIService from '../services/APIService';
import { PROCESSING_POLL_INTERVAL_MS } from './useProcessingState';
import { parseProcessingValue } from '../components/repos/processingStages';

// Whether the expansion at `url` is processing, from its processing/; null when the read fails
export const readProcessing = url => APIService.new().overrideURL(`${url}processing/`).get(null, null, null, true)
  .then(response => (response?.status === 200 ? parseProcessingValue(response.data) : null))
  .catch(() => null);

// Whether the default expansion a collection version names is processing, for what waits for its build
// (getReleaseWait). It's read when the version names one, and until that first answer it counts as processing; again on
// refresh(), as when a menu opens, since a rebuild can start elsewhere meanwhile; and then on the processing poll's
// interval while it's processing, so what waits for it turns on once it's built, without a reload. With no version,
// nothing is read.
const useDefaultExpansionProcessing = version => {
  const url = version?.expansion_url || null;
  const urlRef = React.useRef(url);
  urlRef.current = url;
  const [read, setRead] = React.useState({ url: null, processing: false });

  const refresh = React.useCallback(() => {
    const target = urlRef.current;
    if(!target) return;
    readProcessing(target).then(processing => {
      if(urlRef.current !== target) return;
      // a failed read keeps the last answer, and polling goes on; with none yet, it counts as built, so nothing waits on
      // a request that failed
      setRead(prev => (processing === null ? (prev.url === target ? prev : { url: target, processing: false }) : { url: target, processing }));
    });
  }, []);

  React.useEffect(() => {
    // an answer read before, on an earlier visit, is forgotten: until this read answers, it counts as processing
    setRead({ url: null, processing: false });
    refresh();
  }, [url, refresh]);

  const processing = Boolean(url) && (read.url !== url || read.processing);
  React.useEffect(() => {
    if(!processing) return undefined;
    const timer = window.setInterval(refresh, PROCESSING_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [processing, refresh]);

  return { processing, refresh };
};

export default useDefaultExpansionProcessing;
