// Ranked pairing rules. Pure functions so they can be tested without sockets or a database.
export const BASE_RANGE = 100      // rating points accepted at once
export const STEP = 50             // added every STEP_MS of waiting
export const STEP_MS = 10_000
export const MAX_RANGE = 800

export interface Waiting { id: string; rating: number; since: number }

export const rangeFor = (waitedMs: number) => Math.min(MAX_RANGE, BASE_RANGE + STEP * Math.floor(Math.max(0, waitedMs) / STEP_MS))

/** Two players may meet when their gap fits the wider of the two windows (whoever has waited longest). Never the same player. */
export const compatible = (a: Waiting, b: Waiting, now: number) =>
  a.id !== b.id && Math.abs(a.rating - b.rating) <= Math.max(rangeFor(now - a.since), rangeFor(now - b.since))

/** Closest rating wins; ties go to whoever has waited longer. */
export function pickPartner<T extends Waiting>(me: T, others: T[], now: number): T | undefined {
  return others.filter((o) => compatible(me, o, now))
    .sort((x, y) => Math.abs(x.rating - me.rating) - Math.abs(y.rating - me.rating) || x.since - y.since)[0]
}

/** Greedy pairing, longest waiter first. Each player appears in at most one pair. */
export function pairAll<T extends Waiting>(queue: T[], now: number): [T, T][] {
  const left = [...queue].sort((a, b) => a.since - b.since), out: [T, T][] = []
  while (left.length) {
    const a = left.shift()!, b = pickPartner(a, left, now)
    if (b) { left.splice(left.indexOf(b), 1); out.push([a, b]) }
  }
  return out
}
