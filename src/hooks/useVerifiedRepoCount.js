import React from 'react';
import APIService from '../services/APIService';
import { getVerifiedFacetCount } from '../components/search/verifiedResults';

// How many of an owner's repositories are verified (their latest released version is), from the verified facet's
// count; null until it's known or when the API sends no such facet
const useVerifiedRepoCount = ownerURL => {
  const [count, setCount] = React.useState(null)
  React.useEffect(() => {
    setCount(null)
    if(!ownerURL)
      return undefined
    let alive = true
    APIService.new().overrideURL(ownerURL).appendToUrl('repos/').get(null, null, {facetsOnly: true}).then(response => {
      if(alive)
        setCount(getVerifiedFacetCount(response?.data?.facets?.fields))
    })
    return () => { alive = false }
  }, [ownerURL])
  return count
}

export default useVerifiedRepoCount;
