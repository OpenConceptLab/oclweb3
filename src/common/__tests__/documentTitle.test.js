import test from 'node:test'
import assert from 'node:assert/strict'

const { getDocumentTitle } = await import('../documentTitle.js')

const title = pathname => getDocumentTitle(pathname, 'OCL')

test("a concept's or a mapping's tab names its id and its repository", () => {
  const titles = {
    '/orgs/OrgA/sources/LOINC/concepts/2823-3/': '2823-3 - OrgA / LOINC - OCL',
    '/orgs/OrgA/sources/LOINC/2.82/concepts/2823-3/': '2823-3 - OrgA / LOINC / 2.82 - OCL',
    '/users/admin/sources/S/concepts/C1': 'C1 - admin / S - OCL',
    '/users/admin/sources/S/v1/concepts/C1': 'C1 - admin / S / v1 - OCL',
    '/orgs/CIEL/sources/CIEL/mappings/M1/': 'M1 - CIEL / CIEL - OCL',
    '/orgs/CIEL/sources/CIEL/v2025/mappings/M1/': 'M1 - CIEL / CIEL / v2025 - OCL',
    '/users/admin/sources/S/mappings/M1': 'M1 - admin / S - OCL',
    '/users/admin/sources/S/v1/mappings/M1': 'M1 - admin / S / v1 - OCL',
    '/orgs/O/sources/S/concepts/C1/22/': 'C1 - O / S - OCL',
    '/orgs/O/collections/C/HEAD/expansions/e/concepts/C1/': 'C1 - O / C / HEAD - OCL',
    '/orgs/O/sources/S/concepts/a%20b/': 'a b - O / S - OCL',
  }
  Object.entries(titles).forEach(([pathname, expected]) => assert.equal(title(pathname), expected, pathname))
  // The router's pathname is decoded already: the id comes from the browser's own, decoded once
  assert.equal(getDocumentTitle('/orgs/O/sources/S/concepts/a%20b/', 'OCL', '/orgs/O/sources/S/concepts/a%2520b/'), 'a%20b - O / S - OCL')
})

test('every other page keeps its title', () => {
  const titles = {
    '/orgs/OrgA': 'OrgA - OCL',
    '/users/admin/repos': 'repos - admin - OCL',
    '/orgs/OrgA/sources/LOINC/': 'OrgA / LOINC - OCL',
    '/orgs/OrgA/sources/LOINC/2.82/': '2.82 - OrgA / LOINC- OCL',
    '/orgs/OrgA/sources/LOINC/concepts': 'Concepts - OrgA / LOINC- OCL',
    '/users/admin/collections/C/HEAD/mappings': 'admin / C / HEAD - OCL',
    '/search': 'Search - OCL',
    '/imports': 'Imports - OCL',
  }
  Object.entries(titles).forEach(([pathname, expected]) => assert.equal(title(pathname), expected, pathname))
  assert.equal(title('/'), undefined)
})
