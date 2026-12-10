import { useState } from 'react'
import { Button } from '../Button'
import { Art } from './PieceArt'
import { CATALOG } from '../../data/catalog'
import type { PackReward } from '../../services/economy'
import { cap, RARITY_COLOR } from '../../utils/economy'

/** Cards start face down; each is flipped by the player or all at once. The rewards are already final (server-side). */
export function PackReveal({ rewards, replayed, onClose }: { rewards: PackReward[]; replayed: boolean; onClose: () => void }) {
  const [shown, setShown] = useState<boolean[]>(() => rewards.map(() => false))
  const flip = (i: number) => setShown((s) => s.map((v, j) => v || j === i))
  const all = shown.every(Boolean)
  return (
    <div role="dialog" aria-modal aria-label="Pack opened" className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/80 p-4" onKeyDown={(e) => e.key === 'Escape' && all && onClose()}>
      <div className="w-full max-w-3xl space-y-4 rounded-xl border border-gold bg-surface p-4 text-center">
        <h2 className="font-display text-3xl text-gold">{all ? 'Your rewards' : 'Tap a card to reveal'}</h2>
        {replayed && <p role="status">This pack was already opened. These are its stored rewards.</p>}
        <ul className="flex flex-wrap justify-center gap-3">
          {rewards.map((r, i) => {
            const p = CATALOG.find((c) => c.id === r.piece)
            return (
              <li key={i} className="w-36">
                {shown[i] && p ? (
                  <div className={`animate-reveal rounded-lg border-2 bg-bg p-2 motion-reduce:animate-none ${RARITY_COLOR[r.rarity] ?? ''}`}>
                    <Art p={p} />
                    <strong className="block">{p.name}</strong>
                    <span className="block text-sm">{cap(r.rarity)}</span>
                    <span className={`block text-sm ${r.duplicate ? 'text-sky-300' : 'text-gold'}`}>{r.duplicate ? `Duplicate → ${r.fragments} fragments` : 'New piece!'}</span>
                  </div>
                ) : (
                  <button type="button" onClick={() => flip(i)} aria-label={`Reveal card ${i + 1}`}
                    className="grid h-52 w-full cursor-pointer place-items-center rounded-lg border-2 border-purple bg-purple-dark text-5xl text-gold hover:border-gold focus-visible:outline-2 focus-visible:outline-gold">?</button>
                )}
              </li>
            )
          })}
        </ul>
        <div className="flex justify-center gap-2">
          {!all && <Button onClick={() => setShown(rewards.map(() => true))}>Reveal all</Button>}
          <Button autoFocus={all} disabled={!all} onClick={onClose}>Done</Button>
        </div>
      </div>
    </div>
  )
}
