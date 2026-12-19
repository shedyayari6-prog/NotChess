import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { AbilityPanel } from '../components/chess/AbilityPanel'
import { Board } from '../components/chess/Board'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { PlayerBar } from '../components/ui/PlayerBar'
import { CATALOG } from '../data/catalog'
import type { Action } from '../engine/types'
import { useChessGame } from '../hooks/useChessGame'
import { useGameSounds } from '../hooks/useGameSounds'
import { useI18n } from '../i18n'
import { attempt } from '../puzzles/attempt'
import { isPuzzleKind, PUZZLE_KINDS, puzzlesFor } from '../puzzles/data'
import { markSolved, useSolved } from '../puzzles/progress'
import { puzzleText } from '../puzzles/texts'
import type { Puzzle } from '../puzzles/types'

type Phase = 'play' | 'replying' | 'wrong' | 'solved'
const REPLY_DELAY = 700

/** One puzzle: the board, the goal and the feedback. The engine judges every move. */
function PuzzleBoard({ puzzle, index, total, onNext, onBack }: { puzzle: Puzzle; index: number; total: number; onNext: () => void; onBack: () => void }) {
  const { t, tx, event, lang } = useI18n()
  const setup = useMemo(() => ({ fen: puzzle.fen, specials: puzzle.specials }), [puzzle])
  const [actions, setActions] = useState<Action[]>([])
  const [step, setStep] = useState(0)
  const [phase, setPhase] = useState<Phase>('play')
  const [hint, setHint] = useState(false)
  const stepStart = useRef<Action[]>([])
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const piece = CATALOG.find((p) => p.id === puzzle.piece)!
  const text = puzzleText(puzzle.id, lang) ?? puzzleText(puzzle.id, 'en')

  function play(action: Action) {
    if (phase !== 'play') return
    const result = attempt(puzzle, step, actions, action)
    if (!result.ok) { setActions(result.actions); setPhase('wrong'); return }
    const advance = () => {
      setActions(result.actions)
      if (result.done) { setPhase('solved'); markSolved(puzzle.id) }
      else { stepStart.current = result.actions; setStep(step + 1); setPhase('play') }
    }
    if (result.actions.length === actions.length + 1) return advance()
    // Show the player's move first, then the scripted reply.
    setActions([...actions, action])
    setPhase('replying')
    timer.current = setTimeout(advance, REPLY_DELAY)
  }

  // The hook treats the puzzle like an online game: we own the moves, it only draws and validates input.
  const game = useChessGame(setup, { actions, color: 'w', send: play })
  useGameSounds(game.history, game.result, game.inCheck, 'w')

  const retry = () => { setActions(stepStart.current); setPhase('play') }
  const restart = () => { stepStart.current = []; setActions([]); setStep(0); setPhase('play'); setHint(false) }

  const status = phase === 'wrong' ? t('puzzle.wrong') : phase === 'replying' ? t('puzzle.replying') : phase === 'solved' ? t('puzzle.solved')
    : step > 0 ? t('puzzle.goodStep') : t('puzzle.yourMove')

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-14rem))] min-w-0 flex-col gap-2">
        <PlayerBar name={t('color.b')} color="b" active={game.turn === 'b' && phase !== 'wrong'} />
        <Board game={game} flipped={false} onSelect={game.select} onDrop={game.drop} />
        <PlayerBar name={t('color.w')} color="w" active={game.turn === 'w' && phase === 'play'} />
      </div>

      <aside className="flex flex-col gap-3">
        <div className="panel space-y-1 p-3">
          <p className="text-sm opacity-80">{t('puzzle.number', { n: index + 1, total })}</p>
          <h1 className="font-display text-2xl text-gold">{tx(piece.name)}</h1>
          <p className="text-sm"><b>{t('puzzle.ability', { name: tx(piece.ability) })}</b></p>
          <p className="text-sm opacity-90">{tx(piece.abilityText)}</p>
        </div>

        <section aria-label={t('puzzle.goal')} className="panel space-y-2 border-2 border-gold p-3">
          <h2 className="font-display text-lg text-gold">{t('puzzle.goal')}{puzzle.steps.length > 1 && <span className="ms-2 text-sm text-slate-300">{t('puzzle.step', { n: Math.min(step + 1, puzzle.steps.length), total: puzzle.steps.length })}</span>}</h2>
          <p className="text-lg">{text?.goal}</p>
          {hint && <p role="note" className="rounded border border-cyan-400 bg-cyan-950/50 p-2 text-cyan-100">{text?.hint}</p>}
          <Button onClick={() => setHint(!hint)} aria-expanded={hint}>{hint ? t('puzzle.hideHint') : t('puzzle.showHint')}</Button>
        </section>

        <p role="status" className={`panel px-3 py-2 text-lg font-bold ${phase === 'wrong' ? 'text-red-300' : phase === 'solved' ? 'text-green-300' : ''}`}>{status}</p>
        {game.events.map((e) => <p key={e} role="alert" className="rounded border border-cyan-400 p-2">{event(e)}</p>)}
        {phase === 'wrong' && <Button variant="gold" onClick={retry}>{t('puzzle.tryAgain')}</Button>}
        {phase !== 'solved' && <Button onClick={restart}>{t('puzzle.restart')}</Button>}
        <AbilityPanel game={game} />
      </aside>

      {phase === 'solved' && (
        <Dialog verdict title={t('puzzle.solved')} onCancel={onBack} cancelLabel={t('puzzle.back')}>
          <p className="w-full text-sm">{t('puzzle.solvedText', { ability: tx(piece.ability) })}</p>
          <Button variant="gold" autoFocus onClick={onNext}>{index + 1 < total ? t('puzzle.next') : t('puzzle.nextPiece')}</Button>
        </Dialog>
      )}
    </div>
  )
}

