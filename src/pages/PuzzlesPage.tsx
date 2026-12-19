import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { CATALOG } from '../data/catalog'
import { useI18n } from '../i18n'
import { PUZZLE_KINDS, puzzlesFor } from '../puzzles/data'
import { resetProgress, useSolved } from '../puzzles/progress'

/** Every special piece with how many of its puzzles are solved. */
export function PuzzlesPage() {
  const { t, tx } = useI18n()
  const solved = useSolved()
  const [asking, setAsking] = useState(false)
  const total = PUZZLE_KINDS.reduce((n, kind) => n + puzzlesFor(kind).length, 0)
  const done = PUZZLE_KINDS.reduce((n, kind) => n + puzzlesFor(kind).filter((p) => solved.has(p.id)).length, 0)

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="space-y-1">
        <h1 className="font-display text-3xl text-gold">{t('puzzles.title')}</h1>
        <p className="max-w-2xl">{t('puzzles.intro')}</p>
        <p role="status" className="font-bold text-gold">{t('puzzles.progress', { solved: done, total })}</p>
      </header>

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PUZZLE_KINDS.map((kind) => {
          const piece = CATALOG.find((p) => p.id === kind)
          const list = puzzlesFor(kind)
          if (!piece || !list.length) return null
          const count = list.filter((p) => solved.has(p.id)).length
          const next = list.findIndex((p) => !solved.has(p.id))
          return (
            <li key={kind}>
              <Link to={`/puzzles/${kind}?n=${(next === -1 ? 0 : next) + 1}`}
                className={`panel flex h-full items-center gap-3 p-3 transition hover:shadow-[0_0_0_2px_#facc15] rarity-${piece.rarity.toLowerCase()}`}>
                <img src={piece.art} alt="" loading="lazy" className="h-24 w-20 shrink-0 rounded object-cover" />
                <span className="min-w-0 flex-1 space-y-1">
                  <strong className="block font-display text-xl text-gold">{tx(piece.name)}</strong>
                  <span className="block text-sm opacity-90">{tx(piece.ability)}</span>
                  <span className="flex gap-1" aria-hidden="true">
                    {list.map((p) => <span key={p.id} className={`size-3 rounded-full border border-gold ${solved.has(p.id) ? 'bg-gold' : ''}`} />)}
                  </span>
                  <span className="block text-xs">{t('puzzles.pieceProgress', { n: count, total: list.length })}</span>
                  <span className="inline-block rounded-md bg-purple px-2 py-0.5 text-sm font-bold">
                    {count === list.length ? t('puzzles.review') : count ? t('puzzles.continue') : t('puzzles.start')}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>

      {done > 0 && <Button onClick={() => setAsking(true)}>{t('puzzles.reset')}</Button>}
      {asking && (
        <Dialog title={t('puzzles.resetTitle')} onCancel={() => setAsking(false)}>
          <p className="w-full">{t('puzzles.resetText')}</p>
          <Button onClick={() => { resetProgress(); setAsking(false) }}>{t('puzzles.reset')}</Button>
        </Dialog>
      )}
    </div>
  )
}
