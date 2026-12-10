import { useEffect } from 'react'
import { useLocation } from "react-router-dom";
import { getSiteTitle } from '../../common/utils';
import { getDocumentTitle } from '../../common/documentTitle';

const SITE_TITLE = getSiteTitle()

export default function DocumentTitle() {
    const { pathname } = useLocation();
    // The router's pathname is decoded: two concepts' addresses can differ only in the browser's own
    const rawPathname = window.location.pathname;
    useEffect(() => {
        const title = getDocumentTitle(pathname, SITE_TITLE, rawPathname)
        if(title)
            document.title = title

        return () => document.title = SITE_TITLE
    }, [pathname, rawPathname]);

  return null;
  }
