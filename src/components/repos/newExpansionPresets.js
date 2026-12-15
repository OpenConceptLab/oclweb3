// The New Expansion screen's rules (NewExpansion.jsx): which parameters it shows, what each preset sets them to, and what
// a create sends. Every "New Expansion…" leads to that one screen, from the versions tab and from a new collection
// version alike, so these hold wherever it opens.
import { getReleaseName, getUniqueMnemonic } from './releaseExpansion.js'

// The presets, each a starting point for the parameters, never a choice of its own: the screen shows what it sets.
// - latest: the base expansion's parameters with no repo versions named, so each unversioned reference resolves to the
//   latest released version of its repo;
// - match: the base expansion's parameters, naming the repo versions its unversioned references resolved to;
// - same: the base expansion's parameters as they are ("Create similar");
// - head: only from HEAD's default expansion, once the API takes `parameters_from` (oclapi2#1187): HEAD's default
//   expansion's parameters, and the API adds the repo versions and value set versions that expansion used. It replaces
//   match there, since the client can't name a value set's version or a wildcard's pick.
// Without a base expansion there's only latest, from no parameters.
export const LATEST = 'latest', MATCH = 'match', SAME = 'same', HEAD = 'head'
export const PRESETS = [LATEST, MATCH, SAME]

// What the API's create takes, to ask for HEAD's default expansion's parameters and pins
export const PARAMETERS_FROM_HEAD = 'HEAD'

// Whether the API takes `parameters_from` (oclapi2#1187, not released yet). An API that doesn't would ignore it and
// create an expansion without HEAD's parameters, so nothing is sent until the deployment says it's there: the
// `EXPANSION_PARAMETERS_FROM_HEAD` toggle of the API's toggles, or the page's window.EXPANSION_PARAMETERS_FROM_HEAD
// set to true. Without it the screen names the repo versions itself, as match does.
export const supportsParametersFrom = toggles => {
  const flag = typeof window !== 'undefined' ? window.EXPANSION_PARAMETERS_FROM_HEAD : undefined
  return [toggles?.EXPANSION_PARAMETERS_FROM_HEAD, flag].some(value => [true, 'true'].includes(value))
}

// HEAD's default expansion
export const isHeadDefault = expansion => Boolean(expansion?.default) &&
  (expansion.collection_version === 'HEAD' || String(expansion.url || '').includes('/HEAD/expansions/'))

// The parameters OCL applies when it evaluates the references, in the screen's order: the others an expansion stores
// are accepted and ignored, so the screen doesn't show them, and a create sends them only as the base expansion has them.
export const SYSTEM_VERSION = 'system-version'
export const SHOWN_PARAMETERS = [SYSTEM_VERSION, 'activeOnly', 'filter', 'date', 'exclude-system']
const BOOLEAN_PARAMETERS = ['activeOnly']

const withoutSlash = url => String(url || '').replace(/\/+$/, '')

