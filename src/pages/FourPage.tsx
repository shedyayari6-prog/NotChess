import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apply, botMove, inCheck, legalMoves, N, onBoard, start, type Move } from '../bot/four'
import { Button } from '../components/Button'
import { PieceIcon } from '../components/chess/PieceIcon'
import { PIECES } from '../engine/pieces'
import { useSettings } from '../hooks/useSettings'
import type { PieceVisual } from '../skins/types'

const NAMES = ['You', 'Blue bot', 'Yellow bot', 'Green bot']
const COLORS = ['#dc2626', '#2563eb', '#eab308', '#16a34a']
const LABEL = { swap: 'King Exchange', tele: 'Telekinesis', freeze: 'Freeze', wall: 'Stone Wall', castle: 'Castle', shadow: 'Shadow Escape' }
const skin = (c: number) => ({ palette: { w: { fill: COLORS[c], stroke: '#fff7e0' }, b: { fill: COLORS[c], stroke: '#fff7e0' } } }) as PieceVisual

export function FourPage({ army, leave }: { army?: string[]; leave?: () => void }) {
  const settings = useSettings()
  const [s, setS] = useState(() => start(army))
  const [started, setStarted] = useState(false)
  const [from, setFrom] = useState<number>()
  const [choices, setChoices] = useState<Move[]>([])
  const over = s.winner !== undefined
  const mine = started && !over && s.turn === 0
  const moves = mine ? legalMoves(s) : []

  useEffect(() => {
    if (!started || over || s.turn === 0) return
    const timer = window.setTimeout(() => setS(apply(s, botMove(s))), 500)
    return () => window.clearTimeout(timer)
  }, [s, over, started])

  const play = (m: Move) => { setS(apply(s, m)); setFrom(undefined); setChoices([]) }
  const click = (i: number) => {
    const found = moves.filter((m) => m.from === from && m.to === i)
    if (found.length === 1 && !found[0].kind) play(found[0])
    else if (found.length) setChoices(found) // abilities are always confirmed by name
    else { setChoices([]); setFrom(moves.some((m) => m.from === i) ? i : undefined) }
  }
  const bar = (c: number) => (
    <div key={c} className={`panel flex items-center gap-2 px-3 py-2 ${started && !over && s.turn === c ? 'shadow-[0_0_0_2px_#facc15,0_0_18px_rgba(250,204,21,.55)]' : ''} ${s.alive[c] ? '' : 'line-through opacity-50'}`}>
      <span className="size-4 rounded-full border border-white" style={{ background: COLORS[c] }} />
      <strong>{NAMES[c]}</strong>
    </div>
  )
  const back = leave ? <Button onClick={leave}>Back to lobby</Button> : <Link className="panel px-3 py-2" to="/online">Back to lobby</Link>

  if (!started) return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3">
      <h2 className="text-xl font-bold text-gold">4-player room</h2>
      {[0, 1, 2, 3].map(bar)}
      <p className="text-sm">Everyone plays with your selected army. Last one standing wins.</p>
      <Button variant="gold" onClick={() => setStarted(true)}>Start game</Button>
      {back}
    </div>
  )
  const status = over ? (s.winner === 0 ? 'You win!' : `${NAMES[s.winner!]} wins`)
    : !s.alive[0] ? 'You are out. The bots play on.'
    : mine ? (inCheck(s, 0) ? 'Your turn: you are in check' : 'Your turn') : `${NAMES[s.turn]} is thinking…`
  const picked = from === undefined ? undefined : s.shadows.find((h) => h.p.c === 0 && h.at === from)?.p ?? s.b[from]

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="board-frame mx-auto w-full max-w-[min(100%,calc(100dvh-8rem))]" dir="ltr" data-theme={settings.boardTheme}>
        <div className="grid aspect-square w-full select-none" style={{ gridTemplate: `repeat(${N}, minmax(0, 1fr)) / repeat(${N}, minmax(0, 1fr))` }}>
          {s.b.map((piece, i) => {
            const x = i % N, y = Math.floor(i / N)
            if (!onBoard(x, y)) return <span key={i} />
            const shadow = s.shadows.find((h) => h.p.c === 0 && h.at === i)?.p
            const p = shadow ?? piece
            const target = settings.showLegalMoves && moves.some((m) => m.from === from && m.to === i)
            const dark = (x + y) % 2 === 1
            const mark = p?.t === 'k' && inCheck(s, p.c) ? 'sq-check' : from === i ? 'sq-selected' : dark ? 'sq-dark' : 'sq-light'
            return (
              <button key={i} type="button" onClick={() => click(i)} className={`relative cursor-pointer ${mark}`}
                aria-label={`${x + 1},${N - y}${p ? ` ${NAMES[p.c]} ${p.s ? PIECES[p.s].name : p.t}` : ''}`}>
                {s.walls.some((w) => w.sq.includes(i)) && <span className="stone-wall-square pointer-events-none absolute inset-0" />}
                {s.trails.some((t) => t.sq.includes(i)) && <span className="absolute inset-0 bg-cyan-300/40">❄</span>}
                {p && <span className="absolute inset-[3%] rounded-full" style={p.s ? { boxShadow: `0 0 0 2px ${COLORS[p.c]}`, background: `${COLORS[p.c]}55` } : undefined}>
                  <PieceIcon type={p.t} color="w" special={p.s} shadowed={!!shadow} visual={p.s ? undefined : skin(p.c)} />
                </span>}
                {!!p?.frozen && <span className="absolute inset-0 grid place-items-center bg-cyan-300/50 text-blue-950">❄{p.frozen}</span>}
                {!!p?.cd && <span className="absolute top-0 right-0 rounded-full bg-purple-dark px-0.5 text-[9px] text-gold">{p.cd}</span>}
                {target && <span className={`absolute rounded-full ${p ? 'inset-0.5 border-2 border-gold' : 'inset-[32%] bg-gold/80'}`} />}
              </button>
            )
          })}
        </div>
      </div>
      <aside className="flex flex-col gap-3">
        <p role="status" className="panel px-3 py-2 text-xl font-bold text-gold">{status}</p>
        {[0, 1, 2, 3].map(bar)}
        {choices.map((m) => <Button key={m.kind ?? 'move'} variant="gold" onClick={() => play(m)}>{m.kind ? LABEL[m.kind] : 'Move'}</Button>)}
        {picked?.s && <p className="panel px-3 py-2 text-sm"><strong>{PIECES[picked.s].name}: {PIECES[picked.s].ability}.</strong> {PIECES[picked.s].abilityText}</p>}
        <Button onClick={() => { setS(start(army)); setStarted(false); setFrom(undefined); setChoices([]) }}>New game</Button>
        {back}
      </aside>
    </div>
  )
}
