import test from 'node:test'
import assert from 'node:assert/strict'

const { PRESETS, DEFAULT_CUSTOM_PARAMS, getCascadeRequest, getCascadePresetId, getPresetTransform, getPresetHelpKey, getTransform } = await import('../cascadeRequest.js')

// The cascade each preset sends in the request body. The references API reads the cascade only there,
// and a bare method name cascades one level along every map type.
const SENT = {
  none: undefined,
  sourcemappings: {method: 'sourcemappings'},
  sourcetoconcepts: {method: 'sourcetoconcepts', map_types: 'Q-AND-A,CONCEPT-SET', cascade_levels: '*', return_map_types: '*'},
  custom: {method: 'sourcetoconcepts', cascade_levels: '*', return_map_types: '*'},
}

test('every preset is covered', () => {
  assert.deepEqual(PRESETS.map(preset => preset.id), Object.keys(SENT))
})

Object.entries(SENT).forEach(([presetId, cascade]) => {
  test(`${presetId} sends its cascade in the body, and Transform asks for extensional references`, () => {
    assert.deepEqual(getCascadeRequest(presetId, DEFAULT_CUSTOM_PARAMS, false), {cascade, queryParams: undefined})
    assert.deepEqual(
      getCascadeRequest(presetId, DEFAULT_CUSTOM_PARAMS, true),
      {cascade, queryParams: {transformReferences: 'extensional'}}
    )
  })
})

test('custom levels go as a number and map types as a list without spaces; blank fields are left out', () => {
  const params = {
    method: 'sourcemappings',
    map_types: ' Q-AND-A, CONCEPT-SET ,',
    exclude_map_types: 'SAME-AS',
    cascade_levels: ' 2 ',
    return_map_types: '',
  }
  assert.deepEqual(
    getCascadeRequest('custom', params, false).cascade,
    {method: 'sourcemappings', map_types: 'Q-AND-A,CONCEPT-SET', exclude_map_types: 'SAME-AS', cascade_levels: 2}
  )
})

test('a saved cascade is the preset only when it says exactly what the preset sends', () => {
  assert.equal(getCascadePresetId(undefined), 'none')
  assert.equal(getCascadePresetId('sourcemappings'), 'sourcemappings')
  assert.equal(getCascadePresetId(SENT.sourcetoconcepts), 'sourcetoconcepts')
  assert.equal(getCascadePresetId({return_map_types: '*', cascade_levels: '*', map_types: 'Q-AND-A,CONCEPT-SET,', method: 'SourceToConcepts'}), 'sourcetoconcepts')
  assert.equal(getCascadePresetId({...SENT.sourcetoconcepts, map_types: 'Q-AND-A, CONCEPT-SET'}), 'custom')
  assert.equal(getCascadePresetId({...SENT.sourcetoconcepts, return_map_types: '*,'}), 'custom')
  assert.equal(getCascadePresetId('sourcetoconcepts'), 'custom')
  assert.equal(getCascadePresetId({...SENT.sourcetoconcepts, map_types: 'SAME-AS'}), 'custom')
  assert.equal(getCascadePresetId({...SENT.sourcetoconcepts, exclude_map_types: 'SAME-AS'}), 'custom')
  assert.equal(getCascadePresetId({...SENT.sourcetoconcepts, cascade_hierarchy: false}), 'custom')
  assert.equal(getCascadePresetId({method: 'sourcemappings', map_types: 'SAME-AS'}), 'custom')
})

test('choosing answers and set members ticks Transform, as TBv2\'s OpenMRS-compatible cascade did; the others leave it off', () => {
  assert.deepEqual(
    Object.fromEntries(PRESETS.map(preset => [preset.id, getPresetTransform(preset.id)])),
    {none: false, sourcemappings: false, sourcetoconcepts: true, custom: false}
  )
  assert.deepEqual(
    getCascadeRequest('sourcetoconcepts', DEFAULT_CUSTOM_PARAMS, getPresetTransform('sourcetoconcepts')),
    {cascade: SENT.sourcetoconcepts, queryParams: {transformReferences: 'extensional'}}
  )
})

test('a pinned release leaves Transform for the user to tick: a transformed reference would follow HEAD instead', () => {
  assert.equal(getPresetTransform('sourcetoconcepts', true), false)
  assert.equal(getPresetHelpKey('sourcetoconcepts', true), 'reference.concepts_with_answers_and_set_members_pinned_help')
  assert.equal(getPresetHelpKey('sourcetoconcepts', false), 'reference.concepts_with_answers_and_set_members_help')
  assert.equal(getPresetHelpKey('none', true), undefined)
})

test('a Transform choice holds only while the pin it was made under holds: pinning a release asks for it again', () => {
  const ticked = {pinned: false, value: true}
  assert.equal(getTransform(ticked, 'sourcetoconcepts', false), true)
  assert.equal(getTransform(ticked, 'sourcetoconcepts', true), false)
  assert.equal(getTransform({pinned: true, value: true}, 'sourcetoconcepts', true), true)
  assert.equal(getTransform({pinned: false, value: false}, 'sourcetoconcepts', false), false)
  assert.equal(getTransform(null, 'sourcetoconcepts', false), true)
  assert.equal(getTransform(null, 'none', false), false)
})
