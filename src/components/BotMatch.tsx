// Practice game against the bot. Runs entirely in the browser: no clock, rating or rewards.
import { useEffect, useMemo, useState } from 'react'
import { armiesToSetup } from '../army/rules'
import { CLASS_NAMES } from '../data/catalog'
import { useChessGame } from '../hooks/useChessGame'
import { useEconomy } from '../hooks/useEconomy'
import { useGameSounds } from '../hooks/useGameSounds'
import { useI18n } from '../i18n'
import type { Action, Color, Result } from '../engine/types'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { AbilityPanel } from './chess/AbilityPanel'
import { Board } from './chess/Board'
import { MoveHistory } from './chess/MoveHistory'
import { PlayerBar } from './ui/PlayerBar'

export function BotMatch({ army, leave }: { army: string[]; leave: () => void }) {
  const { t, tx } = useI18n()
  const { equippedVisuals } = useEconomy()
  const [me] = useState<Color>(() => (Math.random() < 0.5 ? 'w' : 'b'))
  const [setup] = useState(() => armiesToSetup(army, army)) // same army on both sides
  const [actions, setActions] = useState<Action[]>([])
  const [ended, setEnded] = useState<Result>()
  const [confirm, setConfirm] = useState(false)
  const online = useMemo(() => ({ actions, color: me, result: ended, send: (a: Action) => setActions([...actions, a]) }), [actions, me, ended])
  const game = useChessGame(setup, online)
  useGameSounds(game.history, game.result, game.inCheck, me)
  const { result, turn } = game
  const them: Color = me === 'w' ? 'b' : 'w'
  const thinking = !result && turn === them

  useEffect(() => {
    if (!thinking) return
    const worker = new Worker(new URL('../bot/worker.ts', import.meta.url), { type: 'module' })
    const started = Date.now()
    let timer: number | undefined
    worker.onmessage = (e: MessageEvent<Action | undefined>) => {
      const action = e.data
      // A short pause so instant replies can still be followed.
      if (action) timer = window.setTimeout(() => setActions([...actions, action]), Math.max(0, 600 - (Date.now() - started)))
    }
    worker.postMessage({ actions, setup })
    return () => { worker.terminate(); window.clearTimeout(timer) }
  }, [thinking, actions, setup])

  const row = (c: Color) => (
    <PlayerBar name={c === me ? t('online.you') : t('bot.name')} label={t(`color.${c}`)} color={c} active={!result && turn === c} />
  )
  const status = result ? t('online.gameOver') : thinking ? t('bot.thinking') : t(game.inCheck ? 'online.yourTurnCheck' : 'online.yourTurn')

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-14rem))] min-w-0 flex-col gap-2">
        {row(them)}
        <Board game={game} flipped={me === 'b'} visuals={{ [me]: equippedVisuals }} onSelect={game.select} onDrop={game.drop} />
        {row(me)}
      </div>
      <aside className="flex flex-col gap-3">
        <p role="status" className="panel px-3 py-2 text-xl font-bold text-gold">{status}</p>
        <p className="text-sm">{t('bot.unrated')}</p>
        {game.effects.filter((e) => e.type === 'stoneWall').map((e) => (
          <p key={e.id} role="status" className="rounded border border-stone-300 bg-stone-900/70 p-2 text-stone-100">
            {t('game.stoneWall', { count: e.turns })}
          </p>
        ))}
        <div className="grid grid-cols-2 gap-2">
          {!result && <Button onClick={() => setConfirm(true)}>{t('game.resign')}</Button>}
          {!result && game.claim && <Button onClick={() => setEnded({ winner: null, reason: game.claim! })}>{t('online.claimDraw')}</Button>}
          <Button onClick={leave}>{t('online.backToLobby')}</Button>
        </div>
        <AbilityPanel game={game} />
        <MoveHistory history={game.history} />
      </aside>
      {game.pending && (
        <Dialog title={t('game.promote')} onCancel={game.cancelPromotion}>
          {(['q', 'r', 'b', 'n'] as const).map((p) => <Button key={p} aria-label={tx(CLASS_NAMES[p])} onClick={() => game.promote(p)}>{p.toUpperCase()}</Button>)}
        </Dialog>
      )}
      {confirm && (
        <Dialog title={t('online.resignTitle')} onCancel={() => setConfirm(false)}>
          <Button onClick={() => { setEnded({ winner: them, reason: 'resignation' }); setConfirm(false) }}>{t('game.resign')}</Button>
        </Dialog>
      )}
      {result && (
        <Dialog verdict title={result.winner ? (result.winner === me ? t('online.victory') : t('online.defeat')) : t('online.draw')} onCancel={leave} cancelLabel={t('online.backToLobby')}>
          <p className="w-full text-sm opacity-80">{t('online.by', { reason: tx(result.reason) })}</p>
        </Dialog>
      )}
    </div>
  )
}
