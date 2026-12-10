import { useEffect } from 'react'
import { useLocation } from "react-router-dom";
import { getSiteTitle } from '../../common/utils';
import { getDocumentTitle } from '../../common/documentTitle';

const SITE_TITLE = getSiteTitle()

export default function DocumentTitle() {
    const { pathname } = useLocation();
    useEffect(() => {
        const title = getDocumentTitle(pathname, SITE_TITLE, window.location.pathname)
        if(title)
            document.title = title

        return () => document.title = SITE_TITLE
    }, [pathname]);

  return null;
  }
