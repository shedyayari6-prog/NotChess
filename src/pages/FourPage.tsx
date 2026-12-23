import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apply, botMove, inCheck, legalMoves, N, onBoard, start } from '../bot/four'

const NAMES = ['You (red)', 'Blue bot', 'Yellow bot', 'Green bot']
const COLORS = ['#dc2626', '#2563eb', '#eab308', '#16a34a']
const GLYPH = { p: '♟\uFE0E', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' }

export function FourPage() {
  const [s, setS] = useState(start)
  const [from, setFrom] = useState<number>()
  const over = s.winner !== undefined
  const mine = !over && s.turn === 0
  const moves = mine ? legalMoves(s) : []

  useEffect(() => {
    if (over || s.turn === 0) return
    const timer = window.setTimeout(() => setS(apply(s, botMove(s))), 450)
    return () => window.clearTimeout(timer)
  }, [s, over])

  const click = (i: number) => {
    const move = moves.find((m) => m[0] === from && m[1] === i)
    if (move) setS(apply(s, move))
    setFrom(!move && s.b[i]?.c === 0 ? i : undefined)
  }
  const status = over ? (s.winner === 0 ? 'You win!' : `${NAMES[s.winner!]} wins`)
    : !s.alive[0] ? 'You are out. The bots play on.'
    : mine ? (inCheck(s.b, 0) ? 'Your turn: you are in check' : 'Your turn') : `${NAMES[s.turn]} is thinking…`

  return (
    <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-14rem))] flex-col gap-3">
      <p role="status" className="panel px-3 py-2 text-xl font-bold text-gold">{status}</p>
      <ul className="flex flex-wrap gap-3 text-sm">
        {NAMES.map((name, c) => (
          <li key={name} className={s.alive[c] ? '' : 'line-through opacity-50'}>
            <span style={{ color: COLORS[c] }}>●</span> {name}
          </li>
        ))}
      </ul>
      <div dir="ltr" className="grid aspect-square w-full" style={{ gridTemplate: `repeat(${N}, 1fr) / repeat(${N}, 1fr)`, containerType: 'inline-size' }}>
        {s.b.map((p, i) => {
          const x = i % N, y = Math.floor(i / N)
          if (!onBoard(x, y)) return <span key={i} />
          const target = moves.some((m) => m[0] === from && m[1] === i)
          return (
            <button key={i} type="button" onClick={() => click(i)} aria-label={`${x + 1},${N - y}${p ? ` ${NAMES[p.c]} ${p.t}` : ''}`}
              className="flex items-center justify-center leading-none"
              style={{ background: from === i ? '#f59e0b' : (x + y) % 2 ? '#8b6b4a' : '#e8d8b8', boxShadow: target ? 'inset 0 0 0 3px #111' : undefined,
                color: p ? COLORS[p.c] : undefined, fontSize: '5.5cqw', textShadow: '0 0 2px #000, 0 0 1px #000' }}>
              {p && GLYPH[p.t]}
            </button>
          )
        })}
      </div>
      <div className="flex gap-3">
        <button type="button" className="panel px-3 py-2" onClick={() => { setS(start()); setFrom(undefined) }}>New game</button>
        <Link className="panel px-3 py-2" to="/online">Back</Link>
      </div>
    </div>
  )
}
