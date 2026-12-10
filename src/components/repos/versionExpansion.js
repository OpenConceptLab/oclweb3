// How a new collection version's expansion is chosen. The popup is asked only with the lock toggle on.
export const shouldAskForExpansion = ({edit, isCollection, lockToggle}) => Boolean(!edit && isCollection && lockToggle)

// A new collection version's Submit waits for the toggles, which decide the popup; false only while they're loading
export const waitsForToggles = ({edit, isCollection, togglesLoaded}) => Boolean(!edit && isCollection && togglesLoaded === false)

export const shouldShowAutoexpand = ({edit, isCollection, lockToggle}) => Boolean(isCollection && (edit || !lockToggle))

export const getExpansionChoices = ({lockToggle, headExpansionURL}) =>
  lockToggle && headExpansionURL ? ['lock', 'latest', 'none'] : ['latest', 'none']

export const getDefaultExpansion = args => getExpansionChoices(args)[0]

export const getExpansionPayload = expansion => expansion ? {expansion, autoexpand: expansion !== 'none'} : {}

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
