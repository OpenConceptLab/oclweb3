// The New Expansion screen's rules (NewExpansion.jsx): which parameters it shows, what each preset fills them with, and
// what a create sends. Every "New Expansion…" leads to that one screen, from the versions tab and from a new collection
// version alike, so these hold wherever it opens.
import { getReleaseName, getUniqueMnemonic } from './releaseExpansion.js'
import { HEAD_READ } from './expansionReads.js'

// Three presets, which only fill the parameters: none (no parameters: each unversioned reference resolves to the latest
// released version of its repo), a copy of an existing expansion's parameters (HEAD's default expansion first, or any
// other), and custom (the parameters, to set from blank, or from a copy's). What a create sends is the parameters
// shown, nothing else. A new collection version also offers the same as HEAD (HEAD below), sent as parameters_from.
export const NONE = 'none', COPY = 'copy', CUSTOM = 'custom', HEAD = 'head'
const COPIES = [COPY, HEAD]

// HEAD's default expansion: first in the list of expansions to copy from
export const isHeadDefault = expansion => Boolean(expansion?.default) &&
  (expansion.collection_version === 'HEAD' || String(expansion.url || '').includes('/HEAD/expansions/'))

// A new collection version's: HEAD's expansions to copy, its default (by HEAD's expansion_url) first, and "Same as HEAD"
// to start with when it has one
export const getHeadCopyOptions = (expansions, headExpansionURL) => (expansions || [])
  .map(expansion => ({ version: 'HEAD', expansion: { ...expansion, default: Boolean(headExpansionURL) && expansion.url === headExpansionURL } }))
  .sort((a, b) => Number(isHeadDefault(b.expansion)) - Number(isHeadDefault(a.expansion)))
export const getNewVersionStart = headDefault => ({ base: headDefault || null, preset: headDefault ? HEAD : NONE })
// What New Version's screen opens with, from HEAD's expansions read (expansionReads.js); none until they're loaded
export const getNewVersionScreen = (read, headExpansionURL) => {
  if(read?.state !== HEAD_READ.loaded) return null
  const copyFrom = getHeadCopyOptions(read.expansions, headExpansionURL)
  const headDefault = copyFrom.find(option => isHeadDefault(option.expansion))?.expansion || null
  return { copyFrom, headDefault, start: getNewVersionStart(headDefault) }
}

// Every parameter OCL's API accepts on an expansion (oclapi2's default_expansion_parameters), in the order of FHIR's
// $expand parameters and under their FHIR names, each with the value the API gives it when it's left out.
export const SYSTEM_VERSION = 'system-version'
export const PARAMETERS = [
  { name: 'filter', type: 'text' },
  { name: 'date', type: 'text' },
  { name: 'offset', type: 'number' },
  { name: 'count', type: 'number' },
  { name: 'includeDesignations', type: 'boolean', default: true },
  { name: 'includeDefinition', type: 'boolean', default: false },
  { name: 'activeOnly', type: 'boolean', default: false },
  { name: 'excludeNested', type: 'boolean', default: true },
  { name: 'excludeNotForUI', type: 'boolean', default: true },
  { name: 'excludePostCoordinated', type: 'boolean', default: true },
  { name: 'exclude-system', type: 'text' },
  { name: SYSTEM_VERSION, type: 'text' },
  { name: 'check-system-version', type: 'text' },
  { name: 'force-system-version', type: 'text' },
]
export const SHOWN_PARAMETERS = PARAMETERS.map(parameter => parameter.name)
const LIST_PARAMETERS = ['date', 'exclude-system', SYSTEM_VERSION, 'check-system-version', 'force-system-version']

const withoutSlash = url => String(url || '').replace(/\/+$/, '')

// The keys an expansion stores: a create refuses any other
export const STORED_PARAMETERS = [
  ...SHOWN_PARAMETERS,
  // present only on expansions the API made with the pins it adds (oclapi2#1187), which it takes back on a create
  'default-valueset-version', 'wildcard-system-version', 'versionsMatch',
]
// Stored parameters as the API reads them: spaces dropped from their keys (a key written without them wins), and only
// the keys it stores
const normalize = parameters => {
  const normalized = {}
  Object.entries(parameters || {}).forEach(([key, value]) => {
    const name = String(key).replace(/ /g, '')
    if(STORED_PARAMETERS.includes(name) && (!(name in normalized) || name === key)) normalized[name] = value
  })
  return normalized
}

