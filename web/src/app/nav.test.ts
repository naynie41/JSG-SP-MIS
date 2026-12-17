import { describe, expect, it } from 'vitest'
import { navSectionsFor } from './nav'
import { MDA_ROLES } from '@/features/mda/roles'

const all = () => true

describe('navSectionsFor', () => {
  it('gives a Development Partner the five funding-suite pages', () => {
    const items = navSectionsFor('development_partner', all).flatMap((s) => s.items)
    expect(items.map((i) => i.label)).toEqual(['Overview', 'Programmes', 'People', 'Agencies', 'Map'])
    expect(items.map((i) => i.to)).toEqual(['/partner', '/partner/programmes', '/partner/registry', '/partner/coordination', '/partner/investment'])

    // Overview is an exact-match (index) link so it doesn't stay active on child routes.
    expect(items.find((i) => i.label === 'Overview')?.end).toBe(true)
  })

  it('gives an Executive the five briefing pages', () => {
    const items = navSectionsFor('executive', all).flatMap((s) => s.items)
    expect(items.map((i) => i.label)).toEqual(['Overview', 'Programmes', 'People', 'Agencies', 'Map'])
    expect(items.map((i) => i.to)).toEqual(['/executive', '/executive/programmes', '/executive/registry', '/executive/coordination', '/executive/coverage'])

    // Overview is an exact-match (index) link so it doesn't stay active on child routes.
    expect(items.find((i) => i.label === 'Overview')?.end).toBe(true)
  })

  it('gives SP Coordination and M&E the same oversight pages', () => {
    for (const role of ['sp_coordination', 'mne_officer']) {
      const items = navSectionsFor(role, all).flatMap((s) => s.items)
      expect(items.map((i) => i.to)).toEqual([
        '/oversight',
        '/oversight/programmes',
        '/oversight/beneficiaries',
        '/oversight/service-delivery',
        '/oversight/agencies',
        '/oversight/map',
        '/oversight/reports',
      ])
      expect(items[0].end).toBe(true)
    }
  })

  it('gives every MDA role the six-module workspace', () => {
    // MDA_ROLES is the single source of truth and now holds exactly one entry
    // (FR-UAM-01). Iterating it rather than a literal keeps this honest if it ever grows.
    expect(MDA_ROLES).toEqual(['mda_admin'])

    for (const role of MDA_ROLES) {
      const tos = navSectionsFor(role, all).flatMap((s) => s.items.map((i) => i.to))
      expect(tos).toEqual([
        '/mda',
        '/mda/programmes',
        '/mda/beneficiaries',
        '/mda/service-delivery',
        '/mda/duplicate-resolution',
        '/mda/reports',
      ])
    }
  })

  it('gives a System Administrator the nine console pages', () => {
    const items = navSectionsFor('system_administrator', all).flatMap((s) => s.items)

    expect(items.map((i) => i.label)).toEqual([
      'Overview',
      'Users & access',
      'Organizations',
      'Programme catalog',
      'Registry',
      'Matching rules',
      'Integrations',
      'Reports',
      // Last on purpose: the only section whose output is published to the public
      // resources page rather than consumed inside the console.
      'Resource library',
    ])
    expect(items).toHaveLength(9)
    expect(items.every((i) => i.to.startsWith('/admin'))).toBe(true)

    // Settings is NOT a nav link — it opens from the gear/account affordance — and the
    // audit log lives inside it.
    expect(items.map((i) => i.label)).not.toContain('Settings')
    expect(items.map((i) => i.to)).not.toContain('/admin/settings')
    expect(items.map((i) => i.to)).not.toContain('/admin/audit')

    // Overview is an exact-match (index) link.
    expect(items.find((i) => i.label === 'Overview')?.end).toBe(true)
  })

  it('never offers the console rails to an operator role', () => {
    const tos = navSectionsFor('mda_admin', all).flatMap((s) => s.items.map((i) => i.to))
    expect(tos.some((to) => to.startsWith('/admin'))).toBe(false)
  })

  it('drops items the caller lacks permission for, and empty sections', () => {
    // A partner with no permissions sees no rail (every partner item needs dashboard.view).
    expect(navSectionsFor('development_partner', () => false)).toEqual([])
  })

  it('gives a role with no console no rail', () => {
    expect(navSectionsFor('someone_new', all)).toEqual([])
    expect(navSectionsFor('', all)).toEqual([])
  })
})
