import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const i18next = (await import('i18next')).default
const {
  REASONS, UNKNOWN_REASON_KEY, FRESHNESS_KEYS, getExpansionHealthStatus, getFreshness,
  getHealthReasons, getHeadResolvedRepositories, getMemberClassCounts, getMultipleNamedVersions,
  getVersionHealthStatus, getDefaultExpansionHealthStatus, getHealthDescriptionKey, UNKNOWN_STATE_DESCRIPTION_KEY,
  getHealthChips, getReasonChipKey, CHECKING_CHIP_KEY, HEAD_RESOLVED_CHIP_KEY, NO_MEMBERS_CHIP_KEY,
  HEALTH_POLL_READS, isCheckingHealth, pollHealth,
} = await import('../expansionHealth.js')

// the shape core/collections/health.py stores for an expansion
const health = (state, extra = {}) => ({
  state,
  reasons: [],
  members: {
    concepts: {release: 3, head: 0, unreleased: 0, interim: 0, mismatch: 0, ambiguous: 0, unattributed: 0},
    mappings: {release: 1, head: 0, unreleased: 0, interim: 0, mismatch: 0, ambiguous: 0, unattributed: 0},
  },
  head_resolved_repositories: [],
  multiple_named_versions: [],
  rules_version: 1,
  computed_at: '2026-11-24T10:00:00+00:00',
  ...extra,
})

const EXPANSION_URL = '/orgs/O/collections/C/v1/expansions/autoexpand-v1/'

test('a current health shows its state', () => {
  for(const state of ['healthy', 'head_resolved', 'unhealthy', 'empty'])
    assert.deepEqual(
      getExpansionHealthStatus({health: health(state), health_is_current: true}), {state, freshness: 'current'})
})

test('health_is_current false is out of date with a recheck queued, null is out of date with nothing queued', () => {
  assert.equal(getFreshness(false), 'pending')
  assert.equal(getFreshness(null), 'not_current')
  assert.equal(getFreshness(undefined), 'not_current')
  assert.deepEqual(
    getExpansionHealthStatus({health: health('unhealthy'), health_is_current: false}),
    {state: 'unhealthy', freshness: 'pending'})
  assert.deepEqual(
    getExpansionHealthStatus({health: health('healthy'), health_is_current: null}),
    {state: 'healthy', freshness: 'not_current'})
})

test('never computed shows nothing, unless its first check is queued', () => {
  assert.equal(getExpansionHealthStatus({health: null, health_is_current: null}), null)
  assert.equal(getExpansionHealthStatus({}), null)
  assert.equal(getExpansionHealthStatus(null), null)
  assert.deepEqual(getExpansionHealthStatus({health: null, health_is_current: false}), {state: null, freshness: 'pending'})
})

test("only the version's default expansion shows health: another one's stored health is stale", () => {
  const stored = {health: health('healthy'), health_is_current: true}
  assert.deepEqual(getDefaultExpansionHealthStatus({...stored, default: true}), {state: 'healthy', freshness: 'current'})
  assert.equal(getDefaultExpansionHealthStatus({...stored, default: false}), null)
  // a deleted lock marks non-default expansions not current too
  assert.equal(getDefaultExpansionHealthStatus({health: null, health_is_current: false, default: false}), null)
  assert.equal(getDefaultExpansionHealthStatus(null), null)
})

test('a state this UI does not know yet keeps its own name and gets a generic description', () => {
  assert.deepEqual(
    getExpansionHealthStatus({health: health('partly_healthy'), health_is_current: true}),
    {state: 'partly_healthy', freshness: 'current'})
  const current = state => ({state, freshness: 'current'})
  assert.equal(getHealthDescriptionKey(current('partly_healthy')), UNKNOWN_STATE_DESCRIPTION_KEY)
  assert.equal(
    getHealthDescriptionKey(current('unhealthy'), [{code: 'unresolved_references', problem: true}]),
    'repo.expansion_health.description_problems')
  assert.equal(getHealthDescriptionKey(current('healthy')), 'repo.expansion_health.description_healthy')
  assert.equal(getHealthDescriptionKey({state: null, freshness: 'pending'}), 'repo.expansion_health.description_checking')
})

