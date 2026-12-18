import { expect, it } from 'vitest'
import { KEY, loadSettings } from './settings'

const store = (v: string | null) => ({ getItem: (k: string) => (k === KEY ? v : null) })

it('falls back to safe defaults', () => {
  expect(loadSettings(store(null)).sound).toBe(true)
  expect(loadSettings(store('{not json')).volume).toBe(0.6)
  const s = loadSettings(store(JSON.stringify({ sound: 'yes', volume: 7, motion: 'wild', music: true, extra: 1 })))
  expect([s.sound, s.volume, s.motion, s.music]).toEqual([true, 1, 'full', true])
  expect(loadSettings(store(JSON.stringify({ boardTheme: 'crystal_realm' }))).boardTheme).toBe('crystal_realm')
  expect(loadSettings(store(JSON.stringify({ boardTheme: 'unknown' }))).boardTheme).toBe('classic_board')
  expect(loadSettings(store(JSON.stringify({ language: 'ar' }))).language).toBe('ar')
  expect(loadSettings(store(JSON.stringify({ language: 'xx' }))).language).toMatch(/^(en|fr|ar)$/)
})