// A list parameter's entries, from what the API stores (comma-separated) or what the screen holds
export const getEntries = value => (Array.isArray(value) ? value : String(value || '').split(/[,\n]/))
  .map(entry => String(entry).trim()).filter(Boolean)

// What the screen shows for each parameter, from stored parameters: a list on one line, comma-separated as the API takes it
const toFields = (parameters = {}) => Object.fromEntries(PARAMETERS.map(({ name, type, ...rest }) => {
  const value = parameters[name]
  if(type === 'boolean') return [name, value === undefined ? rest.default : (value === true || value === 'true')]
  if(LIST_PARAMETERS.includes(name)) return [name, getEntries(value).join(',')]
  if(value === undefined || value === null) return [name, '']
  // a number left at 0 is what the API gives it; a filter or other text is as it is
  return [name, type === 'number' && Number(value) === 0 ? '' : String(value)]
}))

// The parameters a preset fills in, as the screen shows them, with `hidden`: the stored parameters the screen
// doesn't show, sent as they are. None and custom fill none; a copy fills the expansion's.
export const getPresetParameters = (preset, base) => {
  if(!COPIES.includes(preset) || !base) return { fields: toFields({}), hidden: {} }
  const stored = base.parameters && typeof base.parameters === 'object' ? normalize(base.parameters) : {}
  return { fields: toFields(stored), hidden: Object.fromEntries(Object.entries(stored).filter(([name]) => !SHOWN_PARAMETERS.includes(name))) }
}

// An ID none of the version's expansions has: the release when a copy of HEAD's default has one newer release to move
// to, else the copied expansion's ID, else the day's date
export const getSuggestedID = ({ preset, base, releases = [], expansions = [], today = new Date() }) => {
  const day = today.toISOString().slice(0, 10)
  // named for the release only when the copy names no repo version: with one, it doesn't move to the release
  const pinned = getEntries(normalize(base?.parameters)[SYSTEM_VERSION]).length > 0
  if(preset === COPY && releases.length === 1 && isHeadDefault(base) && !pinned) return getUniqueMnemonic(getReleaseName(releases[0]), expansions)
  // an ID that starts with autoexpand- reads as the version's auto-expansion, so a copy of one is named for the day
  const copied = COPIES.includes(preset) && base?.mnemonic && !String(base.mnemonic).startsWith('autoexpand-')
  return getUniqueMnemonic(copied ? base.mnemonic : `expansion-${day}`, expansions)
}

// What a create sends: the ID and the parameters: the shown ones that differ from what the API gives a parameter left
// out (a list as the API takes it, comma-separated), then the hidden ones as the copied expansion has them. An
// expansion's canonical URL isn't asked for here: the API still takes one.
export const getCreatePayload = ({ mnemonic, fields = {}, hidden = {}, preset, base }) => {
  if(preset === HEAD) {
    const changes = getHeadChanges(fields, base)
    return { mnemonic: String(mnemonic || '').trim(), parameters_from: 'HEAD', ...(Object.keys(changes).length ? { parameters: changes } : {}) }
  }
  const parameters = { ...hidden }
  PARAMETERS.forEach(({ name, type, ...rest }) => {
    const value = fields[name]
    if(type === 'boolean') {
      if(value === undefined || value === rest.default) delete parameters[name]
      else parameters[name] = Boolean(value)
      return
    }
    const text = LIST_PARAMETERS.includes(name) ? getEntries(value).join(',') : String(value ?? '').trim()
    // a number left at 0 is what the API gives it
    if(!text || (type === 'number' && /^0+$/.test(text))) delete parameters[name]
    else parameters[name] = type === 'number' && /^\d+$/.test(text) ? Number(text) : text
  })
  return { mnemonic: String(mnemonic || '').trim(), parameters }
}

