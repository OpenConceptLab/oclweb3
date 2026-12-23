// The name a form fills in and saves on a mapping for a concept it links, from the concept's own page: a list doesn't
// say whether it's public. Everyone who can view the mapping sees what's saved on it, so a private concept's name is its
// author's to type.
export const getNameToCopy = concept => concept?.public_can_view ? (concept.display_name || '') : ''

const withLastSlash = url => url.replace(/\/?$/, '/')

// The concept an end of a mapping form points to: its URL, or else its source and code ('/concepts/<code>/' for a code
// alone), and '' for none
export const conceptAt = (fields, prefix) => {
  const [url, source, code] = ['concept_url', 'source_url', 'concept_code'].map(attr => fields[`${prefix}_${attr}`].value)
  if(url)
    return withLastSlash(url)
  return code ? `${withLastSlash(source || '')}concepts/${encodeURIComponent(code)}/` : ''
}

export const withoutSource = concept => concept.slice(Math.max(concept.lastIndexOf('/concepts/'), 0))
