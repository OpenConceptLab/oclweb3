import React from 'react';
import APIService from '../services/APIService';
import { PROCESSING_POLL_INTERVAL_MS } from './useProcessingState';
import { parseProcessingValue } from '../components/repos/processingStages';

// Whether the expansion at `url` is processing, from its processing/: false when it's gone (404), as one that was
// deleted is built no more, and null when the read fails otherwise
export const readProcessing = url => APIService.new().overrideURL(`${url}processing/`).get(null, null, null, true)
  .then(response => {
    const status = response?.status || response?.response?.status;
    if(status === 200) return parseProcessingValue(response.data);
    return status === 404 ? false : null;
  })
  .catch(() => null);

// Whether the default expansion a collection version names is processing, for what waits for its build
// (getReleaseWait). It's read whenever the version it's given names one, and until that read answers it counts as
// processing; again on refresh(), as when a menu opens, since a rebuild can start elsewhere meanwhile; and then on the
// processing poll's interval while it's processing, so what waits for it turns on once it's built, without a reload.
// With no version, nothing is read.
const useDefaultExpansionProcessing = version => {
  const url = version?.expansion_url || null;
  const urlRef = React.useRef(url);
  urlRef.current = url;
  // the last answer read, and whether it's been answered since this visit to its version began
  const [read, setRead] = React.useState({ url: null, processing: false, confirmed: false });

  const refresh = React.useCallback(() => {
    const target = urlRef.current;
    if(!target) return;
    readProcessing(target).then(processing => {
      if(urlRef.current !== target) return;
      // a failed read keeps the last answer, and polling goes on; with none yet, it counts as built, so nothing waits on
      // a request that failed
      setRead(prev => {
        if(processing !== null) return { url: target, processing, confirmed: true };
        return prev.url === target ? { ...prev, confirmed: true } :
          { url: target, processing: false, confirmed: true };
      });
    });
  }, []);

  React.useEffect(() => {
    // an answer from an earlier visit stands only once this one's read answers, or fails
    setRead(prev => ({ ...prev, confirmed: false }));
    refresh();
  }, [url, refresh]);

  const processing = Boolean(url) && (read.url !== url || !read.confirmed || read.processing);
  React.useEffect(() => {
    if(!processing) return undefined;
    const timer = window.setInterval(refresh, PROCESSING_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [processing, refresh]);

  return { processing, refresh };
};

export default useDefaultExpansionProcessing;
