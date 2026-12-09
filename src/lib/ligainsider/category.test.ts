import { describe, expect, it } from 'vitest'

import { newsCategory } from './category'

describe('newsCategory', () => {
  it.each([
    ['Sonstiges / Interview / Persönliches', 'misc'],
    ['Angeschlagen', 'doubtful'],
    ['Schwerer angeschlagen ', 'doubtfulSerious'],
    ['Verletzung', 'injured'],
    ['Aufbautraining', 'rehab'],
    ['Fit', 'fit'],
    ['Nicht im Kader', 'notInSquad'],
    ['Tribünengast / Nicht im Kader', 'notInSquad'],
    ['Einsatzchancen', 'lineup'],
    ['Rote Karte', 'redCard'],
    ['5. Gelbe Karte', 'yellowCard'],
    ['Gelb-Rote Karte', 'yellowRedCard'],
    ['Verhandlungen / Verträge / Rechtliches', 'contract'],
    ['Gerüchte', 'rumour'],
    ['Raus aus der Liga', 'leftLeague'],
  ] as const)('reads %j as %s', (tag, category) => {
    expect(newsCategory(tag)).toBe(category)
  })

  it('ignores case and stray whitespace', () => {
    expect(newsCategory('  ANGESCHLAGEN\n')).toBe('doubtful')
    expect(newsCategory('Schwerer   angeschlagen')).toBe('doubtfulSerious')
  })

  it('falls back to other for a label it has never seen', () => {
    expect(newsCategory('Trainerwechsel')).toBe('other')
    expect(newsCategory('Fitnesstest')).toBe('other')
  })

  it('falls back to other for no label at all', () => {
    expect(newsCategory(undefined)).toBe('other')
    expect(newsCategory('   ')).toBe('other')
  })
})