export function PuzzlePage() {
  const { piece = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { t, tx } = useI18n()
  const solved = useSolved()
  const list = puzzlesFor(piece)
  if (!isPuzzleKind(piece) || !list.length) return <Navigate to="/puzzles" replace />

  const index = Math.min(Math.max((Number(params.get('n')) || 1) - 1, 0), list.length - 1)
  const go = (n: number) => setParams({ n: String(n + 1) }, { replace: true })
  const kindAt = PUZZLE_KINDS.indexOf(piece)
  const nextKind = PUZZLE_KINDS.slice(kindAt + 1).find((k) => puzzlesFor(k).length)
  const meta = CATALOG.find((p) => p.id === piece)!
  const allDone = list.every((p) => solved.has(p.id))

  const onNext = () => {
    if (index + 1 < list.length) go(index + 1)
    else if (nextKind) navigate(`/puzzles/${nextKind}?n=1`)
    else navigate('/puzzles')
  }

  return (
    <div className="mx-auto max-w-6xl space-y-3">
      <nav className="flex flex-wrap items-center gap-2" aria-label={t('puzzles.title')}>
        <Link to="/puzzles" className="btn-game">{t('puzzle.back')}</Link>
        <ol className="flex gap-1">
          {list.map((p, i) => (
            <li key={p.id}>
              <button type="button" onClick={() => go(i)} aria-current={i === index ? 'step' : undefined}
                aria-label={solved.has(p.id) ? t('puzzle.tabSolved', { n: i + 1 }) : t('puzzle.tab', { n: i + 1 })}
                className={`size-10 rounded-lg border-2 font-bold ${i === index ? 'border-gold bg-purple' : 'border-purple-dark'} ${solved.has(p.id) ? 'text-gold' : ''}`}>
                {solved.has(p.id) ? '✓' : i + 1}
              </button>
            </li>
          ))}
        </ol>
        {allDone && <p role="status" className="font-bold text-gold">{t('puzzle.allDone', { total: list.length, piece: tx(meta.name) })}</p>}
      </nav>
      <PuzzleBoard key={list[index].id} puzzle={list[index]} index={index} total={list.length} onNext={onNext} onBack={() => navigate('/puzzles')} />
    </div>
  )
}
