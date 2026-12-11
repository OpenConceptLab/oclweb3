// How a new collection version's expansion is chosen. The popup is asked only with the lock toggle on.
export const shouldAskForExpansion = ({edit, isCollection, lockToggle}) => Boolean(!edit && isCollection && lockToggle)

// A new collection version's Submit waits for the toggles, which decide the popup; false only while they're loading
export const waitsForToggles = ({edit, isCollection, togglesLoaded}) => Boolean(!edit && isCollection && togglesLoaded === false)

export const shouldShowAutoexpand = ({edit, isCollection, lockToggle}) => Boolean(isCollection && (edit || !lockToggle))

// `referencesFrom`: an older version whose references the new one copies, null for HEAD's. Its lock is copied in HEAD's
// place, so lock is offered when it has an expansion.
export const getExpansionChoices = ({lockToggle, headExpansionURL, referencesFrom}) =>
  lockToggle && (referencesFrom ? referencesFrom.expansion_url : headExpansionURL) ? ['lock', 'latest', 'none'] : ['latest', 'none']

export const getDefaultExpansion = args => getExpansionChoices(args)[0]

export const getExpansionPayload = expansion => expansion ? {expansion, autoexpand: expansion !== 'none'} : {}

// The versions a new version can copy references from: the collection's other active versions, built, newest first
export const getReferencesFromChoices = (versions = []) => versions
  .filter(version => version?.id && version.id !== 'HEAD' && version.is_active !== false && !version.is_processing)
  .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))

// One page's items from an APIService response, which resolves with an error body on failure: that throws, so a
// failed page isn't taken for the last one
export const getPageItems = response => {
  if(response?.status !== 200 || !Array.isArray(response?.data))
    throw new Error(response?.detail || response?.message || 'page_failed')
  return response.data
}

// Every page of a list, `getPage(page)` giving one page's items (getPageItems): a page shorter than `limit` is the last
export const collectAllPages = async (getPage, limit) => {
  const items = []
  for(let page = 1; ; page++) {
    const pageItems = await getPage(page)
    items.push(...pageItems)
    if(pageItems.length < limit)
      return items
  }
}

export const getReferencesFromPayload = referencesFrom => referencesFrom?.id ? {references_from: referencesFrom.id} : {}

// A new collection version that builds an expansion is released once that's built (from its menu), not as it's made, as
// the API requires. With the lock toggle, the expansion is chosen after Submit (`expansion`), and every choice but
// "none" builds one; without it, Autoexpand decides.
export const createWaitsForExpansion = ({edit, isCollection, lockToggle, autoexpand, expansion}) =>
  Boolean(!edit && isCollection && (lockToggle ? expansion !== 'none' : autoexpand))

// The default expansion a version form sends: always on create, and on an edit only when it's changed in the form, so a
// default made since the form opened (by the version's seed) is kept. undefined: not sent.
export const getExpansionURLPayload = ({edit, value, version}) => {
  const expansionURL = value || null
  return (edit && expansionURL === (version?.expansion_url || null)) ? undefined : expansionURL
}
