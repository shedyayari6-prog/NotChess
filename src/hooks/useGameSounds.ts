import { useEffect, useRef } from 'react'
import type { Color, Result } from '../engine/types'
import { play } from '../lib/sound'

/** Plays a sound for each new move and for the result. `me` is set in online matches. */
export function useGameSounds(history: string[], result: Result | undefined, inCheck: boolean, me?: Color) {
  const last = useRef({ n: history.length, done: !!result })
  useEffect(() => {
    const before = last.current
    last.current = { n: history.length, done: !!result }
    if (result && !before.done) {
      play(!result.winner ? 'draw' : me ? (result.winner === me ? 'win' : 'lose') : 'mate')
    } else if (history.length > before.n) {
      const san = history[history.length - 1]
      play(san.includes(':') ? 'ability' : inCheck ? 'check' : san.includes('x') ? 'capture' : 'move')
    }
  }, [history, result, inCheck, me])
}
