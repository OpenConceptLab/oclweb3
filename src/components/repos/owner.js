import APIService from '../../services/APIService';
import { isLoggedIn } from '../../common/utils';

// The API shows a person's record to signed-in people only, and a private organization's to its members. Anyone else gets
// what the repository says of its owner.
export const fetchOwner = repo => {
  const isPerson = repo.owner_type === 'User'
  const owner = {type: repo.owner_type, [isPerson ? 'username' : 'id']: repo.owner, url: repo.owner_url}
  if(isPerson && !isLoggedIn())
    return Promise.resolve(owner)
  return APIService.new().overrideURL(repo.owner_url).get().then(response => response?.data || owner)
}