// Same as HEAD sends only what differs from HEAD's default, which the API merges over HEAD's parameters: by key, an empty
// value applying none, and system-version and force-system-version entry by entry, so an entry can't be taken away
const ENTRY_MERGED = [SYSTEM_VERSION, 'force-system-version']
const toSent = ({ name, type }, value) => {
  if(type === 'boolean') return Boolean(value)
  if(LIST_PARAMETERS.includes(name)) return getEntries(value).join(',')
  const text = String(value ?? '').trim()
  return type === 'number' && /^\d+$/.test(text) ? Number(text) : text
}
const isSame = (parameter, a, b) => {
  const [x, y] = [toSent(parameter, a), toSent(parameter, b)]
  return parameter.type === 'number' ? Number(x || 0) === Number(y || 0) : x === y
}
export const getHeadChanges = (fields = {}, base = null) => {
  const head = getPresetParameters(HEAD, base).fields
  return Object.fromEntries(PARAMETERS.filter(parameter => !isSame(parameter, fields[parameter.name], head[parameter.name]))
    .map(parameter => [parameter.name, toSent(parameter, fields[parameter.name])]))
}
const getEntryRepo = entry => {
  const parts = withoutSlash(entry).split('/').filter(Boolean)
  return entry.startsWith('/') && parts.length >= 5 ? `/${parts.slice(0, 4).join('/')}/` : entry.split('|')[0]
}
export const removesHeadEntry = (fields = {}, base = null) => {
  const head = getPresetParameters(HEAD, base).fields
  return ENTRY_MERGED.some(name => {
    const named = new Set(getEntries(fields[name]).map(getEntryRepo))
    return getEntries(head[name]).some(entry => !named.has(getEntryRepo(entry)))
  })
}

// The repo versions system-version names, as chips can show them: {url, repo, version}; an entry that isn't a repo
// version's URL (a canonical URL|version) is shown as it's written
export const getPinnedRepoVersions = value => getEntries(value).map(entry => {
  const parts = withoutSlash(entry).split('/').filter(Boolean)
  if(entry.startsWith('/') && parts.length >= 5) return { url: entry, repo: parts[3], version: parts[4] }
  const [canonical, version] = entry.split('|')
  return { url: null, repo: canonical, version: version || null }
})

// Whether a create from these goes through the new expansion for newer releases (useReleaseExpansion), so it's
// compared with the default and set as default through its checks: on HEAD, a copy of HEAD's default with no repo
// version named (one named isn't the releases it'd be tagged with), while there's news of newer releases
export const isLatestFromHeadDefault = ({ isHead, base, headDefault, preset, pinned }) => Boolean(
  isHead && base?.url && headDefault?.url && base.url === headDefault.url && preset === COPY && !pinned
)
export const isReleaseCreate = args => isLatestFromHeadDefault(args) && Boolean(args.release?.news?.releases?.length)

// Whether the date parameter is one OCL can apply: YYYY, YYYY-MM, YYYY-MM-DD, or a date and time; several comma-separated
const DATE = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01])([T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?)?)?$/
// a day that exists in its month (no February 30), and a time Date can read
const isRealDay = entry => {
  const [year, month, day] = entry.slice(0, 10).split('-').map(Number)
  if(!day) return true
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day && (entry.length <= 10 || !isNaN(Date.parse(entry.replace(' ', 'T'))))
}
export const isValidDate = value => getEntries(value).every(entry => DATE.test(entry) && isRealDay(entry))

// Whether a number parameter (count, offset) is a whole number of 0 or more, or left blank
export const isValidWholeNumber = value => /^\d*$/.test(String(value ?? '').trim())

// An ID the API takes: letters, digits, and - . _ @
export const isValidID = value => /^[a-zA-Z0-9\-._@]+$/.test(String(value || '').trim())

// The parameters a create checks, as {name: why}: under Same as HEAD only those changed, as HEAD's stored ones aren't sent
export const getInvalidParameters = ({ fields = {}, preset, base }) => {
  const checked = preset === HEAD ? Object.keys(getHeadChanges(fields, base)) : ['date', 'offset', 'count']
  return Object.fromEntries(checked.flatMap(name => {
    if(name === 'date') return isValidDate(fields.date) ? [] : [[name, 'date_invalid']]
    if(['count', 'offset'].includes(name)) return isValidWholeNumber(fields[name]) ? [] : [[name, 'number_invalid']]
    return []
  }))
}
