import { useEffect, useMemo, useState } from 'react'
import { classicArmy } from '../army/rules'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { AbilityPanel3 } from '../components/three/AbilityPanel3'
import { Board3 } from '../components/three/Board3'
import { PieceIcon3 } from '../components/three/PieceIcon3'
import { PLAYER_STYLE } from '../components/three/players'
import { CLASS_NAMES } from '../data/catalog'
import { armiesToSetup3 } from '../engine3/armies3'
import { PLAYERS } from '../engine3/geometry'
import type { Player, Promotion } from '../engine3/types'
import { useAuth } from '../hooks/useAuth'
import { useGameSounds } from '../hooks/useGameSounds'
import { useThreePlayerGame } from '../hooks/useThreePlayerGame'
import { useI18n } from '../i18n'
import { listArmies, type Army } from '../services/armies'

const DEMO = classicArmy()
Object.assign(DEMO, { 2: 'iceMage', 3: 'dragon', 5: 'wizard', 11: 'teleporter' })
type Ask = 'new' | 'restart' | 'resign'

export function ThreePlayerPage() {
  const { session } = useAuth()
  const { t, tx, event } = useI18n()
  const colorName = (c: Player) => t(PLAYER_STYLE[c].name)
  const [armies, setArmies] = useState<Army[]>([])
  const [pick, setPick] = useState<Record<Player, string>>({ r: 'demo', b: 'demo', y: 'demo' })
  useEffect(() => {
    if (!session) return
    listArmies().then(setArmies, () => undefined)
  }, [session])
  const slotsOf = (v: string) => v === 'demo' ? DEMO : v === 'classic' ? classicArmy() : armies.find((a) => a.id === v)?.slots ?? classicArmy()
  const setup = useMemo(() => armiesToSetup3({ r: slotsOf(pick.r), b: slotsOf(pick.b), y: slotsOf(pick.y) }), [pick, armies])
  const game = useThreePlayerGame(setup)
  const [rotation, setRotation] = useState(0)
  const [zoom, setZoom] = useState(false)
  const [showHistory, setShowHistory] = useState(true)
  const [ask, setAsk] = useState<Ask>()
  const { result, turn } = game
  const over = Boolean(result)
  const historyText = useMemo(() => game.history.map((h) => h.text), [game.history])
  const soundResult = useMemo(() => result && (result.winner ? { winner: 'w' as const, reason: 'checkmate' as const } : { winner: null, reason: 'agreement' as const }), [result])
  useGameSounds(historyText, soundResult, game.inCheck)

  const status = !result
    ? t(game.inCheck ? 'three.turnCheck' : 'three.turn', { color: colorName(turn) })
    : result.winner
      ? t('three.win', { color: colorName(result.winner) })
      : t('three.draw', { reason: t(result.reason === 'no progress' ? 'three.drawNoProgress' : 'three.drawInsufficient') })

  function run(action: Ask) {
    if (action === 'resign') game.resign()
    else game.reset()
    setAsk(undefined)
  }
  const restart = (a: 'new' | 'restart') => (over || !game.started ? run(a) : setAsk(a))
  const titles = { new: t('three.askNew'), restart: t('three.askRestart'), resign: t('three.askResign', { color: colorName(turn) }) }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-9rem))] min-w-0 flex-col gap-2">
        <ul className="grid grid-cols-3 gap-2">
          {PLAYERS.map((c) => {
            const out = game.out.find((o) => o.color === c)
            const mine = game.pieces.filter((p) => p.color === c)
            const active = !over && turn === c
            const style = PLAYER_STYLE[c]
            return (
              <li key={c} className={`panel flex min-w-0 flex-col gap-0.5 px-2 py-1.5 transition-shadow ${out ? 'opacity-50 grayscale' : ''}`}
                style={{ borderColor: style.hex, boxShadow: active ? `0 0 0 2px ${style.hex}, 0 0 18px ${style.hex}` : undefined }}>
                <span className="flex items-center gap-1.5 font-bold">
                  <span className="size-4 shrink-0 rounded-full border border-white" style={{ background: style.hex }} />
                  <span className={`truncate ${out ? 'line-through' : ''}`}>{colorName(c)}</span>
                  {game.checked.includes(c) && !out && <span aria-hidden>⚠️</span>}
                </span>
                <span className="truncate text-xs opacity-80">{out ? t('three.out') : t('three.pieces', { n: mine.length })}</span>
                {!out && <span className="flex flex-wrap">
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
          style={!over ? { borderColor: PLAYER_STYLE[turn].hex, borderWidth: 2 } : undefined}>{status}</p>
        {game.justOut.map((o) => (
          <p key={o.color} role="alert" className="animate-[pulse_0.6s_3] rounded border border-cyan-400 p-2">{t(`three.out.${o.reason}`, { color: colorName(o.color) })}</p>
        ))}
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => restart('new')}>{t('three.new')}</Button>
          <Button onClick={() => restart('restart')}>{t('three.restart')}</Button>
          <Button onClick={() => setRotation((rotation + 1) % 4)}>{t('three.rotate')}</Button>
          <Button onClick={() => setZoom(!zoom)} aria-pressed={zoom}>{t('three.zoom')}</Button>
          <Button onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>{t('three.history')}</Button>
          <Button disabled={over} onClick={() => setAsk('resign')}>{t('three.resign')}</Button>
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
        <fieldset disabled={game.started} className="text-sm disabled:opacity-50">
          <legend>{t('three.armies')}</legend>
          {PLAYERS.map((c) => (
            <label key={c} className="block">
              <span style={{ color: PLAYER_STYLE[c].hex }} className="font-bold">{colorName(c)}</span>{' '}
              <select value={pick[c]} onChange={(e) => setPick({ ...pick, [c]: e.target.value })} className="bg-surface">
                <option value="classic">{t('three.armyClassic')}</option>
                <option value="demo">{t('three.armyDemo')}</option>
                {armies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          ))}
        </fieldset>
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
    </div>
  )
}
