// What TBv3 sends for the Cascade and Transform choices when it adds references to a collection.
// The references API reads the cascade only from the request body, and a bare method name cascades one level
// along every map type, so each choice is a cascade object with the API's keys.

export const PRESETS = [
  {
    id: 'none',
    labelKey: 'common.none',
    params: {},
  },
  {
    id: 'sourcemappings',
    labelKey: 'reference.source_mappings',
    params: { method: 'sourcemappings' },
  },
  {
    id: 'sourcetoconcepts',
    labelKey: 'reference.concepts_with_answers_and_set_members',
    helpKey: 'reference.concepts_with_answers_and_set_members_help',
    pinnedHelpKey: 'reference.concepts_with_answers_and_set_members_pinned_help',
    transform: true,
    params: { method: 'sourcetoconcepts', map_types: 'Q-AND-A,CONCEPT-SET', cascade_levels: '*', return_map_types: '*' },
  },
  {
    id: 'custom',
    labelKey: 'common.custom',
  },
]

export const DEFAULT_CUSTOM_PARAMS = {
  method: 'sourcetoconcepts',
  map_types: '',
  exclude_map_types: '',
  cascade_levels: '*',
  return_map_types: '*',
}

const METHOD_LABEL_KEYS = {
  sourcetoconcepts: 'reference.mappings_and_target_concepts',
  sourcemappings: 'reference.source_mappings',
}

export const CASCADE_METHODS = Object.keys(METHOD_LABEL_KEYS)

export const getCascadeMethodLabel = (method, t) => {
  const key = METHOD_LABEL_KEYS[String(method || '').toLowerCase()]
  return key ? t(key) : method
}

const WILDCARD_PARAMS = ['cascade_levels', 'return_map_types']

export const isCascadeWildcard = (param, value) => value === '*' && WILDCARD_PARAMS.includes(param)

const PARAM_LABEL_KEYS = {
  method: 'reference.cascade',
  map_types: 'reference.map_types',
  exclude_map_types: 'reference.exclude_map_types',
  cascade_levels: 'reference.cascade_levels',
  return_map_types: 'reference.return_map_types',
}

export const getCascadeParamLabel = (param, t) => PARAM_LABEL_KEYS[param] && t(PARAM_LABEL_KEYS[param])

const MAP_TYPE_KEYS = ['map_types', 'exclude_map_types', 'return_map_types']

// The custom form's fields are text: levels go as a number (or *), map types as a list without spaces,
// and a blank field is left out so the API applies its default
const toCascade = params => {
  if(!params?.method)
    return undefined

  const cascade = {method: params.method}
  const levels = String(params.cascade_levels ?? '').trim()
  if(levels)
    cascade.cascade_levels = /^\d+$/.test(levels) ? Number(levels) : levels
  MAP_TYPE_KEYS.forEach(key => {
    const mapTypes = String(params[key] ?? '').split(',').map(mapType => mapType.trim()).filter(Boolean).join(',')
    if(mapTypes)
      cascade[key] = mapTypes
  })
  return cascade
}

export const getPresetTransform = (presetId, pinned = false) =>
  !pinned && Boolean(PRESETS.find(preset => preset.id === presetId)?.transform)

export const getTransform = (choice, presetId, pinned = false) =>
  choice?.pinned === pinned ? choice.value : getPresetTransform(presetId, pinned)

export const getPresetHelpKey = (presetId, pinned = false) => {
  const preset = PRESETS.find(preset => preset.id === presetId)
  return (pinned && preset?.pinnedHelpKey) || preset?.helpKey
}

// Transform stores each concept and mapping the reference resolves to as its own extensional reference
export const getCascadeRequest = (presetId, customParams, transform) => ({
  cascade: toCascade(presetId === 'custom' ? customParams : PRESETS.find(preset => preset.id === presetId)?.params),
  queryParams: transform ? {transformReferences: 'extensional'} : undefined,
})

const FOLLOWED_MAP_TYPE_KEYS = ['map_types', 'exclude_map_types']

const normalizeCascade = cascade => {
  const params = typeof cascade === 'string' ? {method: cascade} : {...cascade}
  if(!params.method)
    return undefined
  params.method = String(params.method).toLowerCase()
  FOLLOWED_MAP_TYPE_KEYS.forEach(key => {
    const mapTypes = String(params[key] ?? '').split(',').filter(Boolean).join(',')
    if(mapTypes)
      params[key] = mapTypes
    else
      delete params[key]
  })
  return params
}

const sortedEntries = cascade => JSON.stringify(Object.entries(cascade).sort(([a], [b]) => a.localeCompare(b)))

export const getCascadePresetId = cascade => {
  const normalized = normalizeCascade(cascade)
  if(!normalized)
    return 'none'
  const preset = PRESETS.find(preset => preset.params?.method && sortedEntries(toCascade(preset.params)) === sortedEntries(normalized))
  return preset?.id || 'custom'
}

export const getCascadeLabel = (cascade, t) => {
  const normalized = normalizeCascade(cascade)
  if(!normalized)
    return undefined
  const preset = PRESETS.find(preset => preset.id === getCascadePresetId(cascade))
  return preset?.params ? t(preset.labelKey) : getCascadeMethodLabel(normalized.method, t)
}
