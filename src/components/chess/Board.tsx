import { useMemo, useRef, useState } from 'react'
import { useSettings } from '../../hooks/useSettings'
import { PIECES } from '../../engine/pieces'
import type { Color, Snapshot, Square } from '../../engine/types'
import { colorNames, PieceIcon, pieceNames } from './PieceIcon'
import type { EquippedVisuals } from '../../skins/types'
import { visualForPiece } from '../../skins/types'

interface Props {
  game: Snapshot & {
    selected?: Square; targets: { to: Square }[]; aim: Square[]; picks?: Square[]; result?: unknown
    ritual?: boolean; ritualChoices?: Square[]; ritualSacrifices?: Square[]; ritualTargets?: Square[]
  }
  flipped: boolean
  visuals?: Partial<Record<Color, EquippedVisuals>>
  onSelect: (square: Square) => void
  onDrop: (from: Square, to: Square) => void
}
const files = 'abcdefgh'

export function Board({ game, flipped, visuals, onSelect, onDrop }: Props) {
  const settings = useSettings()
  const showLegal = settings.showLegalMoves
  const at = useMemo(() => {
    const pieces = new Map(game.pieces.filter((p) => !p.hidden).map((p) => [p.square, p]))
    for (const p of game.pieces) if (p.hidden && p.color === game.turn) pieces.set(p.square, p)
    return pieces
  }, [game.pieces, game.turn])
  const dragRef = useRef<{ from: Square; pointerId: number; x: number; y: number; active: boolean } | undefined>(undefined)
  const suppressClick = useRef(false)
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number }>()
  const xy = (s: Square) => {
    const x = files.indexOf(s[0]), y = 8 - Number(s[1])
    return flipped ? [7 - x, 7 - y] : [x, y]
  }
  const squares = Array.from({ length: 64 }, (_, i) => {
    const n = flipped ? 63 - i : i
    return files[n % 8] + (8 - Math.floor(n / 8))
  })
  const dragPiece = drag && at.get(drag.from)
  const pointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || game.result || game.picks || game.ritual) return
    if (!(e.target instanceof Element)) return
    const square = e.target.closest<HTMLButtonElement>('[data-square]')?.dataset.square as Square | undefined
    const piece = square && at.get(square)
    if (!square || !piece || piece.color !== game.turn) return
    dragRef.current = { from: square, pointerId: e.pointerId, x: e.clientX, y: e.clientY, active: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const pointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const current = dragRef.current
    if (!current || current.pointerId !== e.pointerId) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (!current.active && Math.hypot(e.clientX - current.x, e.clientY - current.y) < 8) return
    current.active = true
    e.preventDefault()
    setDrag({ from: current.from, x: e.clientX - rect.left, y: e.clientY - rect.top })
  }
  const pointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const current = dragRef.current
    if (!current || current.pointerId !== e.pointerId) return
    dragRef.current = undefined
    setDrag(undefined)
    suppressClick.current = true
    window.setTimeout(() => { suppressClick.current = false }, 0)
    if (current.active) {
      e.preventDefault()
      const target = document.elementFromPoint(e.clientX, e.clientY)
      const square = target instanceof Element ? target.closest<HTMLButtonElement>('[data-square]')?.dataset.square as Square | undefined : undefined
      if (square && target instanceof Element && e.currentTarget.contains(target)) onDrop(current.from, square)
    } else {
      onSelect(current.from)
    }
  }
  const pointerCancel = () => {
    dragRef.current = undefined
    setDrag(undefined)
  }
  return (
    <div className="board-frame" data-theme={settings.boardTheme}><div
      className="board-grid relative grid aspect-square w-full grid-cols-8 grid-rows-8 select-none touch-none"
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerUp}
      onPointerCancel={pointerCancel}
      onClickCapture={(e) => { if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); suppressClick.current = false } }}
    >
      {squares.map((sq, i) => {
        const piece = at.get(sq)
        const dark = (files.indexOf(sq[0]) + Number(sq[1])) % 2 === 1
        const last = game.lastMove?.from === sq || game.lastMove?.to === sq
        const check = game.inCheck && piece?.type === 'k' && piece.color === game.turn
        const target = showLegal && game.targets.some((t) => t.to === sq)
        const aimed = game.aim.includes(sq)
        const sacrificeChoice = game.ritual && game.ritualChoices?.includes(sq)
        const selectedSacrifice = game.ritual && game.ritualSacrifices?.includes(sq)
        const sacrificeTarget = game.ritual && game.ritualTargets?.includes(sq)
        const iceTrail = game.effects.find((e) => e.type === 'iceTrail' && e.squares?.includes(sq))
        const from = game.selected
        const leap = target && from && at.get(from)?.special === 'dragon'
          && Math.abs((sq.charCodeAt(0) - from.charCodeAt(0)) * (Number(sq[1]) - Number(from[1]))) === 2
        const mark = check ? 'sq-check' : game.selected === sq ? 'sq-selected'
          : last ? (dark ? 'sq-last-dark' : 'sq-last-light') : dark ? 'sq-dark' : 'sq-light'
        const took = game.lastMove?.to === sq && game.lastMove.captured
        return (
          <button key={sq} type="button" onClick={() => onSelect(sq)} data-square={sq}
            aria-label={`${sq}${piece ? ` ${colorNames[piece.color]} ${pieceNames[piece.type]}` : ''}${piece?.special ? ` (${PIECES[piece.special].name})` : ''}${target ? ', legal move' : ''}${aimed ? ', ability target' : ''}${sacrificeChoice ? ', eligible sacrifice' : ''}${sacrificeTarget ? ', valid ritual target' : ''}`}
            className={`relative cursor-pointer focus-visible:z-20 focus-visible:outline-3 focus-visible:outline-gold ${mark} ${took ? 'inset-ring-4 inset-ring-red-500' : ''} ${aimed ? 'inset-ring-4 inset-ring-cyan-400' : ''} ${sacrificeChoice ? 'inset-ring-2 inset-ring-purple-400' : ''} ${selectedSacrifice ? 'inset-ring-4 inset-ring-purple-300 shadow-[inset_0_0_18px_#a855f7]' : ''} ${sacrificeTarget ? 'inset-ring-4 inset-ring-fuchsia-300 shadow-[inset_0_0_18px_#c026d3]' : ''} ${game.affected.includes(sq) ? 'animate-[pulse_0.6s_3] motion-reduce:animate-none' : ''}`}>
            {took && <span className="burst" />}
            {game.sacrificeEffect && game.affected.includes(sq) && <span className="sacrifice-burst" />}
            {iceTrail && <span className="pointer-events-none absolute inset-0 grid place-items-center border-2 border-cyan-100/80 bg-cyan-300/25 text-lg text-cyan-50 shadow-[inset_0_0_14px_#67e8f9,0_0_10px_#22d3ee]">
              <span className="animate-pulse">❄</span>
              <i className="absolute top-1 left-1 size-1 rounded-full bg-white shadow-[0_0_5px_#fff] animate-pulse motion-reduce:animate-none" />
              <i className="absolute top-1 right-2 size-1 rounded-full bg-cyan-50 shadow-[0_0_5px_#67e8f9] animate-pulse motion-reduce:animate-none" />
              <i className="absolute bottom-2 left-2 size-1 rounded-full bg-white shadow-[0_0_5px_#fff] animate-pulse motion-reduce:animate-none" />
              <span className="absolute right-0 bottom-0 rounded bg-cyan-950/80 px-1 text-[9px] font-bold">{iceTrail.turns}</span>
            </span>}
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
            <div key={p.id} className={`absolute top-0 left-0 h-1/8 w-1/8 p-[0.5%] transition-transform duration-200 motion-reduce:transition-none ${p.hidden ? 'z-10' : ''} ${game.ritual && p.square === game.selected ? 'sacrifice-aura' : ''} ${drag?.from === p.square ? 'opacity-0' : ''}`}
              style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}>
              <PieceIcon type={p.type} color={p.color} special={p.special} shadowed={p.hidden}
                visual={visualForPiece(visuals?.[p.color], p.type, p.special)} />
              {game.effects.filter((e) => e.pieceId === p.id && e.type !== 'iceTrail').map((e) => e.type === 'frozen'
                ? <span key={e.id} className="absolute inset-0 grid place-items-center bg-cyan-300/50 text-xl text-blue-950">❄{e.turns}</span>
                : e.type === 'shadowEscape'
                  ? <span key={e.id} className="absolute top-0 right-0 rounded-full border border-fuchsia-300 bg-purple-950 px-1 text-[10px] font-bold text-fuchsia-200">{e.turns}</span>
                  : <span key={e.id} className="absolute top-0 right-0 rounded-full border border-gold bg-purple-dark px-1 text-[10px] font-bold text-gold">⏳{e.turns}</span>)}
            </div>
          )
        })}
      </div>
      {drag && dragPiece && <div className="pointer-events-none absolute z-30 h-1/8 w-1/8 -translate-x-1/2 -translate-y-1/2 p-[0.5%]" style={{ left: drag.x, top: drag.y }}>
        <PieceIcon type={dragPiece.type} color={dragPiece.color} special={dragPiece.special}
          shadowed={dragPiece.hidden} visual={visualForPiece(visuals?.[dragPiece.color], dragPiece.type, dragPiece.special)} />
      </div>}
    </div></div>
  )
}
