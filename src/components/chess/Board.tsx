import { useMemo } from 'react'
import { useSettings } from '../../hooks/useSettings'
import { PIECES } from '../../engine/pieces'
import type { Snapshot, Square } from '../../engine/types'
import { colorNames, PieceIcon, pieceNames } from './PieceIcon'

interface Props {
  game: Snapshot & { selected?: Square; targets: { to: Square }[]; aim: Square[] }
  flipped: boolean
  onSelect: (square: Square) => void
}
const files = 'abcdefgh'

export function Board({ game, flipped, onSelect }: Props) {
  const showLegal = useSettings().showLegalMoves
  const at = useMemo(() => new Map(game.pieces.map((p) => [p.square, p])), [game.pieces])
  const xy = (s: Square) => {
    const x = files.indexOf(s[0]), y = 8 - Number(s[1])
    return flipped ? [7 - x, 7 - y] : [x, y]
  }
  const squares = Array.from({ length: 64 }, (_, i) => {
    const n = flipped ? 63 - i : i
    return files[n % 8] + (8 - Math.floor(n / 8))
  })
  return (
    <div className="board-frame"><div className="board-grid relative grid aspect-square w-full grid-cols-8 grid-rows-8 select-none">
      {squares.map((sq, i) => {
        const piece = at.get(sq)
        const dark = (files.indexOf(sq[0]) + Number(sq[1])) % 2 === 1
        const last = game.lastMove?.from === sq || game.lastMove?.to === sq
        const check = game.inCheck && piece?.type === 'k' && piece.color === game.turn
        const target = showLegal && game.targets.some((t) => t.to === sq)
        const aimed = game.aim.includes(sq)
        const from = game.selected
        const leap = target && from && at.get(from)?.special === 'dragon'
          && Math.abs((sq.charCodeAt(0) - from.charCodeAt(0)) * (Number(sq[1]) - Number(from[1]))) === 2
        const mark = check ? 'sq-check' : game.selected === sq ? 'sq-selected'
          : last ? (dark ? 'sq-last-dark' : 'sq-last-light') : dark ? 'sq-dark' : 'sq-light'
        const took = game.lastMove?.to === sq && game.lastMove.captured
        return (
          <button key={sq} type="button" onClick={() => onSelect(sq)} data-square={sq}
            aria-label={`${sq}${piece ? ` ${colorNames[piece.color]} ${pieceNames[piece.type]}` : ''}${piece?.special ? ` (${PIECES[piece.special].name})` : ''}${target ? ', legal move' : ''}${aimed ? ', ability target' : ''}`}
            className={`relative cursor-pointer focus-visible:z-20 focus-visible:outline-3 focus-visible:outline-gold ${mark} ${took ? 'inset-ring-4 inset-ring-red-500' : ''} ${aimed ? 'inset-ring-4 inset-ring-cyan-400' : ''} ${game.affected.includes(sq) ? 'animate-[pulse_0.6s_3] motion-reduce:animate-none' : ''}`}>
            {took && <span className="burst" />}
            {target && (
              <span className={`absolute rounded-full ${piece ? 'inset-0.5 border-4 border-gold/90 shadow-[0_0_10px_#facc15]' : 'inset-[32%] bg-gold/80 shadow-[0_0_10px_#facc15]'} ${leap ? '!border-gold' : ''} ${leap && !piece ? '!bg-gold' : ''}`} />
            )}
            {i % 8 === 0 && <span className="absolute top-0 left-0.5 text-[10px] font-bold text-black">{sq[1]}</span>}
            {i >= 56 && <span className="absolute right-0.5 bottom-0 text-[10px] font-bold text-black">{sq[0]}</span>}
          </button>
        )
      })}
      <div className="pointer-events-none absolute inset-0">
        {/* Stable DOM order so CSS can animate the transform. */}
        {[...game.pieces].sort((a, b) => a.id.localeCompare(b.id)).map((p) => {
          const [x, y] = xy(p.square)
          return (
            <div key={p.id} className="absolute top-0 left-0 h-1/8 w-1/8 p-[0.5%] transition-transform duration-200 motion-reduce:transition-none"
              style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}>
              <PieceIcon type={p.type} color={p.color} />
              {p.special && <img src={PIECES[p.special].art} alt="" className="absolute right-0 bottom-0 size-1/2 rounded-full border border-gold object-cover" />}
              {game.effects.filter((e) => e.pieceId === p.id).map((e) => e.type === 'frozen'
                ? <span key={e.id} className="absolute inset-0 grid place-items-center bg-cyan-300/50 text-xl text-blue-950">❄{e.turns}</span>
                : <span key={e.id} className="absolute top-0 right-0 rounded-full border border-gold bg-purple-dark px-1 text-[10px] font-bold text-gold">⏳{e.turns}</span>)}
            </div>
          )
        })}
      </div>
    </div></div>
  )
}
