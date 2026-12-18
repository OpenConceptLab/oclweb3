// With the lock toggle on, a new collection version's expansion is chosen on the New Expansion screen, opened after
// Submit while "Create an expansion" is ticked; left off, the version is made with none.
export const opensNewExpansion = ({edit, isCollection, lockToggle, autoexpand}) => Boolean(!edit && isCollection && lockToggle && autoexpand)

export const waitsForToggles = ({edit, isCollection, togglesLoaded}) => Boolean(!edit && isCollection && togglesLoaded === false)

export const shouldShowAutoexpand = ({isCollection}) => Boolean(isCollection)

export const getAutoexpandLabelKey = ({edit, lockToggle}) => (!edit && lockToggle ? 'repo.version.form.create_expansion' : 'repo.autoexpand')

// The API releases a new collection version only once the expansion it builds is built
export const createWaitsForExpansion = ({edit, isCollection, autoexpand}) => Boolean(!edit && isCollection && autoexpand)

// An edit sends the default expansion only when it's changed, so one its seed made since the form opened is kept
export const getExpansionURLPayload = ({edit, value, version}) => {
  const expansionURL = value || null
  return (edit && expansionURL === (version?.expansion_url || null)) ? undefined : expansionURL
}

export const getCollectionVersionPayload = ({edit, autoexpand, expansionURL, version, expansion}) => {
  const payload = {autoexpand: typeof autoexpand === 'boolean' ? autoexpand : false}
  const url = getExpansionURLPayload({edit, value: expansionURL, version})
  if(url !== undefined)
    payload.expansion_url = url
  return expansion ? {...payload, expansion, autoexpand: true} : payload
}
