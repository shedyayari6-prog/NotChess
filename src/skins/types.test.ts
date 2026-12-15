import { describe, expect, it } from 'vitest'
import type { EquippedVisuals } from './types'
import { skinTargetFor, visualForPiece } from './types'

const universal = { id: 'universal', name: 'Universal', imageUrl: '/universal.png', palette: null }
const paletteOnly = { id: 'palette', name: 'Palette', imageUrl: null, palette: null }
const queen = { id: 'queen', name: 'Queen', imageUrl: '/queen.png', palette: null }
const dragon = { id: 'dragon', name: 'Dragon', imageUrl: '/dragon.png', palette: null }

describe('piece skin targeting', () => {
  it('uses the special identity instead of its base movement type', () => {
    const visuals: EquippedVisuals = { '*': universal, q: queen, dragon }
    expect(skinTargetFor('q')).toBe('q')
    expect(skinTargetFor('q', 'dragon')).toBe('dragon')
    expect(visualForPiece(visuals, 'q')?.id).toBe('queen')
    expect(visualForPiece(visuals, 'q', 'dragon')?.id).toBe('dragon')
    expect(visualForPiece({ '*': paletteOnly, q: queen }, 'q', 'dragon')).toBeUndefined()
  })

  it('falls back to a universal appearance without changing piece identity', () => {
    const visuals: EquippedVisuals = { '*': universal, q: queen }
    expect(visualForPiece(visuals, 'r')?.id).toBe('universal')
    expect(visualForPiece(visuals, 'q')?.id).toBe('queen')
    expect(visualForPiece(undefined, 'q')).toBeUndefined()
  })
})
