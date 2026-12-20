import { useMemo, useRef, useState } from 'react'
import { PIECES } from '../../engine/pieces'
import { CLASS_NAMES } from '../../data/catalog'
import { SIZE, onBoard, toSq, fromSq } from '../../engine3/geometry'
import type { Piece, Player, Snapshot, Square } from '../../engine3/types'
import { useSettings } from '../../hooks/useSettings'
import { useI18n } from '../../i18n'
import { PieceIcon3 } from './PieceIcon3'
import { PLAYER_STYLE } from './players'

interface Props {
  game: Snapshot & { selected?: Square; targets: { to: Square }[]; aim: Square[]; picks?: Square[] }
  rotation: number // quarter turns clockwise (0–3)
  onSelect: (square: Square) => void
  onDrop: (from: Square, to: Square) => void
}
const N = SIZE
const files = 'abcdefghijklmn'
// Screen position of a board square after `k` quarter turns, and back.
const toView = (x: number, y: number, k: number): [number, number] => {
  let c = x, r = N - 1 - y
  for (let i = 0; i < k; i++) [c, r] = [N - 1 - r, c]
  return [c, r]
}
const toBoard = (vc: number, vr: number, k: number): [number, number] => {
  let c = vc, r = vr
  for (let i = 0; i < k; i++) [c, r] = [r, N - 1 - c]
  return [c, N - 1 - r]
}
/** Whose side of the board a square is on (the 3×8 block in front of each army); undefined in the middle. */
const zoneOf = (x: number, y: number): Player | undefined =>
  x >= 3 && x <= 10 && y < 3 ? 'r' : x < 3 && y >= 3 && y <= 10 ? 'b' : x >= 3 && x <= 10 && y > 10 ? 'y'
    : x > 10 && y >= 3 && y <= 10 ? 'g' : undefined

