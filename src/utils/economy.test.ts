import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { newKey, price, resetsIn, safeImageUrl, safePalette } from './economy'

describe('economy helpers', () => {
  it('creates distinct request keys of acceptable length', () => {
    const a = newKey(), b = newKey()
    expect(a).not.toBe(b)
    expect(a.length).toBeGreaterThanOrEqual(8)
    expect(a.length).toBeLessThanOrEqual(80)
  })
  it('formats prices', () => {
    expect(price(null, null)).toBe('Free')
    expect(price(1500, 'gold')).toBe('1,500 Gold')
    expect(price(60, 'gems')).toBe('60 Gems')
  })
  it('accepts only plain hex palettes', () => {
    const ok = { w: { fill: '#e9d5ff', stroke: '#3b0764' }, b: { fill: '#3b0764', stroke: '#E9D5FF' } }
    expect(safePalette(ok)).toEqual(ok)
    for (const bad of [undefined, {}, { w: ok.w }, { ...ok, b: { fill: 'url(javascript:1)', stroke: '#fff000' } }, { ...ok, w: { fill: '#fff', stroke: '#000000' } }])
      expect(safePalette(bad)).toBeUndefined()
  })
  it('accepts only secure public artwork URLs', () => {
    expect(safeImageUrl('/assets/skins/queen.png')).toBe('/assets/skins/queen.png')
    expect(safeImageUrl('https://example.test/queen.png')).toBe('https://example.test/queen.png')
    for (const bad of ['javascript:alert(1)', '//evil.test/image.png', 'http://example.test/image.png', null])
      expect(safeImageUrl(bad)).toBeUndefined()
  })
  it('computes mission reset times in UTC', () => {
    expect(resetsIn('daily', new Date('2026-12-09T20:00:00Z'))).toBe('4h')
    expect(resetsIn('weekly', new Date('2026-12-09T00:00:00Z'))).toBe('5d 0h') // Wed -> next Mon
  })
})

describe('cosmetics never touch the rules', () => {
  it('keeps the engine, army rules and server move handling free of cosmetic code', () => {
    for (const f of ['src/engine/notchess.ts', 'src/engine/board.ts', 'src/engine/abilities.ts', 'src/engine/pieces.ts', 'src/army/rules.ts'])
      expect(readFileSync(f, 'utf8')).not.toMatch(/cosmetic|skin|palette|economy/i)
    expect(readFileSync('server/hub.ts', 'utf8').match(/skin/g) ?? []).toHaveLength(0)
  })
})