// The keys an expansion stores (oclapi2's default_expansion_parameters): a create refuses any other
export const STORED_PARAMETERS = [
  'filter', 'date', 'count', 'offset', 'includeDesignations', 'activeOnly', 'includeDefinition', 'excludeNested',
  'excludeNotForUI', 'excludePostCoordinated', 'exclude-system', 'system-version', 'check-system-version', 'force-system-version',
  // the pins the API adds for an expansion made with parameters_from (oclapi2#1187): present only on expansions it made,
  // which it takes back on a create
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

// The parameters that pin a version, which the latest released versions leave out
const PIN_PARAMETERS = ['default-valueset-version', 'wildcard-system-version', 'force-system-version']

// A list parameter's entries, from what the API stores (comma-separated) or what the screen holds (one per line)
export const getEntries = value => (Array.isArray(value) ? value : String(value || '').split(/[,\n]/))
  .map(entry => String(entry).trim()).filter(Boolean)

// The repo versions an expansion's unversioned references resolved to, as system-version names them: each source
// version's URL. system-version doesn't reach a collection version (a value set), so those aren't named.
// OCL names a source evaluated at HEAD by its bare URL (version 'HEAD'), which system-version would read as the latest
// release: HEAD is named with /HEAD/.
const getPinURL = version => {
  const url = version?.version_url
  if(!url || version.version !== 'HEAD' || /\/HEAD\/?$/.test(url)) return url
  return `${url.replace(/\/+$/, '')}/HEAD/`
}
export const getResolvedPins = expansion => [...new Set((expansion?.evaluated_source_versions || [])
  .map(getPinURL).filter(Boolean))]

// What the screen shows for each parameter, from stored parameters: list parameters one entry per line
const toFields = (parameters = {}) => Object.fromEntries(SHOWN_PARAMETERS.map(name => {
  if(BOOLEAN_PARAMETERS.includes(name)) return [name, parameters[name] === true]
  return [name, name === SYSTEM_VERSION || name === 'exclude-system' ? getEntries(parameters[name]).join('\n') : String(parameters[name] ?? '')]
}))

// The parameters a preset starts from, as the screen shows them, with `hidden`: the stored parameters the screen
// doesn't show, sent as they are
export const getPresetParameters = (preset, base) => {
  const stored = base?.parameters && typeof base.parameters === 'object' ? normalize(base.parameters) : {}
  const hidden = Object.fromEntries(Object.entries(stored).filter(([name]) => !SHOWN_PARAMETERS.includes(name)))
  if(!base) return { fields: toFields({}), hidden: {} }
  // latest names no version: the pins an expansion made with parameters_from carries go too
  if(preset === LATEST) return {
    fields: toFields({ ...stored, [SYSTEM_VERSION]: '' }),
    hidden: Object.fromEntries(Object.entries(hidden).filter(([name]) => !PIN_PARAMETERS.includes(name))),
  }
  if(preset === MATCH) return { fields: toFields({ ...stored, [SYSTEM_VERSION]: getResolvedPins(base).join(',') }), hidden }
  // head: the API adds what it pins, so what's shown is HEAD's default's parameters, and none of them go as hidden
  if(preset === HEAD) return { fields: toFields(stored), hidden: {} }
  return { fields: toFields(stored), hidden }
}

// The presets the screen offers: all three with a base expansion, else latest only. From HEAD's default, same as HEAD
// takes the place of match once the API takes parameters_from (`sameAsHead`).
export const getPresets = (base, { sameAsHead = false } = {}) => {
  if(!base) return [LATEST]
  return sameAsHead && isHeadDefault(base) ? [LATEST, HEAD, SAME] : PRESETS
}

// An ID none of the version's expansions has, from the preset: the release when there's one newer release, else the
// base expansion's ID, else the day's date
export const getSuggestedID = ({ preset, base, releases = [], expansions = [], today = new Date() }) => {
  const day = today.toISOString().slice(0, 10)
  if(preset === LATEST && releases.length === 1) return getUniqueMnemonic(getReleaseName(releases[0]), expansions)
  if(preset === LATEST) return getUniqueMnemonic(`latest-${day}`, expansions)
  return getUniqueMnemonic(base?.mnemonic || `expansion-${day}`, expansions)
}

// Whether a parameter is as the preset sets it
const isFieldUnchanged = (name, fields, presetFields) => {
  if(BOOLEAN_PARAMETERS.includes(name)) return Boolean(fields?.[name]) === Boolean(presetFields[name])
  // a filter is one text, never a list
  if(name === 'filter') return String(fields?.[name] ?? '').trim() === String(presetFields[name] ?? '').trim()
  return getEntries(fields?.[name]).join('\n') === getEntries(presetFields[name]).join('\n')
}

// What a create sends: the ID, the canonical URL when there's one, and the parameters: the shown ones that are set (a
// list as the API takes it, comma-separated), then the hidden ones as the base has them
export const getCreatePayload = ({ mnemonic, canonicalURL, fields = {}, hidden = {}, preset, base }) => {
  const parameters = { ...hidden }
  // same as HEAD: `parameters_from` and only the parameters changed from HEAD's default's; the API merges them over the
  // parameters and pins it takes from HEAD, so a parameter sent replaces HEAD's whole (a cleared one is sent empty)
  if(preset === HEAD) {
    const { fields: from } = getPresetParameters(HEAD, base)
    SHOWN_PARAMETERS.filter(name => !isFieldUnchanged(name, fields, from)).forEach(name => {
      parameters[name] = BOOLEAN_PARAMETERS.includes(name) ? Boolean(fields[name]) :
        ([SYSTEM_VERSION, 'exclude-system', 'date'].includes(name) ? getEntries(fields[name]).join(',') : String(fields[name] ?? '').trim())
    })
    return {
      mnemonic: String(mnemonic || '').trim(),
      ...(String(canonicalURL || '').trim() ? { canonical_url: String(canonicalURL).trim() } : {}),
      parameters_from: PARAMETERS_FROM_HEAD,
      parameters,
    }
  }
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

// Whether the fields are still what the preset set: once they aren't, the screen says the preset was changed
export const isPresetUnchanged = (preset, base, fields) => {
  const { fields: presetFields } = getPresetParameters(preset, base)
  return SHOWN_PARAMETERS.every(name => isFieldUnchanged(name, fields, presetFields))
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
// compared with the default and set as default through its checks: on HEAD, from HEAD's default, with latest and no
// repo version named (one named isn't the releases it'd be tagged with), while there's news of newer releases
export const isLatestFromHeadDefault = ({ isHead, base, headDefault, preset, pinned }) => Boolean(
  isHead && base?.url && headDefault?.url && base.url === headDefault.url && preset === LATEST && !pinned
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