test("a version shows its default expansion's health, and its own summary until expansions load", () => {
  const version = {expansion_url: EXPANSION_URL, expansion_health: {state: 'healthy', is_current: true}}
  assert.deepEqual(getVersionHealthStatus(version, null), {state: 'healthy', freshness: 'current'})
  assert.deepEqual(
    getVersionHealthStatus(version, {url: EXPANSION_URL, health: health('unhealthy'), health_is_current: true}),
    {state: 'unhealthy', freshness: 'current'})
  assert.deepEqual(
    getVersionHealthStatus(
      {...version, expansion_health: {state: 'healthy', is_current: null}},
      {url: EXPANSION_URL, health: health('unhealthy'), health_is_current: false}),
    {state: 'unhealthy', freshness: 'pending'})
  // another expansion than the default never stands in for the version
  assert.deepEqual(
    getVersionHealthStatus(version, {url: EXPANSION_URL + 'other/', health: health('unhealthy'), health_is_current: true}),
    {state: 'healthy', freshness: 'current'})
  assert.equal(getVersionHealthStatus({expansion_url: EXPANSION_URL, expansion_health: null}, null), null)
  // a freshly fetched expansion that is out of date wins over an older summary that was current
  assert.deepEqual(
    getVersionHealthStatus(
      {expansion_url: EXPANSION_URL, expansion_health: {state: 'unhealthy', is_current: true}},
      {url: EXPANSION_URL, health: health('unhealthy'), health_is_current: null}),
    {state: 'unhealthy', freshness: 'not_current'})
  assert.deepEqual(
    getVersionHealthStatus({expansion_health: {state: 'empty', is_current: null}}, undefined),
    {state: 'empty', freshness: 'not_current'})
})

test("a version is being checked while its default expansion's check is queued, and not once it has a result", () => {
  const version = {expansion_url: EXPANSION_URL, expansion_health: null}
  const expansion = {url: EXPANSION_URL, health: null, health_is_current: false}
  assert.equal(isCheckingHealth(version, expansion), true)
  // an older result is shown while it's checked again
  assert.equal(isCheckingHealth(version, {...expansion, health: health('healthy')}), true)
  assert.equal(isCheckingHealth(version, {...expansion, health: health('healthy'), health_is_current: true}), false)
  // a check that failed leaves nothing queued
  assert.equal(isCheckingHealth(version, {...expansion, health_is_current: null}), false)
  // being built: the page already asks about that, and the build's end starts the check
  assert.equal(isCheckingHealth(version, {...expansion, is_processing: true}), false)
  // an API without health, and a version without a default
  assert.equal(isCheckingHealth(version, {url: EXPANSION_URL}), false)
  assert.equal(isCheckingHealth({expansion_url: null}, null), false)
})

test('the page asks for health at each interval until it is told to stop', t => {
  t.mock.timers.enable()
  let reads = 0
  const stop = pollHealth(() => { reads += 1 }, 1000)
  assert.equal(reads, 0)
  t.mock.timers.tick(2000)
  assert.equal(reads, 2)
  stop()
  t.mock.timers.tick(5000)
  assert.equal(reads, 2)
})

test('the page stops asking for a health that never comes', t => {
  t.mock.timers.enable()
  let reads = 0
  pollHealth(() => { reads += 1 }, 1000)
  t.mock.timers.tick(1000 * (HEALTH_POLL_READS + 5))
  assert.equal(reads, HEALTH_POLL_READS)
})

test('every reason the classifier gives is mapped, with its named URLs', () => {
  const reasons = getHealthReasons(health('unhealthy', {reasons: [
    {code: 'inconsistent_resolution', count: 1, repositories: ['/orgs/O/sources/A/']},
    {code: 'duplicate_repo_versions', count: 2, repositories: ['/orgs/O/sources/A/', '/orgs/O/sources/B/']},
    {code: 'locked_version_deleted', count: 3, versions: ['/orgs/O/sources/A/v1/']},
    {code: 'resource_versioned_references', count: 4},
    {code: 'unresolved_references', count: 1},
    {code: 'filter_not_applied', count: 2},
    {code: 'value_set_without_expansion', count: 1},
    {code: 'system_version_unresolved', count: 1},
    {code: 'unreleased_versions', count: 5},
    {code: 'interim_resource_versions', count: 6},
    {code: 'version_mismatches', count: 7, head_concept: 2, head_mapping: 1},
    {code: 'ambiguous_members', count: 1, head_concept: 0, head_mapping: 0},
    {code: 'unattributed_members', count: 1},
  ]}))
  assert.equal(reasons.length, Object.keys(REASONS).length)
  assert.ok(reasons.every(reason => reason.key !== UNKNOWN_REASON_KEY))
  assert.deepEqual(reasons[1].urls, ['/orgs/O/sources/A/', '/orgs/O/sources/B/'])
  const deleted = reasons.find(reason => reason.code === 'locked_version_deleted')
  assert.deepEqual(deleted.urls, ['/orgs/O/sources/A/v1/'])
  // another owner's private version is counted but not named
  assert.equal(deleted.hiddenCount, 2)
  const mismatches = reasons.find(reason => reason.code === 'version_mismatches')
  assert.equal(mismatches.headConcepts, 2)
  assert.equal(mismatches.headMappings, 1)
  assert.deepEqual(reasons.find(reason => reason.code === 'unreleased_versions').urls, [])
})

