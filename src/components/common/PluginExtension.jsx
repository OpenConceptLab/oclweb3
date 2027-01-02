import React from 'react';
import APIService from '../../services/APIService';
import { getCurrentUser } from '../../common/utils';

// What the private package renders at one place on a page; `load` is that place's function in common/plugins/loader. Nothing without it.
const PluginExtension = ({ load, ...props }) => {
  const [Extension, setExtension] = React.useState(null)
  React.useEffect(() => {
    load().then(component => component && setExtension(() => component))
  }, [load])
  return Extension ? <Extension currentUser={getCurrentUser()} APIService={APIService} {...props} /> : null
}

export default PluginExtension;
