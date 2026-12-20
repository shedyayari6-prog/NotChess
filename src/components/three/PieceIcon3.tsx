import { PIECES } from '../../engine/pieces'
import type { Kind, PieceType, Player } from '../../engine3/types'
import { pieceShapes } from '../chess/pieceShapes'
import { PLAYER_STYLE } from './players'

/** Standard pieces are filled with their owner's colour; special pieces keep their artwork inside a ring of that colour. */
export function PieceIcon3({ type, color, special, shadowed = false }: { type: PieceType; color: Player; special?: Kind; shadowed?: boolean }) {
  const { hex } = PLAYER_STYLE[color]
  if (special) {
    return (
      <span className="relative grid h-full w-full place-items-center rounded-full" aria-hidden="true"
        style={{ background: `${hex}59`, boxShadow: `0 0 0 2px ${hex}, 0 0 9px 1px ${hex}` }}>
        <img src={PIECES[special].art} alt="" draggable={false}
          className={`h-full w-full object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,.7)] ${shadowed ? 'opacity-50' : ''}`} />
      </span>
    )
  }
  const { d, width } = pieceShapes[type]
  return (
    <svg viewBox={`${width / 2 - 1000} -1650 2000 2000`} className={`h-full w-full drop-shadow-[0_2px_1px_rgba(0,0,0,.6)] ${shadowed ? 'opacity-50' : ''}`} aria-hidden>
      <path d={d} transform="scale(1,-1)" fill={hex} stroke="#1c1427" strokeWidth={70} paintOrder="stroke" />
    </svg>
  )
}
