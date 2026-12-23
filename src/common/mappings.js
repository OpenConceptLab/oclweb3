// The name a form fills in and saves on a mapping for a concept it links, from the concept's own page: a list doesn't
// say whether it's public. Everyone who can view the mapping sees what's saved on it, so a private concept's name is its
// author's to type.
export const getNameToCopy = concept => concept?.public_can_view ? (concept.display_name || '') : ''

const withLastSlash = url => url.replace(/\/?$/, '/')
const NO_SOURCE = '/concepts/'

// The concept an end of a mapping form points to: its URL, or else its source and code. A code alone has no source
// before its /concepts/, and '' is no concept.
export const conceptAt = (fields, prefix) => {
  const [url, source, code] = ['concept_url', 'source_url', 'concept_code'].map(attr => fields[`${prefix}_${attr}`].value)
  if(url)
    return withLastSlash(url)
  return code ? `${withLastSlash(source || '')}concepts/${encodeURIComponent(code)}/` : ''
}

export const hasSource = concept => Boolean(concept) && !concept.startsWith(NO_SOURCE)

export const isSameConcept = (a, b) => a === b || [[a, b], [b, a]].some(
  ([code, concept]) => code.startsWith(NO_SOURCE) && concept.endsWith(code))
