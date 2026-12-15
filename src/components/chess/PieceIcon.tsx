import type { Color, Kind, PieceType } from '../../engine/types'
import { pieceShapes } from './pieceShapes'
import { PIECES } from '../../engine/pieces'
import type { PieceVisual } from '../../skins/types'
import { safeImageUrl, safePalette } from '../../utils/economy'

export const pieceNames = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
export const colorNames = { w: 'White', b: 'Black' }

export function PieceIcon({ type, color, special, shadowed = false, visual }: {
  type: PieceType; color: Color; special?: Kind; shadowed?: boolean; visual?: PieceVisual
}) {
  const image = safeImageUrl(visual?.imageUrl)
  if (special) {
    return (
      <span className={`relative grid h-full w-full place-items-center rounded-full ${color === 'w' ? 'bg-[#fff7e0]/10' : 'bg-[#1c1427]/20'}`} aria-hidden="true">
        <img src={image ?? PIECES[special].art} alt="" draggable={false}
          className={`h-full w-full object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,.7)] ${shadowed ? 'opacity-50' : ''}`} />
        {shadowed && <>
          <span className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(ellipse_at_50%_55%,rgba(88,28,135,.45),rgba(30,10,50,.12)_68%,transparent)] animate-pulse" />
          <span className="pointer-events-none absolute top-[46%] left-[68%] flex gap-1">
            <i className="size-1 rounded-full bg-fuchsia-300 shadow-[0_0_6px_3px_#c026d3]" />
            <i className="size-1 rounded-full bg-fuchsia-300 shadow-[0_0_6px_3px_#c026d3]" />
          </span>
        </>}
      </span>
    )
  }
  if (image) return <img src={image} alt="" draggable={false}
    className={`h-full w-full object-contain drop-shadow-[0_2px_1px_rgba(0,0,0,.55)] ${shadowed ? 'opacity-50' : ''}`} />
  const { d, width } = pieceShapes[type]
  const palette = safePalette(visual?.palette)?.[color]
  return (
    <svg viewBox={`${width / 2 - 1000} -1650 2000 2000`} className="h-full w-full drop-shadow-[0_2px_1px_rgba(0,0,0,.55)]" aria-hidden>
      <path d={d} transform="scale(1,-1)" fill={palette?.fill ?? (color === 'w' ? '#fff7e0' : '#1c1427')}
        stroke={palette?.stroke ?? (color === 'w' ? '#2a1b3d' : '#f5e9ff')} strokeWidth={color === 'w' ? 70 : 50}
        paintOrder="stroke" />
    </svg>
  )
}
