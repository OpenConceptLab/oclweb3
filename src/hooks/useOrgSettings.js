import React from 'react';
import { loadOrgSettings } from '../common/plugins/loader';
import APIService from '../services/APIService';
import { getCurrentUser } from '../common/utils';

// The sections of an organization's settings, {key, label, icon, Component}: null while they load, then a list, empty
// when nothing adds one for this viewer
const useOrgSettings = org => {
  const [sections, setSections] = React.useState(null)
  React.useEffect(() => {
    if(!org?.id)
      return undefined
    let current = true
    loadOrgSettings({org, currentUser: getCurrentUser(), APIService}).then(result => current && setSections(result))
    return () => { current = false }
  }, [org?.id, org?.user_role])
  return sections
}

export default useOrgSettings
