// Which puzzles this device has solved. Kept in localStorage, like the other device preferences.
import { useSyncExternalStore } from 'react'

const KEY = 'notchess.puzzles.v1'
let solved: ReadonlySet<string> | undefined
const listeners = new Set<() => void>()

function load(): ReadonlySet<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])
  } catch {
    return new Set()
  }
}

export const getSolved = () => (solved ??= load())
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

export function markSolved(id: string) {
  if (getSolved().has(id)) return
  solved = new Set([...getSolved(), id])
  try { localStorage.setItem(KEY, JSON.stringify([...solved])) } catch { /* private mode: keep in memory */ }
  listeners.forEach((fn) => fn())
}

export function resetProgress() {
  solved = new Set()
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  listeners.forEach((fn) => fn())
}

export const useSolved = () => useSyncExternalStore(subscribe, getSolved, getSolved)
