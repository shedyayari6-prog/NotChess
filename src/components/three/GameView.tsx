import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '../Button'
import { Dialog } from '../Dialog'
import { CLASS_NAMES } from '../../data/catalog'
import type { Player, Promotion } from '../../engine3/types'
import { useGameSounds } from '../../hooks/useGameSounds'
import type { useThreePlayerGame } from '../../hooks/useThreePlayerGame'
import { useI18n } from '../../i18n'
import { AbilityPanel3 } from './AbilityPanel3'
import { Board3 } from './Board3'
import { PieceIcon3 } from './PieceIcon3'
import { PLAYER_STYLE } from './players'

export interface GameViewProps {
  game: ReturnType<typeof useThreePlayerGame>
  names?: Partial<Record<Player, string>> // shown next to the colour (online rooms)
  presence?: Partial<Record<Player, boolean>> // false = disconnected
  turnSecondsLeft?: number
  error?: string
  /** Local pass-and-play extras: new game, restart, army pickers. */
  local?: { started: boolean; onNew(): void; onRestart(): void; armies: ReactNode }
  /** Online: leave the finished game. */
  onLeave?: () => void
}
type Ask = 'new' | 'restart' | 'resign'

/** Board, player cards, status and side panel for a 3- or 4-player game, local or online. */
export function GameView({ game, names, presence, turnSecondsLeft, error, local, onLeave }: GameViewProps) {
  const { t, tx, event } = useI18n()
  const colorName = (c: Player) => t(PLAYER_STYLE[c].name)
  const label = (c: Player) => names?.[c] ? `${names[c]} (${colorName(c)})` : colorName(c)
  const [rotation, setRotation] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [showHistory, setShowHistory] = useState(true)
  const [ask, setAsk] = useState<Ask>()
  const { result, turn, you } = game
  const over = Boolean(result)
  const historyText = useMemo(() => game.history.map((h) => h.text), [game.history])
  const soundResult = useMemo(() => result && (result.winner ? { winner: 'w' as const, reason: 'checkmate' as const } : { winner: null, reason: 'agreement' as const }), [result])
  useGameSounds(historyText, soundResult, game.inCheck)
  const out = game.out.some((o) => o.color === you)
  const seconds = turnSecondsLeft === undefined ? '' : ` · ${Math.max(0, Math.ceil(turnSecondsLeft))}s`

  const status = !result
    ? you && you === turn
      ? t(game.inCheck ? 'three.yourTurnCheck' : 'three.yourTurn')
      : t(game.inCheck ? 'three.turnCheck' : 'three.turn', { color: label(turn) })
    : result.winner
      ? t('three.win', { color: label(result.winner) })
      : t('three.draw', { reason: t(result.reason === 'no progress' ? 'three.drawNoProgress' : 'three.drawInsufficient') })

  function run(action: Ask) {
    if (action === 'resign') game.resign()
    else if (action === 'new') local?.onNew()
    else local?.onRestart()
    setAsk(undefined)
  }
  const restart = (a: 'new' | 'restart') => (over || !local?.started ? run(a) : setAsk(a))
  const resigner = you ?? turn
  const titles = { new: t('three.askNew'), restart: t('three.askRestart'), resign: t('three.askResign', { color: colorName(resigner) }) }
  const canResign = !over && !out && (!game.you && !names ? true : Boolean(you))

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-9rem))] min-w-0 flex-col gap-2">
        <ul className={`grid gap-2 ${game.seats.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
          {game.seats.map((c) => {
            const gone = game.out.find((o) => o.color === c)
            const mine = game.pieces.filter((p) => p.color === c)
            const active = !over && turn === c
            const style = PLAYER_STYLE[c]
            return (
              <li key={c} className={`panel flex min-w-0 flex-col gap-0.5 px-2 py-1.5 transition-shadow ${gone ? 'opacity-50 grayscale' : ''}`}
                style={{ borderColor: style.hex, boxShadow: active ? `0 0 0 2px ${style.hex}, 0 0 18px ${style.hex}` : undefined }}>
                <span className="flex items-center gap-1.5 font-bold">
                  <span className="size-4 shrink-0 rounded-full border border-white" style={{ background: style.hex }} />
                  <span className={`truncate ${gone ? 'line-through' : ''}`}>{names?.[c] ?? colorName(c)}</span>
                  {game.checked.includes(c) && !gone && <span aria-hidden>⚠️</span>}
                  {presence?.[c] === false && !gone && <span title={t('online.opponentGone')} aria-label={t('online.opponentGone')}>📴</span>}
                </span>
                <span className="truncate text-xs opacity-80">
                  {names?.[c] && `${colorName(c)} · `}{c === you && `${t('online.you')} · `}{gone ? t('three.out') : t('three.pieces', { n: mine.length })}
                </span>
                {!gone && <span className="flex flex-wrap">
                  {game.captured[c].map((type, i) => (
                    <span key={i} className="size-4" title={tx(CLASS_NAMES[type])}><PieceIcon3 type={type} color={c} /></span>
                  ))}
                </span>}
              </li>
            )
          })}
        </ul>
        <div className={zoom ? 'overflow-auto rounded-xl' : ''}>
          <div style={{ width: zoom ? '180%' : '100%' }}>
            <Board3 game={game} rotation={rotation} onSelect={game.select} onDrop={game.drop} />
          </div>
        </div>
      </div>
      <aside className="flex flex-col gap-3">
        <h1 className="font-display text-3xl text-gold">{t('three.title')}</h1>
        <p role="status" className={`panel px-3 py-2 text-xl font-bold ${game.inCheck || over ? 'text-gold' : ''}`}
          style={!over ? { borderColor: PLAYER_STYLE[turn].hex, borderWidth: 2 } : undefined}>{status}{!over && seconds}</p>
        {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
        {out && !over && <p role="status" className="rounded border border-cyan-400 p-2">{t('three.youAreOut')}</p>}
        {game.justOut.map((o) => (
          <p key={o.color} role="alert" className="animate-[pulse_0.6s_3] rounded border border-cyan-400 p-2">{t(`three.out.${o.reason}`, { color: label(o.color) })}</p>
        ))}
        <div className="grid grid-cols-2 gap-2">
          {local && <>
            <Button onClick={() => restart('new')}>{t('three.new')}</Button>
            <Button onClick={() => restart('restart')}>{t('three.restart')}</Button>
          </>}
          <Button onClick={() => setRotation((rotation + 1) % 4)}>{t('three.rotate')}</Button>
          <Button onClick={() => setZoom(!zoom)} aria-pressed={zoom}>{t('three.zoom')}</Button>
          <Button onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>{t('three.history')}</Button>
          <Button disabled={!canResign} onClick={() => setAsk('resign')}>{t('three.resign')}</Button>
        </div>
        {game.events.map((e) => <p key={e} role="alert" className="animate-[pulse_0.6s_3] rounded border border-cyan-400 p-2">{event(e)}</p>)}
        {game.effects.filter((e) => e.type === 'resurrect').map((e) => (
          <p key={e.id}>{t('game.phoenixReturns', { color: colorName(e.owner), square: e.piece!.home ?? '', turns: e.turns })}</p>
        ))}
        {game.effects.filter((e) => e.type === 'shadowEscape').map((e) => (
          <p key={e.id} role="status" className="rounded border border-fuchsia-400 bg-purple-950/60 p-2 text-fuchsia-200">{t('game.shadowMust')} {e.turns}</p>
        ))}
        <AbilityPanel3 game={game} />
        <details className="panel p-3 text-sm">
          <summary className="cursor-pointer font-bold text-gold">{t('three.rulesTitle')}</summary>
          <ul className="mt-2 list-disc space-y-1 ps-5">
            {(['three.rule1', 'three.rule2', 'three.rule3', 'three.rule4', 'three.rule5'] as const).map((k) => <li key={k}>{t(k)}</li>)}
          </ul>
        </details>
        {local?.armies}
        {showHistory && (game.history.length ? (
          <ol dir="ltr" className="max-h-56 space-y-0.5 overflow-y-auto text-sm">
            {game.history.map((h, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="size-3 shrink-0 rounded-full" style={{ background: PLAYER_STYLE[h.color].hex }} />
                <span className="opacity-60">{i + 1}.</span>
                <span>{h.text === 'resigns' ? t('three.resigns') : h.text}</span>
              </li>
            ))}
          </ol>
        ) : <p className="opacity-70">{t('three.historyEmpty')}</p>)}
      </aside>

      {game.pending && (
        <Dialog title={t('game.promote')} onCancel={game.cancelPromotion}>
          {(['q', 'r', 'b', 'n'] as Promotion[]).map((p) => (
            <button key={p} type="button" aria-label={tx(CLASS_NAMES[p])} onClick={() => game.promote(p)}
              className="size-14 cursor-pointer rounded-md bg-[#76589a] hover:bg-purple"><PieceIcon3 type={p} color={turn} /></button>
          ))}
        </Dialog>
      )}
      {ask && (
        <Dialog title={titles[ask]} onCancel={() => setAsk(undefined)}>
          <Button onClick={() => run(ask)}>{t('common.confirm')}</Button>
        </Dialog>
      )}
      {over && onLeave && (
        <Dialog verdict title={result?.winner ? (result.winner === you ? t('online.victory') : t('three.gameOver')) : t('online.draw')}
          onCancel={onLeave} cancelLabel={t('online.backToLobby')}>
          <p className="w-full text-sm opacity-80">{status}</p>
        </Dialog>
      )}
    </div>
  )
}
