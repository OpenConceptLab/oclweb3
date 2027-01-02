/* eslint-disable spellcheck/spell-checker */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const i18next = (await import('i18next')).default

const LOCALES = ['en', 'es', 'pt-BR', 'zh']
const resources = Object.fromEntries(LOCALES.map(locale => [locale, {
  translation: JSON.parse(readFileSync(new URL(`../locales/${locale}/translations.json`, import.meta.url)).toString())
}]))
const i18n = i18next.createInstance()
await i18n.init({ lng: 'en', fallbackLng: false, resources })

// The Summary line on a user's profile and on an organization (UserStatistics, OrgStatistics)
const EXPECTED = {
  en: ['0 public repositories', '1 public repository', '2 public repositories', '1,200 public repositories'],
  es: ['0 repositorios públicos', '1 repositorio público', '2 repositorios públicos', '1200 repositorios públicos'],
  'pt-BR': ['0 repositórios públicos', '1 repositório público', '2 repositórios públicos', '1.200 repositórios públicos'],
  zh: ['0 个公开存储库', '1 个公开存储库', '2 个公开存储库', '1,200 个公开存储库'],
}

for(const locale of LOCALES)
  test(`the public repositories count reads as one phrase in ${locale}`, () => {
    const t = i18n.getFixedT(locale)
    assert.deepEqual([0, 1, 2, 1200].map(count => t('repo.public_repos_count', { count })), EXPECTED[locale])
  })
