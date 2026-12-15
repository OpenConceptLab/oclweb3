// The New Expansion screen's rules (NewExpansion.jsx): which parameters it shows, what each preset fills them with, and
// what a create sends. Every "New Expansion…" leads to that one screen, from the versions tab and from a new collection
// version alike, so these hold wherever it opens.
import { getReleaseName, getUniqueMnemonic } from './releaseExpansion.js'

// Two presets, which only fill the parameters: none (no parameters: each unversioned reference resolves to the latest
// released version of its repo) and a copy of an existing expansion's parameters (HEAD's default expansion first, or any
// other). What a create sends is the parameters shown, nothing else.
export const NONE = 'none', COPY = 'copy'

// HEAD's default expansion: first in the list of expansions to copy from
export const isHeadDefault = expansion => Boolean(expansion?.default) &&
  (expansion.collection_version === 'HEAD' || String(expansion.url || '').includes('/HEAD/expansions/'))

// The parameters shown, in the order of FHIR's $expand parameters and under their FHIR names: of the ones OCL's API
// accepts (STORED_PARAMETERS), those it applies when it evaluates the references. The others it accepts are stored and
// ignored, so they aren't shown, and a copy sends them as the expansion has them.
export const SYSTEM_VERSION = 'system-version'
export const SHOWN_PARAMETERS = ['filter', 'date', 'activeOnly', 'exclude-system', SYSTEM_VERSION]
const BOOLEAN_PARAMETERS = ['activeOnly']

const withoutSlash = url => String(url || '').replace(/\/+$/, '')

// The keys an expansion stores (oclapi2's default_expansion_parameters): a create refuses any other
export const STORED_PARAMETERS = [
  'filter', 'date', 'count', 'offset', 'includeDesignations', 'activeOnly', 'includeDefinition', 'excludeNested',
  'excludeNotForUI', 'excludePostCoordinated', 'exclude-system', 'system-version', 'check-system-version', 'force-system-version',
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

// A list parameter's entries, from what the API stores (comma-separated) or what the screen holds (one per line)
export const getEntries = value => (Array.isArray(value) ? value : String(value || '').split(/[,\n]/))
  .map(entry => String(entry).trim()).filter(Boolean)

// What the screen shows for each parameter, from stored parameters: list parameters one entry per line
const toFields = (parameters = {}) => Object.fromEntries(SHOWN_PARAMETERS.map(name => {
  if(BOOLEAN_PARAMETERS.includes(name)) return [name, parameters[name] === true]
  return [name, name === SYSTEM_VERSION || name === 'exclude-system' ? getEntries(parameters[name]).join('\n') : String(parameters[name] ?? '')]
}))

// Whether a copy also names the repo versions the expansion's unversioned references resolved to (its evaluated source
// versions) in system-version, for each repo it doesn't already name, so the copy has the same members as the expansion
// and not the latest released versions. One switch: false copies the stored parameters alone. A copy opened to move to
// newer releases (the news, a mark's New Expansion…) passes `resolved: false`: naming the old versions would keep it from
// moving. A repo version only a versioned reference names isn't among the evaluated ones, so it gets no entry.
export const COPY_FILLS_RESOLVED_VERSIONS = true

// A system-version entry as FHIR writes it, canonical|version, when OCL's API reads it so (oclapi2 splits an entry at "|"
// and resolves the canonical URL); else the repo version's own URL. A source evaluated at HEAD is named with its version,
// HEAD, or /HEAD/ (OCL gives HEAD's bare URL, which would read as the latest release). A collection version (a value set)
// isn't named: system-version doesn't reach one.
const getPin = version => {
  const url = version?.version_url
  if(!url || String(url).includes('/collections/')) return null
  if(version.canonical_url && version.version) return `${version.canonical_url}|${version.version}`
  if(version.version !== 'HEAD' || /\/HEAD\/?$/.test(url)) return url
  return `${url.replace(/\/+$/, '')}/HEAD/`
}
// Whether an entry already names a version's repo, by its canonical URL (with or without |version) or its URL
const namesRepo = (entry, version) => {
  const name = withoutSlash(String(entry).split('|')[0])
  return Boolean(name) && (name === withoutSlash(version.canonical_url) || name === withoutSlash(version.url) ||
    name.startsWith(`${withoutSlash(version.url)}/`))
}
// The entries of a copy's system-version: those the expansion names, then one per repo it doesn't name
export const getCopiedSystemVersions = (expansion, stored) => {
  const named = getEntries(stored)
  const added = (expansion?.evaluated_source_versions || [])
    .filter(version => !named.some(entry => namesRepo(entry, version)))
    .map(getPin).filter(Boolean)
  return [...named, ...new Set(added)]
}

// The parameters a preset starts from, as the screen shows them, with `hidden`: the stored parameters the screen
// doesn't show, sent as they are. None starts from no parameters; a copy from the expansion's.
export const getPresetParameters = (preset, base, { resolved = true } = {}) => {
  if(preset !== COPY || !base) return { fields: toFields({}), hidden: {} }
  const stored = base.parameters && typeof base.parameters === 'object' ? normalize(base.parameters) : {}
  if(COPY_FILLS_RESOLVED_VERSIONS && resolved) stored[SYSTEM_VERSION] = getCopiedSystemVersions(base, stored[SYSTEM_VERSION]).join(',')
  return { fields: toFields(stored), hidden: Object.fromEntries(Object.entries(stored).filter(([name]) => !SHOWN_PARAMETERS.includes(name))) }
}

// An ID none of the version's expansions has: the release when a copy of HEAD's default has one newer release to move
// to, else the copied expansion's ID, else the day's date
export const getSuggestedID = ({ preset, base, releases = [], expansions = [], today = new Date(), resolved = true }) => {
  const day = today.toISOString().slice(0, 10)
  // named for the release only when the copy names no repo version: with one, it doesn't move to the release
  const pinned = getEntries(normalize(base?.parameters)[SYSTEM_VERSION]).length > 0 ||
    (COPY_FILLS_RESOLVED_VERSIONS && resolved && getCopiedSystemVersions(base, '').length > 0)
  if(preset === COPY && releases.length === 1 && isHeadDefault(base) && !pinned) return getUniqueMnemonic(getReleaseName(releases[0]), expansions)
  return getUniqueMnemonic(preset === COPY && base?.mnemonic ? base.mnemonic : `expansion-${day}`, expansions)
}

// What a create sends: the ID, the canonical URL when there's one, and the parameters: the shown ones that are set (a
// list as the API takes it, comma-separated), then the hidden ones as the copied expansion has them
export const getCreatePayload = ({ mnemonic, canonicalURL, fields = {}, hidden = {} }) => {
  const parameters = { ...hidden }
  SHOWN_PARAMETERS.forEach(name => {
    const value = fields[name]
    if(BOOLEAN_PARAMETERS.includes(name)) {
      if(value) parameters[name] = true
      else delete parameters[name]
      return
    }
    const text = [SYSTEM_VERSION, 'exclude-system', 'date'].includes(name) ? getEntries(value).join(',') : String(value ?? '').trim()
    if(text) parameters[name] = text
    else delete parameters[name]
  })
  return {
    mnemonic: String(mnemonic || '').trim(),
    ...(String(canonicalURL || '').trim() ? { canonical_url: String(canonicalURL).trim() } : {}),
    parameters,
  }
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

// An ID the API takes: letters, digits, and - . _ @
export const isValidID = value => /^[a-zA-Z0-9\-._@]+$/.test(String(value || '').trim())
