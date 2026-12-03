import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const KEYS = {
  dashboard: ['first_steps', 'first_steps_hint', 'find_repos', 'no_updates', 'no_updates_hint', 'no_following', 'no_following_hint', 'no_orgs', 'no_orgs_hint', 'sign_up_title', 'sign_up_hint', 'read_docs'],
  repo: ['create_a_repo', 'no_repos_yet', 'no_repos_yet_hint'],
  user: ['user_has_not_created_public_repos_suffix', 'first_repo', 'first_repo_hint'],
  org: ['create_an_org'],
  auth: ['register'],
  map_project: ['no_projects_yet', 'no_projects_yet_hint', 'create_a_project', 'download_sample_spreadsheet'],
}

for(const language of ['en', 'es', 'pt-BR', 'zh']) {
  test(`a new user's first pages are written in ${language}`, () => {
    const strings = JSON.parse(readFileSync(new URL(`../locales/${language}/translations.json`, import.meta.url)))
    const missing = Object.entries(KEYS).flatMap(([section, keys]) => keys.filter(key => !strings[section]?.[key]).map(key => `${section}.${key}`))
    assert.deepEqual(missing, [])
  })
}
