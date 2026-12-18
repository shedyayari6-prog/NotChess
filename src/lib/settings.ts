import { detectLang, isLang, langInfo, type Lang } from '../i18n/langs'

// Device preferences, kept in localStorage (they are not account data).

export const BOARD_THEMES = [
  { id: 'classic_board', name: 'Classic Board', art: '/assets/boards/classic_board.png' },
  { id: 'arcane_arena', name: 'Arcane Arena', art: '/assets/boards/arcane_arena.png' },
  { id: 'celestial_palace', name: 'Celestial Palace', art: '/assets/boards/celestial_palace.png' },
  { id: 'crystal_realm', name: 'Crystal Realm', art: '/assets/boards/crystal_realm.png' },
  { id: 'dragons_lair', name: "Dragon's Lair", art: '/assets/boards/dragons_lair.png' },
  { id: 'nature_grove', name: 'Nature Grove', art: '/assets/boards/nature_grove.png' },
  { id: 'shadow_realm', name: 'Shadow Realm', art: '/assets/boards/shadow_realm.png' },
  { id: 'void_dimension', name: 'Void Dimension', art: '/assets/boards/void_dimension.png' },
] as const

export type BoardTheme = (typeof BOARD_THEMES)[number]['id']

export interface Settings {
  sound: boolean
  volume: number
  music: boolean
  musicVolume: number
  motion: 'full' | 'reduced' | 'off'
  showLegalMoves: boolean
  autoQueen: boolean
  boardTheme: BoardTheme
  language: Lang
}

export const KEY = 'notchess.settings.v1'

const defaults = (): Settings => ({
  sound: true,
  volume: 0.6,
  music: false,
  musicVolume: 0.3,
  showLegalMoves: true,
  autoQueen: false,
  boardTheme: 'classic_board',
  language: detectLang(),
  motion:
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'reduced'
      : 'full',
})

/** Load saved settings and validate every value. */
export function loadSettings(
  storage?: Pick<Storage, 'getItem'>
): Settings {
  const base = defaults()

  try {
    const raw = JSON.parse(
      (storage ?? localStorage).getItem(KEY) ?? '{}'
    ) as Record<string, unknown>

    const out: Record<string, unknown> = { ...base }

    for (const k of Object.keys(base) as (keyof Settings)[]) {
      const v = raw[k]

      if (typeof v !== typeof base[k]) continue

      if (typeof v === 'number') {
        out[k] = Math.min(1, Math.max(0, v))
      } else if (k === 'motion') {
        if (['full', 'reduced', 'off'].includes(v as string)) {
          out[k] = v
        }
      } else if (k === 'boardTheme') {
        if (BOARD_THEMES.some((theme) => theme.id === v)) {
          out[k] = v
        }
      } else if (k === 'language') {
        if (isLang(v)) {
          out[k] = v
        }
      } else {
        out[k] = v
      }
    }

    return out as unknown as Settings
  } catch {
    return base
  }
}

let current: Settings | undefined

const listeners = new Set<() => void>()

export const getSettings = () => {
  return (current ??= loadSettings())
}

export const subscribeSettings = (fn: () => void) => {
  listeners.add(fn)

  return () => {
    listeners.delete(fn)
  }
}

export function updateSettings(patch: Partial<Settings>) {
  current = {
    ...getSettings(),
    ...patch,
  }

  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Private mode: keep settings in memory.
  }

  document.documentElement.dataset.motion = current.motion
  // Language and reading direction (Arabic is right-to-left).
  document.documentElement.lang = current.language
  document.documentElement.dir = langInfo(current.language).dir

  listeners.forEach((listener) => listener())
}
