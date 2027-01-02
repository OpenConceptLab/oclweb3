import React from 'react';
import { loadOrgSettings } from '../common/plugins/loader';
import APIService from '../services/APIService';
import { getCurrentUser } from '../common/utils';

// The sections of an organization's settings, {key, label, icon, Component}: null while they load, then a list, empty
// when nothing adds one for this viewer
const useOrgSettings = org => {
  const [answer, setAnswer] = React.useState(null)  // {id, role, sections}
  React.useEffect(() => {
    if(!org?.id)
      return undefined
    let current = true
    loadOrgSettings({org, currentUser: getCurrentUser(), APIService}).then(
      sections => current && setAnswer({id: org.id, role: org.user_role, sections})
    )
    return () => { current = false }
  }, [org?.id, org?.user_role])
  // another organization's, or another role's, are never given
  return answer && answer.id === org?.id && answer.role === org?.user_role ? answer.sections : null
}

export default useOrgSettings