test('a reason this UI does not know yet still shows, with its code and count', () => {
  const [reason] = getHealthReasons({reasons: [{code: 'something_new', count: 2}, {count: 1}]})
  assert.equal(reason.key, UNKNOWN_REASON_KEY)
  assert.equal(reason.count, 2)
  assert.deepEqual(getHealthReasons(null), [])
})

test('member counts stay per resource type and drop empty classes and types', () => {
  assert.deepEqual(getMemberClassCounts(health('healthy')), {concepts: {release: 3}, mappings: {release: 1}})
  const conceptsOnly = health('healthy', {members: {concepts: {release: 2, head: 1}, mappings: {release: 0, head: 0}}})
  assert.deepEqual(getMemberClassCounts(conceptsOnly), {concepts: {release: 2, head: 1}})
  assert.deepEqual(getMemberClassCounts(null), {})
  assert.deepEqual(getHeadResolvedRepositories(health('head_resolved', {head_resolved_repositories: ['/orgs/O/sources/A/']})), ['/orgs/O/sources/A/'])
  assert.deepEqual(getMultipleNamedVersions(null), [])
})

const chipIds = (status, stored) => getHealthChips(status, stored).map(chip => chip.id)

test('an expansion that checks out gets no chip, current or not', () => {
  assert.deepEqual(getHealthChips({state: 'healthy', freshness: 'current'}, health('healthy')), [])
  assert.deepEqual(getHealthChips({state: 'healthy', freshness: 'not_current'}, health('healthy')), [])
  assert.deepEqual(getHealthChips(null, null), [])
})

test('each named problem gets its own chip, in the API order, with its count', () => {
  const stored = health('unhealthy', {reasons: [
    {code: 'unresolved_references', count: 3},
    {code: 'filter_not_applied', count: 1},
    {code: 'value_set_without_expansion', count: 2},
    {code: 'system_version_unresolved', count: 1},
  ]})
  const chips = getHealthChips({state: 'unhealthy', freshness: 'current'}, stored)
  assert.deepEqual(chips.map(chip => chip.id), [
    'unresolved_references', 'filter_not_applied', 'value_set_without_expansion', 'system_version_unresolved'])
  assert.ok(chips.every(chip => chip.problem))
  assert.equal(chips[0].count, 3)
  assert.equal(chips[1].key, 'repo.expansion_health.chip_filter_not_applied')
})

test('concept-version references are information: a neutral chip after the problems, whatever the stored state', () => {
  const reasons = [{code: 'resource_versioned_references', count: 2}, {code: 'unresolved_references', count: 1}]
  const chips = getHealthChips({state: 'unhealthy', freshness: 'current'}, health('unhealthy', {reasons}))
  assert.deepEqual(chips.map(chip => [chip.id, chip.problem]), [
    ['unresolved_references', true], ['resource_versioned_references', false]])

  const information = getHealthReasons(health('healthy', {reasons: reasons.slice(0, 1)}))
  const healthy = 'repo.expansion_health.description_healthy'
  assert.equal(getHealthDescriptionKey({state: 'healthy', freshness: 'current'}, information), healthy)
  // stored before the rule changed
  assert.equal(getHealthDescriptionKey({state: 'unhealthy', freshness: 'current'}, information), healthy)
  assert.equal(
    getHealthDescriptionKey({state: 'unhealthy', freshness: 'current'}, information, true),
    'repo.expansion_health.description_head_resolved')
})

test('HEAD and no members are neutral facts, after any named problem', () => {
  const head = getHealthChips(
    {state: 'head_resolved', freshness: 'current'},
    health('head_resolved', {head_resolved_repositories: ['/orgs/O/sources/A/']}))
  assert.deepEqual(head.map(chip => [chip.id, Boolean(chip.problem)]), [['head_resolved', false]])
  const emptyWithProblems = health('empty', {reasons: [{code: 'unresolved_references', count: 1}]})
  assert.deepEqual(chipIds({state: 'empty', freshness: 'current'}, emptyWithProblems), ['unresolved_references', 'no_members'])
  assert.deepEqual(chipIds({state: 'empty', freshness: 'current'}, health('empty')), ['no_members'])
})

test('versions named on purpose get no chip, a source recorded twice does', () => {
  assert.deepEqual(chipIds(
    {state: 'healthy', freshness: 'current'}, health('healthy', {multiple_named_versions: ['/orgs/O/sources/A/']})), [])
  assert.deepEqual(chipIds(
    {state: 'unhealthy', freshness: 'current'},
    health('unhealthy', {reasons: [{code: 'duplicate_repo_versions', count: 1, repositories: ['/orgs/O/sources/A/']}]})),
  ['duplicate_repo_versions'])
})

