/* eslint-disable spellcheck/spell-checker */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import i18next from 'i18next'

const LANGUAGES = ['en', 'es', 'pt-BR', 'zh']
const read = language => JSON.parse(readFileSync(new URL(`../locales/${language}/translations.json`, import.meta.url)))
const i18n = i18next.createInstance()
await i18n.init({
  fallbackLng: false,
  resources: Object.fromEntries(LANGUAGES.map(language => [language, {translations: read(language)}])),
  defaultNS: 'translations',
})

const PUBLIC_REPOS = {
  en: ['0 public repositories', '1 public repository', '2 public repositories'],
  es: ['0 repositorios públicos', '1 repositorio público', '2 repositorios públicos'],
  'pt-BR': ['0 repositórios públicos', '1 repositório público', '2 repositórios públicos'],
  zh: ['0 个公开存储库', '1 个公开存储库', '2 个公开存储库'],
}

for(const language of LANGUAGES) {
  test(`the Summary counts public repositories in ${language}`, () => {
    assert.deepEqual([0, 1, 2].map(count => i18n.t('repo.public_repos_count', {lng: language, count})), PUBLIC_REPOS[language])
  })

  test(`every Summary count is one sentence in ${language}`, () => {
    for(const key of ['repo.public_repos_count', 'org.member_of_orgs_count', 'org.members_count', 'map_project.mapping_projects_count'])
      for(const count of [0, 1, 2]) {
        const text = i18n.t(key, {lng: language, count})
        assert.ok(text.includes(String(count)) && !text.includes('_count'), `${key} ${count}: ${text}`)
        if(language !== 'zh' && count === 1)
          assert.notEqual(text, i18n.t(key, {lng: language, count: 2}).replace('2', '1'), `${key} has no singular in ${language}`)
      }
  })
}

test('large counts are written the way each language writes numbers', () => {
  assert.equal(i18n.t('repo.public_repos_count', {lng: 'en', count: 1234}), '1,234 public repositories')
  assert.equal(i18n.t('repo.public_repos_count', {lng: 'pt-BR', count: 1234}), '1.234 repositórios públicos')
  for(const key of ['repo.public_repos_count', 'org.member_of_orgs_count', 'org.members_count', 'map_project.mapping_projects_count'])
    for(const language of LANGUAGES)
      assert.equal(i18n.t(key, {lng: language, count: 1000000}), i18n.t(key, {lng: language, count: 1000001}).replace(/1([.,  ]?)000([.,  ]?)001/, '1$1000$2000'), `${key} at a million in ${language}`)
})