export function Board3({ game, rotation, onSelect, onDrop }: Props) {
  const settings = useSettings()
  const { t, tx } = useI18n()
  const showLegal = settings.showLegalMoves
  const at = useMemo(() => {
    const pieces = new Map<Square, Piece>(game.pieces.filter((p) => !p.hidden).map((p) => [p.square, p]))
    for (const p of game.pieces) if (p.hidden && p.color === game.turn) pieces.set(p.square, p)
    return pieces
  }, [game.pieces, game.turn])
  const dragRef = useRef<{ from: Square; pointerId: number; x: number; y: number; active: boolean } | undefined>(undefined)
  const suppressClick = useRef(false)
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number }>()
  const dragPiece = drag && at.get(drag.from)
  const cell = { width: `${100 / N}%`, height: `${100 / N}%` }
  const colorName = (c: Player) => t(PLAYER_STYLE[c].name)

  const squareAt = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLButtonElement>('[data-square]')?.dataset.square as Square | undefined : undefined
  const pointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || game.result || game.picks) return
    const square = squareAt(e.target)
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
      const square = squareAt(target)
      if (square && target && e.currentTarget.contains(target)) onDrop(current.from, square)
    } else onSelect(current.from)
  }
  const pointerCancel = () => { dragRef.current = undefined; setDrag(undefined) }

  const cells = Array.from({ length: N * N }, (_, i) => {
    const [x, y] = toBoard(i % N, Math.floor(i / N), rotation)
    return { i, x, y, valid: onBoard(x, y) }
  })

  return (
    <div className="board-frame" dir="ltr" data-theme={settings.boardTheme} role="group" aria-label={t('three.board')}>
      <div
        className="board-grid relative grid aspect-square w-full select-none touch-none bg-[#0f0a1a]"
        style={{ gridTemplateColumns: `repeat(${N}, 1fr)`, gridTemplateRows: `repeat(${N}, 1fr)` }}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerCancel}
        onClickCapture={(e) => { if (suppressClick.current) { e.preventDefault(); e.stopPropagation(); suppressClick.current = false } }}
      >
        {cells.map(({ i, x, y, valid }) => {
          if (!valid) return <span key={i} aria-hidden />
          const sq = toSq(x, y)
          const piece = at.get(sq)
          const dark = (x + y) % 2 === 1
          const zone = zoneOf(x, y)
          const last = game.lastMove?.from === sq || game.lastMove?.to === sq
          const check = game.checked.includes(piece?.color as Player) && piece?.type === 'k'
          const glow = piece?.special ? piece.color : undefined
          const target = showLegal && game.targets.some((m) => m.to === sq)
          const aimed = game.aim.includes(sq)
          const iceTrail = game.effects.find((e) => e.type === 'iceTrail' && e.squares?.includes(sq))
          const stoneWall = game.effects.find((e) => e.type === 'stoneWall' && e.squares?.includes(sq))
          const from = game.selected
          const leap = target && from && at.get(from)?.special === 'dragon'
            && Math.abs((fromSq0(sq) - fromSq0(from)) * (Number(sq.slice(1)) - Number(from.slice(1)))) === 2
          const mark = check ? 'sq-check' : game.selected === sq ? 'sq-selected'
            : glow ? `sq-glow sq-glow-${glow}` : dark ? 'sq-dark' : 'sq-light'
          const took = game.lastMove?.to === sq && game.lastMove.captured
          const [vc, vr] = toView(x, y, rotation)
          const label = [
            `${sq}${piece ? ` ${colorName(piece.color)} ${tx(CLASS_NAMES[piece.type])}` : ''}${piece?.special ? ` (${tx(PIECES[piece.special].name)})` : ''}`,
            target && t('board.legalMove'), aimed && t('board.abilityTarget'), stoneWall && t('board.protected'),
          ].filter(Boolean).join(t('sep'))
          return (
            <button key={i} type="button" onClick={() => onSelect(sq)} data-square={sq} aria-label={label}
              className={`relative cursor-pointer focus-visible:z-20 focus-visible:outline-3 focus-visible:outline-gold ${mark} ${last ? 'sq-last3' : ''} ${took ? 'inset-ring-4 inset-ring-white' : ''} ${aimed ? 'inset-ring-4 inset-ring-cyan-400' : ''} ${game.affected.includes(sq) ? 'animate-[pulse_0.6s_3] motion-reduce:animate-none' : ''}`}>
              {zone && !glow && <span className="pointer-events-none absolute inset-0" style={{ background: `${PLAYER_STYLE[zone].hex}26` }} />}
              {took && <span className="burst" />}
              {stoneWall && <span className="stone-wall-square pointer-events-none absolute inset-0" />}
              {iceTrail && <span className="pointer-events-none absolute inset-0 grid place-items-center border-2 border-cyan-100/80 bg-cyan-300/25 text-xs text-cyan-50 shadow-[inset_0_0_14px_#67e8f9,0_0_10px_#22d3ee]">
                <span className="animate-pulse">❄</span>
              </span>}
              {target && (
                <span className={`absolute rounded-full ${piece ? 'inset-0.5 border-[3px] border-gold/90 shadow-[0_0_10px_#facc15]' : 'inset-[32%] bg-gold/80 shadow-[0_0_10px_#facc15]'} ${leap ? '!border-gold' : ''}`} />
              )}
              {rotation === 0 && vr === N - 1 && <span className="absolute right-0.5 bottom-0 text-[8px] leading-none font-bold text-black/70">{files[x]}</span>}
              {rotation === 0 && vc === 0 && <span className="absolute top-0 left-0.5 text-[8px] leading-none font-bold text-black/70">{y + 1}</span>}
            </button>
          )
        })}
        <div className="pointer-events-none absolute inset-0">
          {/* Stable DOM order so CSS can animate the transform. */}
          {[...game.pieces].sort((a, b) => a.id.localeCompare(b.id)).map((p) => {
            const [x, y] = fromSq(p.square)
            const [vc, vr] = toView(x, y, rotation)
            return (
              <div key={p.id} className={`absolute top-0 left-0 p-[0.35%] transition-transform duration-200 motion-reduce:transition-none ${p.hidden ? 'z-10' : ''} ${drag?.from === p.square ? 'opacity-0' : ''}`}
                style={{ ...cell, transform: `translate(${vc * 100}%, ${vr * 100}%)` }}>
                <PieceIcon3 type={p.type} color={p.color} special={p.special} shadowed={p.hidden} />
                {game.effects.filter((e) => e.pieceId === p.id && e.type !== 'iceTrail' && e.type !== 'stoneWall').map((e) => e.type === 'frozen'
                  ? <span key={e.id} className="absolute inset-0 grid place-items-center bg-cyan-300/50 text-[10px] text-blue-950">❄{e.turns}</span>
                  : e.type === 'shadowEscape'
                    ? <span key={e.id} className="absolute top-0 right-0 rounded-full border border-fuchsia-300 bg-purple-950 px-0.5 text-[8px] font-bold text-fuchsia-200">{e.turns}</span>
                    : <span key={e.id} className="absolute top-0 right-0 rounded-full border border-gold bg-purple-dark px-0.5 text-[8px] font-bold text-gold">⏳{e.turns}</span>)}
              </div>
            )
          })}
        </div>
        {drag && dragPiece && <div className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 p-[0.35%]" style={{ ...cell, left: drag.x, top: drag.y }}>
          <PieceIcon3 type={dragPiece.type} color={dragPiece.color} special={dragPiece.special} shadowed={dragPiece.hidden} />
        </div>}
      </div>
    </div>
  )
}
const fromSq0 = (s: Square) => files.indexOf(s[0])