test('a version summary without reasons names nothing; a queued check says it is checking', () => {
  assert.deepEqual(chipIds({state: 'unhealthy', freshness: 'current'}, undefined), [])
  assert.deepEqual(chipIds({state: null, freshness: 'pending'}, undefined), ['checking'])
  assert.deepEqual(chipIds({state: 'healthy', freshness: 'pending'}, health('healthy')), ['checking'])
  assert.deepEqual(
    getHealthChips({state: 'partly_healthy', freshness: 'current'}, health('partly_healthy')).map(chip => chip.label),
    ['partly_healthy'])
  const [unknown] = getHealthChips(
    {state: 'unhealthy', freshness: 'current'}, health('unhealthy', {reasons: [{code: 'something_new', count: 2}]}))
  assert.equal(unknown.key, UNKNOWN_REASON_KEY)
})

test("chips use the rules page's labels, with the count after them", async () => {
  const translation = JSON.parse(
    readFileSync(new URL('../../../i18n/locales/en/translations.json', import.meta.url)).toString())
  const i18n = i18next.createInstance()
  await i18n.init({lng: 'en', resources: {en: {translation}}})
  const labels = {
    inconsistent_resolution: 'Mixed versions of a source',
    duplicate_repo_versions: 'Source recorded twice',
    locked_version_deleted: 'Locked version deleted',
    filter_not_applied: 'Unsupported filter',
    resource_versioned_references: 'Resource-versioned references',
    unresolved_references: 'References not resolved',
    value_set_without_expansion: 'Value set has no expansion',
    system_version_unresolved: 'Version parameter not found',
    unreleased_versions: 'Unreleased content',
    interim_resource_versions: 'Replaced concept versions',
    version_mismatches: 'Version mismatch',
    ambiguous_members: 'References disagree',
    unattributed_members: 'Members without a reference',
  }
  for(const [code, label] of Object.entries(labels)) {
    assert.equal(i18n.t(getReasonChipKey(code), {count: 1}), label)
    assert.equal(i18n.t(getReasonChipKey(code), {count: 3}), `${label} (3)`)
  }
  assert.equal(i18n.t(HEAD_RESOLVED_CHIP_KEY), 'Uses HEAD')
  assert.equal(i18n.t(NO_MEMBERS_CHIP_KEY), 'No members')
})

test('no chip or health string calls an expansion healthy or unhealthy', () => {
  for(const locale of ['en', 'es', 'pt-BR', 'zh']) {
    const translation = JSON.parse(
      readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url)).toString())
    const keys = Object.keys(translation.repo.expansion_health)
    assert.ok(!keys.some(key => key.startsWith('state_')), locale)
    assert.ok(!keys.some(key => key.includes('unhealthy')), locale)
  }
})

test('every health string is in each language, singular and plural', async () => {
  const keys = [
    ...Object.values(REASONS).map(([key]) => key),
    ...Object.keys(REASONS).map(getReasonChipKey),
    CHECKING_CHIP_KEY, HEAD_RESOLVED_CHIP_KEY, NO_MEMBERS_CHIP_KEY,
    ...Object.values(FRESHNESS_KEYS),
    UNKNOWN_REASON_KEY,
    UNKNOWN_STATE_DESCRIPTION_KEY,
    ...['title', 'view_details', 'description_checking', 'description_problems', 'information', 'checked_at', 'head_resolved_repositories',
      'multiple_named_versions', 'members', 'members_concepts', 'members_mappings', 'head_objects', 'hidden_versions'].map(key => `repo.expansion_health.${key}`),
    ...['healthy', 'head_resolved', 'empty'].map(state => `repo.expansion_health.description_${state}`),
    ...['release', 'head', 'unreleased', 'interim', 'mismatch', 'ambiguous', 'unattributed'].map(
      memberClass => `repo.expansion_health.member_${memberClass}`),
  ]
  for(const locale of ['en', 'es', 'pt-BR', 'zh']) {
    const translation = JSON.parse(
      readFileSync(new URL(`../../../i18n/locales/${locale}/translations.json`, import.meta.url)).toString())
    const i18n = i18next.createInstance()
    await i18n.init({lng: locale, resources: {[locale]: {translation}}})
    for(const key of keys)
      for(const count of [1, 2, 1000000]) {
        const text = i18n.t(key, {count, code: 'x', date: 'd', concepts: 1, mappings: 1})
        assert.notEqual(text, key, `${locale}: ${key} (${count})`)
        assert.ok(!text.includes('{{'), `${locale}: ${key} (${count}) left a placeholder`)
      }
  }
})
