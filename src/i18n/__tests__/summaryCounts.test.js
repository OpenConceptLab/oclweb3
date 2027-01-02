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

// The Summary's other lines (UserStatistics, OrgStatistics) at 0, 1, 2 and a million
const EXPECTED = {
  'org.member_of_orgs_count': {
    en: ['Member of 0 organizations', 'Member of 1 organization', 'Member of 2 organizations', 'Member of 1,000,000 organizations'],
    es: ['Miembro de 0 organizaciones', 'Miembro de 1 organización', 'Miembro de 2 organizaciones', 'Miembro de 1.000.000 de organizaciones'],
    'pt-BR': ['Membro de 0 organizações', 'Membro de 1 organização', 'Membro de 2 organizações', 'Membro de 1.000.000 de organizações'],
    zh: ['0 个组织机构的成员', '1 个组织机构的成员', '2 个组织机构的成员', '1,000,000 个组织机构的成员'],
  },
  'org.members_count': {
    en: ['0 members', '1 member', '2 members', '1,000,000 members'],
    es: ['0 miembros', '1 miembro', '2 miembros', '1.000.000 de miembros'],
    'pt-BR': ['0 membros', '1 membro', '2 membros', '1.000.000 de membros'],
    zh: ['0 名成员', '1 名成员', '2 名成员', '1,000,000 名成员'],
  },
  'map_project.mapping_projects_count': {
    en: ['0 mapping projects', '1 mapping project', '2 mapping projects', '1,000,000 mapping projects'],
    es: ['0 proyectos de mapeo', '1 proyecto de mapeo', '2 proyectos de mapeo', '1.000.000 de proyectos de mapeo'],
    'pt-BR': ['0 projetos de mapeamento', '1 projeto de mapeamento', '2 projetos de mapeamento', '1.000.000 de projetos de mapeamento'],
    zh: ['0 个映射项目', '1 个映射项目', '2 个映射项目', '1,000,000 个映射项目'],
  },
}

for(const [key, byLanguage] of Object.entries(EXPECTED))
  for(const language of LANGUAGES)
    test(`${key} reads as one phrase in ${language}`, () => {
      assert.deepEqual([0, 1, 2, 1000000].map(count => i18n.t(key, {lng: language, count})), byLanguage[language])
    })
