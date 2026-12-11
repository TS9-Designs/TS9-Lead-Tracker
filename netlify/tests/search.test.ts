import { describe, expect, it } from 'vitest'
import { sizeLabel, type Lead } from '../../src/lib/leads'
import { searchLeads } from '../../src/lib/search'

const lead = (patch: Partial<Lead>) => ({ name: '', email: '', location: '', type: '', phone: '', ...patch }) as Lead
const leads = [
  lead({ name: 'Dana Whitfield', phone: '+1 (555) 019-4471', location: 'Austin, TX' }),
  lead({ name: 'Marcus Bell', email: 'marcus@example.com', type: 'Retail store', phone: '5550138056' }),
]
const names = (q: string) => searchLeads(leads, q).map((l) => l.name)

describe('lead search', () => {
  it('finds by name, town, project and email', () => {
    expect(names('dana')).toEqual(['Dana Whitfield'])
    expect(names('austin')).toEqual(['Dana Whitfield'])
    expect(names('retail')).toEqual(['Marcus Bell'])
    expect(names('marcus@')).toEqual(['Marcus Bell'])
  })
  it('finds by part of a phone number however it is typed', () => {
    expect(names('019-4471')).toEqual(['Dana Whitfield'])
    expect(names('(555) 013')).toEqual(['Marcus Bell'])
  })
  it('returns nothing for a blank search', () => {
    expect(names('  ')).toEqual([])
  })
})

describe('size label', () => {
  it('adds the unit only when the answer has none', () => {
    expect(sizeLabel('6000')).toBe('6000 sq ft')
    expect(sizeLabel('6000 sq ft')).toBe('6000 sq ft')
    expect(sizeLabel('More than 10,000 sqft')).toBe('More than 10,000 sqft')
    expect(sizeLabel('')).toBe('')
  })
})
