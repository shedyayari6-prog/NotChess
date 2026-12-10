import type { Color, Kind, PieceType } from '../../engine/types'
import { pieceShapes } from './pieceShapes'
import { PIECES } from '../../engine/pieces'

export const pieceNames = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
export const colorNames = { w: 'White', b: 'Black' }

export function PieceIcon({ type, color, special }: { type: PieceType; color: Color; special?: Kind }) {
  if (special) {
    const scale = special === 'dragon' ? 2 : special === 'guardian' || special === 'teleporter' ? 1.15 : 1.3
    return (
      <span className={`grid h-full w-full place-items-center overflow-hidden rounded-full ${color === 'w' ? 'bg-[#fff7e0]/10' : 'bg-[#1c1427]/20'}`} aria-hidden="true">
        <img src={PIECES[special].art} alt="" draggable={false} className="h-full w-full object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,.7)]"
          style={{ transform: `scale(${scale})` }} />
      </span>
    )
  }
  const { d, width } = pieceShapes[type]
  return (
    <svg viewBox={`${width / 2 - 1000} -1650 2000 2000`} className="h-full w-full drop-shadow-[0_2px_1px_rgba(0,0,0,.55)]" aria-hidden>
      <path d={d} transform="scale(1,-1)" fill={color === 'w' ? '#fff7e0' : '#1c1427'}
        stroke={color === 'w' ? '#2a1b3d' : '#f5e9ff'} strokeWidth={color === 'w' ? 70 : 50}
        paintOrder="stroke" />
    </svg>
  )
}
