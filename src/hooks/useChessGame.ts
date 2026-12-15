import { useMemo, useState } from 'react'
import { getSettings } from '../lib/settings'
import { legalAbilities, legalMoves, legalSacrificePieces, legalSacrificeTargets, pieceValue, snapshot } from '../engine/notchess'
import type { Action, Color, Move, Promotion, Result, SacrificeAction, Setup, Square } from '../engine/types'

/** Online mode: the server owns the move list; actions are sent, not applied locally. */
export interface Online { actions: Action[]; color: Color; result?: Result; send(action: Action, ply: number): void }

export function useChessGame(setup: Setup, online?: Online) {
  const [local, setLocal] = useState<Action[]>([])
  const moves = online?.actions ?? local
  const [inspected, setInspected] = useState<Square>()
  const [picks, setPicks] = useState<Square[]>() // set while aiming an ability
  const [ending, setEnding] = useState<Result>() // resignation, agreement, claimed draw
  const [selected, setSelected] = useState<Square>()
  const [pending, setPending] = useState<Move>() // awaiting promotion choice
  const [ritual, setRitual] = useState(false)
  const [ritualSacrifices, setRitualSacrifices] = useState<Square[]>([])
  const [sacrificePending, setSacrificePending] = useState<SacrificeAction>()

  const state = useMemo(() => snapshot(moves, setup), [moves, setup])
  const result = state.result ?? online?.result ?? ending
  const targets = useMemo(() => (selected && !picks && !ritual ? legalMoves(moves, selected, setup) : []), [moves, selected, setup, picks, ritual])
  const abilities = useMemo(() => (selected ? legalAbilities(moves, selected, setup) : []), [moves, selected, setup])
  const aim = picks ? abilities.filter((a) => picks.every((s, i) => a.picks[i] === s)).map((a) => a.picks[picks.length]) : []
  const ritualChoices = useMemo(() => selected ? legalSacrificePieces(moves, selected, setup) : [], [moves, selected, setup])
  const ritualTargets = useMemo(() => ritual && selected
    ? legalSacrificeTargets(moves, selected, ritualSacrifices, setup) : [], [moves, selected, ritual, ritualSacrifices, setup])
  const ritualValue = ritualSacrifices.reduce((sum, square) => {
    const piece = state.pieces.find((p) => p.square === square)
    return sum + (piece ? pieceValue(piece.type) : 0)
  }, 0)

  const commit = (move: Action) => {
    setPicks(undefined)
    setRitual(false)
    setRitualSacrifices([])
    setSacrificePending(undefined)
    setInspected(undefined)
    if (online) online.send(move, moves.length)
    else setLocal([...moves, move])
    setSelected(undefined)
    setPending(undefined)
  }
  const drop = (from: Square, to: Square) => {
    if (pending || sacrificePending || ritual || result || picks || (online && state.turn !== online.color)) return
    const piece = state.pieces.find((p) => p.square === from && p.color === state.turn)
    if (!piece || piece.color !== state.turn) return
    const target = legalMoves(moves, from, setup).find((move) => move.to === to)
    if (!target) return
    if (target.promotion) {
      if (getSettings().autoQueen) commit({ from, to, promotion: 'q' })
      else setPending({ from, to })
      return
    }
    commit({ from, to })
  }

  return {
    ...state, result, selected, targets, pending, inspected, picks, aim, abilities, drop,
    ritual, ritualChoices, ritualSacrifices, ritualTargets, ritualValue, sacrificePending,
    ritualAvailable: ritualChoices.length > 0,
    activate() {
      if (state.pieces.find((p) => p.square === selected)?.special === 'sacreficer') {
        if (ritual) {
          setRitual(false)
          setRitualSacrifices([])
        } else if (ritualChoices.length) {
          setPicks(undefined)
          setRitual(true)
          setRitualSacrifices([])
        }
      } else setPicks(picks ? undefined : [])
    },
    select(square: Square) {
      if (pending || sacrificePending) return
      if (picks && selected) {
        if (!aim.includes(square)) return setPicks(undefined)
        const next = [...picks, square]
        const done = abilities.find((a) => a.picks.join() === next.join())
        return done ? commit(done) : setPicks(next)
      }
      if (ritual && selected) {
        if (ritualChoices.includes(square)) {
          setRitualSacrifices((current) => current.includes(square)
            ? current.filter((item) => item !== square) : [...current, square])
        } else if (ritualTargets.includes(square)) {
          setSacrificePending({ from: selected, sacrifices: ritualSacrifices, target: square })
        }
        return
      }
      setInspected(square)
      if (result) return
      if (online && state.turn !== online.color) return setSelected(undefined)
      const target = targets.find((t) => t.to === square)
      if (selected && target) {
        if (target.promotion) getSettings().autoQueen ? commit({ from: selected, to: square, promotion: 'q' }) : setPending({ from: selected, to: square })
        else commit({ from: selected, to: square })
        return
      }
      const own = state.pieces.some((p) => p.square === square && p.color === state.turn)
      setSelected(own && square !== selected ? square : undefined)
    },
    promote: (promotion: Promotion) => pending && commit({ ...pending, promotion }),
    cancelPromotion: () => { setPending(undefined); setSelected(undefined) },
    confirmSacrifice() { if (sacrificePending) commit(sacrificePending) },
    cancelSacrifice() { setSacrificePending(undefined) },
    end(next: Result) { setEnding(next); setSelected(undefined); setPicks(undefined); setRitual(false); setRitualSacrifices([]); setSacrificePending(undefined) },
    resign(color: Color) { this.end({ winner: color === 'w' ? 'b' : 'w', reason: 'resignation' }) },
    reset() { setLocal([]); setEnding(undefined); setSelected(undefined); setPending(undefined); setPicks(undefined); setInspected(undefined); setRitual(false); setRitualSacrifices([]); setSacrificePending(undefined) },
  }
}
