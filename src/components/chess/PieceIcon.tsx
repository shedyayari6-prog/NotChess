import type { Color, PieceType } from '../../engine/types'
import { pieceShapes } from './pieceShapes'

export const pieceNames = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
export const colorNames = { w: 'White', b: 'Black' }

export function PieceIcon({ type, color }: { type: PieceType; color: Color }) {
  const { d, width } = pieceShapes[type]
  return (
    <svg viewBox={`${width / 2 - 1000} -1650 2000 2000`} className="h-full w-full drop-shadow-[0_2px_1px_rgba(0,0,0,.55)]" aria-hidden>
      <path d={d} transform="scale(1,-1)" fill={color === 'w' ? '#fff7e0' : '#1c1427'}
        stroke={color === 'w' ? '#2a1b3d' : '#f5e9ff'} strokeWidth={color === 'w' ? 70 : 50}
        paintOrder="stroke" />
    </svg>
  )
}
