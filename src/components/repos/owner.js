import APIService from '../../services/APIService';
import { isLoggedIn } from '../../common/utils';

// The API shows a person's record to signed-in people only. A visitor gets what the repository says of its owner.
export const fetchOwner = repo => {
  if(repo.owner_type === 'User' && !isLoggedIn())
    return Promise.resolve({type: 'User', username: repo.owner, url: repo.owner_url})
  return APIService.new().overrideURL(repo.owner_url).get().then(response => response?.data || {})
}
