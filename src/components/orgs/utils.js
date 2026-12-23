import { isOnePathPart, isOwnOrg } from '../../common/ownAnswer'
import APIService from '../../services/APIService'

// Resolves to {status, org}: a 404 without the org unless the answer is the one the address names
export const fetchOwnOrg = (id, queryParams=null) => {
  if(!isOnePathPart(id))
    return Promise.resolve({status: 404, org: null})
  return APIService.orgs(id).get(null, null, queryParams, true).then(response => {
    const status = response?.status || response?.response?.status
    if(status !== 200)
      return {status, org: null}
    return isOwnOrg(id, response.data) ? {status, org: response.data} : {status: 404, org: null}
  })
}
