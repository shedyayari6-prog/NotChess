import type { Key } from '../../i18n'
import type { Player } from '../../engine3/types'

/** Each army has one colour, used for its pieces, the glow under its special pieces and its player chip. */
export const PLAYER_STYLE: Record<Player, { hex: string; name: Key; text: string }> = {
  r: { hex: '#ef4444', name: 'three.red', text: '#fff' },
  b: { hex: '#3b82f6', name: 'three.blue', text: '#fff' },
  y: { hex: '#facc15', name: 'three.yellow', text: '#1c1427' },
  g: { hex: '#22c55e', name: 'three.green', text: '#052e16' },
}
