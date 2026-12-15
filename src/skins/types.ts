import type { Kind, PieceType } from '../engine/types'

export type SkinTarget = '*' | PieceType | Kind

export interface Palette {
  w: { fill: string; stroke: string }
  b: { fill: string; stroke: string }
}

export interface PieceVisual {
  id: string
  name: string
  imageUrl: string | null
  palette: Palette | null
}

export type EquippedVisuals = Partial<Record<SkinTarget, PieceVisual>>

export const skinTargetFor = (type: PieceType, special?: Kind): SkinTarget => special ?? type

export function visualForPiece(visuals: EquippedVisuals | undefined, type: PieceType, special?: Kind) {
  if (!visuals) return undefined
  const targeted = visuals[skinTargetFor(type, special)]
  if (targeted) return targeted
  const universal = visuals['*']
  return special ? (universal?.imageUrl ? universal : undefined) : universal
}
