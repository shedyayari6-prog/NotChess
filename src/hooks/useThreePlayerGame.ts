import { useMemo, useState } from 'react'
import { legalAbilities, legalMoves, legalStoneWallCastle, snapshot } from '../engine3/notchess3'
import type { Action, Move, Player, Promotion, Setup, Square } from '../engine3/types'
import { getSettings } from '../lib/settings'

/** Local three-player game (pass & play). Same shape as useChessGame, but resigning removes a player and play continues. */
export interface Remote {
  actions: Action[]
  you?: Player // undefined = spectating
  send(action: Action): void
  resign(): void
}

/** `remote` makes the server the source of truth: actions come from it, and your own actions are sent to it. */
export function useThreePlayerGame(setup: Setup, remote?: Remote) {
  const [local, setMoves] = useState<Action[]>([])
  const moves = remote ? remote.actions : local
  const [inspected, setInspected] = useState<Square>()
  const [picks, setPicks] = useState<Square[]>() // set while aiming an ability
  const [selected, setSelected] = useState<Square>()
  const [pending, setPending] = useState<Move>() // awaiting promotion choice

  const state = useMemo(() => snapshot(moves, setup), [moves, setup])
  const mine = !remote || remote.you === state.turn // only the player to move may act
  const { result } = state
  const targets = useMemo(() => (selected && !picks && !state.result ? legalMoves(moves, selected, setup) : []), [moves, selected, setup, picks])
  const abilities = useMemo(() => (selected ? legalAbilities(moves, selected, setup) : []), [moves, selected, setup])
  const aim = picks ? abilities.filter((a) => picks.every((s, i) => a.picks[i] === s)).map((a) => a.picks[picks.length]) : []
  const stoneWallMove = useMemo(() => (selected ? legalStoneWallCastle(moves, selected, setup) : undefined), [moves, selected, setup])

  const commit = (action: Action) => {
    setPicks(undefined)
    setInspected(undefined)
    if (remote) remote.send(action)
    else setMoves([...moves, action])
    setSelected(undefined)
    setPending(undefined)
  }
  const choosePromotion = (from: Square, to: Square) => {
    if (getSettings().autoQueen) commit({ from, to, promotion: 'q' })
    else setPending({ from, to })
  }

  return {
    ...state, you: remote?.you, selected, targets, pending, inspected, picks, aim, abilities,
    started: moves.length > 0,
    stoneWallAvailable: Boolean(stoneWallMove),
    stoneWallActive: state.effects.some((effect) => effect.type === 'stoneWall'),
    drop(from: Square, to: Square) {
      if (pending || result || picks || !mine) return
      if (!state.pieces.some((p) => p.square === from && p.color === state.turn)) return
      const target = legalMoves(moves, from, setup).find((move) => move.to === to)
      if (!target) return
      if (target.promotion) choosePromotion(from, to)
      else commit({ from, to })
    },
    activate() {
      if (state.pieces.find((p) => p.square === selected)?.special === 'sacreficer') {
        if (stoneWallMove) commit(stoneWallMove)
      } else setPicks(picks ? undefined : [])
    },
    select(square: Square) {
      if (pending) return
      if (picks && selected) {
        if (!aim.includes(square)) return setPicks(undefined)
        const next = [...picks, square]
        const done = abilities.find((a) => a.picks.join() === next.join())
        return done ? commit(done) : setPicks(next)
      }
      setInspected(square)
      if (result) return
      const target = targets.find((m) => m.to === square)
      if (selected && target) {
        if (target.promotion) choosePromotion(selected, square)
        else commit({ from: selected, to: square })
        return
      }
      const own = mine && state.pieces.some((p) => p.square === square && p.color === state.turn)
      setSelected(own && square !== selected ? square : undefined)
    },
    promote: (promotion: Promotion) => pending && commit({ ...pending, promotion }),
    cancelPromotion() { setPending(undefined); setSelected(undefined) },
    /** The player to move leaves the game; the other two play on. */
    resign() { if (result) return; if (remote) remote.resign(); else commit({ resign: true }) },
    reset() { setMoves([]); setSelected(undefined); setPending(undefined); setPicks(undefined); setInspected(undefined) },
  }
}
