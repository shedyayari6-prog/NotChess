import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FourPage } from './FourPage'
import { BotMatch } from '../components/BotMatch'
import { classicArmy } from '../army/rules'
import { PlayerBar } from '../components/ui/PlayerBar'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { Board } from '../components/chess/Board'
import { AbilityPanel } from '../components/chess/AbilityPanel'
import { MoveHistory } from '../components/chess/MoveHistory'
import { CATALOG, CLASS_NAMES } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { useGameSounds } from '../hooks/useGameSounds'
import { useI18n } from '../i18n'
import { useChessGame } from '../hooks/useChessGame'
import { MULTIPLAYER_URL, useOnline } from '../hooks/useOnline'
import { TIME_CONTROLS, type ClientMessage, type MatchView, type TimeControl } from '../online/protocol'
import { listArmies, type Army } from '../services/armies'

const BOT_AFTER_MS = 10_000 // casual queue wait before the bot steps in

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

export function OnlinePage() {
  const { session } = useAuth()
  const token = useRef(session?.access_token)
  token.current = session?.access_token
  const online = useOnline(useCallback(() => token.current, []))
  const [botArmy, setBotArmy] = useState<string[]>()
  const [fourArmy, setFourArmy] = useState<string[]>()
  // A real match always wins, e.g. an opponent who arrived just as the queue was cancelled.
  useEffect(() => { if (online.match) setBotArmy(undefined) }, [online.match])
  if (online.match) return <Match match={online.match} send={online.send} leave={online.leave} status={online.status} error={online.error} />
  if (fourArmy) return <FourPage army={fourArmy} leave={() => setFourArmy(undefined)} />
  if (botArmy) return <BotMatch army={botArmy} leave={() => setBotArmy(undefined)} />
  return <Lobby {...online} playBot={setBotArmy} playFour={setFourArmy} />
}

const MODES = ['ranked', 'casual', 'bot', 'four'] as const
type Mode = typeof MODES[number]

function Lobby({ status, queued, room, error, send, playBot, playFour }: ReturnType<typeof useOnline> & { playBot: (army: string[]) => void; playFour: (army: string[]) => void }) {
  const { t, tx } = useI18n()
  const [armies, setArmies] = useState<Army[]>([])
  const [armyId, setArmyId] = useState('classic')
  const [tc, setTc] = useState<TimeControl>('10+5')
  const [code, setCode] = useState('')
  const [mode, setMode] = useState<Mode>()
  const [picking, setPicking] = useState(false)
  const [draft, setDraft] = useState<Mode>()
  const [seconds, setSeconds] = useState(0)
  useEffect(() => { listArmies().then((a) => { setArmies(a); const d = a.find((x) => x.is_default); if (d) setArmyId(d.id) }, () => undefined) }, [])
  const classic = armyId === 'classic'
  const base = { classic, tc, armyId: classic ? undefined : armyId }
  // A casual search is the player's wish to play: it counts down even if the server cannot be reached.
  const [searching, setSearching] = useState(false)
  const ready = status === 'open' && !queued && !room && !searching
  useEffect(() => {
    if (searching && status === 'open' && !queued) send({ t: 'queue', mode: 'casual', ...base })
  }, [searching, status]) // eslint-disable-line react-hooks/exhaustive-deps
  const cancel = () => {
    setSearching(false)
    if (queued) send({ t: 'cancel' })
  }
  const startBot = () => {
    if (queued) send({ t: 'cancel' })
    playBot(armies.find((a) => a.id === armyId)?.slots ?? classicArmy())
  }
  // Ranked players keep waiting unless they choose the bot themselves.
  const startBotRef = useRef(startBot)
  startBotRef.current = startBot
  useEffect(() => {
    if (!searching) return
    const timer = window.setTimeout(() => startBotRef.current(), BOT_AFTER_MS)
    return () => window.clearTimeout(timer)
  }, [searching])
  const waiting = queued || searching
  useEffect(() => {
    setSeconds(0)
    if (!waiting) return
    const timer = window.setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => window.clearInterval(timer)
  }, [waiting])
  const names: Record<Mode, string> = { ranked: t('mode.ranked'), casual: t('mode.casual'), bot: t('bot.play'), four: '1 vs 3 bots' }
  const art = (m: Mode) => <img src={`/assets/ui/modes/${m}-card.webp`} alt={names[m]} />
  const canPlay = !!mode && !waiting && !room && (mode !== 'ranked' || status === 'open')
  const play = () => {
    if (mode === 'ranked') send({ t: 'queue', mode: 'ranked', ...base })
    else if (mode === 'casual') setSearching(true)
    else if (mode === 'bot') startBot()
    else if (mode === 'four') playFour(armies.find((a) => a.id === armyId)?.slots ?? classicArmy())
  }
  const openPicker = () => { setDraft(mode); setPicking(true) }
  if (picking) return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-3xl text-gold">{t('lobby.choose')}</h1>
      <div className="mode-grid grid gap-5 p-3 sm:grid-cols-2">
        {MODES.map((m) => (
          <button key={m} type="button" className="mode-tile" aria-pressed={draft === m} onClick={() => setDraft(m)}>{art(m)}</button>
        ))}
      </div>
      <div className="flex justify-end gap-3">
        <Button onClick={() => setPicking(false)}>{t('common.cancel')}</Button>
        <Button variant="gold" disabled={!draft} onClick={() => { setMode(draft); setPicking(false) }}>{t('lobby.continue')}</Button>
      </div>
    </div>
  )
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl text-gold">{t('nav.battle')}</h1>
        <p role="status" className="lobby-status" data-state={MULTIPLAYER_URL ? status : 'closed'}>{!MULTIPLAYER_URL ? t('online.notConfigured') : status === 'open' ? t('online.connected') : status === 'connecting' ? t('online.connecting') : t('online.disconnected')}</p>
      </div>
      {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">{t('online.army')}
          <select value={armyId} onChange={(e) => setArmyId(e.target.value)} className="input-game mt-1 block w-full p-2">
            <option value="classic">{t('online.classic')}</option>
            {armies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className="block text-sm font-bold">{t('online.time')}
          <select value={tc} onChange={(e) => setTc(e.target.value as TimeControl)} className="input-game mt-1 block w-full p-2">
            {Object.keys(TIME_CONTROLS).map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
      </div>
      {waiting && (
        <div className="panel flex flex-col items-center gap-3 p-6 text-center">
          <div className="radar"><span key={seconds} className="radar-count" dir="ltr">{fmt(seconds * 1000)}</span></div>
          <p role="status" className="font-bold text-gold">{t('online.searching')}</p>
          {searching && <p className="text-sm">{t('bot.soon')}</p>}
          <Button onClick={cancel}>{t('common.cancel')}</Button>
        </div>
      )}
      {room && (
        <div className="panel flex items-center justify-between gap-3 p-3">
          <p role="status">{t('online.roomCode')} <strong dir="ltr" className="text-2xl text-gold">{room}</strong>. {t('online.waiting')}</p>
          <Button onClick={() => send({ t: 'cancel' })}>{t('online.closeRoom')}</Button>
        </div>
      )}
      {!waiting && (
        <div className="space-y-4">
          <button type="button" className="mode-tile mode-current" disabled={!!room} onClick={openPicker}>
            {mode ? art(mode) : <span className="font-display text-3xl text-gold">{t('lobby.choose')}</span>}
          </button>
          <div className="flex justify-center gap-3">
            <Button disabled={!!room} onClick={openPicker}>{mode ? t('lobby.change') : t('lobby.choose')}</Button>
            <Button variant="gold" disabled={!canPlay} onClick={play}>{t('lobby.play')}</Button>
          </div>
        </div>
      )}
      <section className="panel flex flex-wrap items-center justify-between gap-3 p-3">
        <Button disabled={!ready} onClick={() => send({ t: 'room.create', ...base })}>{t('online.createRoom')}</Button>
        <span className="flex gap-2">
          <input aria-label={t('online.roomCodeLabel')} placeholder={t('online.roomCodeLabel')} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} className="w-32 rounded-xl border border-purple-dark bg-bg p-2 uppercase" />
          <Button disabled={!ready || code.length < 6} onClick={() => send({ t: 'room.join', code, armyId: base.armyId })}>{t('online.join')}</Button>
        </span>
      </section>
    </div>
  )
}

function Match({ match, send, leave, status, error }: { match: MatchView; send: (m: ClientMessage) => void; leave: () => void; status: string; error: string }) {
  const { t, tx } = useI18n()
  const game = useChessGame(match.setup, {
    actions: match.actions, color: match.you, result: match.result,
    send: (action, ply) => send({ t: 'move', ply, action }),
  })
  useGameSounds(game.history, game.result, game.inCheck, match.you)
  const [, setTick] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const received = useMemo(() => Date.now(), [match]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => setTick((n) => n + 1), 250); return () => clearInterval(t) }, [])
  // Display only: the server owns the clocks.
  const left = (c: 'w' | 'b') => Math.max(0, match.clock[c] - (match.clock.running === c ? Date.now() - received : 0))
  const me = match.you, them = me === 'w' ? 'b' : 'w'
  const who = (c: 'w' | 'b') => match.players.find((p) => p.color === c)!
  const visuals = { w: who('w').visuals, b: who('b').visuals }
  const row = (c: 'w' | 'b') => (
    <PlayerBar name={who(c).name} label={c === me ? t('online.you') : t(`color.${c}`)} color={c} online={who(c).online} active={match.clock.running === c} clock={fmt(left(c))} />
  )
  const result = match.result
  const specials = (c: 'w' | 'b') => who(c).army.filter((id) => CATALOG.find((p) => p.id === id)?.isSpecial).map((id) => tx(CATALOG.find((p) => p.id === id)!.name)).join(t('sep')) || t('online.none')
  const status_ = result ? t('online.gameOver') : game.turn === me ? t(game.inCheck ? 'online.yourTurnCheck' : 'online.yourTurn') : t('game.turn', { color: t(`color.${game.turn}`) })

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-14rem))] min-w-0 flex-col gap-2">
        {row(them)}
        <Board game={game} flipped={me === 'b'} visuals={visuals} onSelect={game.select} onDrop={game.drop} />
        {row(me)}
      </div>
      <aside className="flex flex-col gap-3">
        <p role="status" className="panel px-3 py-2 text-xl font-bold text-gold">{status_}</p>
        {status !== 'open' && <p role="alert">{t('online.connectionLost')}</p>}
        {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
        {!who(them).online && !result && <p role="status">{t('online.opponentGone')}</p>}
        {game.effects.filter((e) => e.type === 'stoneWall').map((e) => (
          <p key={e.id} role="status" className="rounded border border-stone-300 bg-stone-900/70 p-2 text-stone-100">
            {t('game.stoneWall', { count: e.turns })}
          </p>
        ))}
        <p className="text-sm">{t(`mode.${match.mode}`)} · {match.tc}{match.classic ? ` · ${t('online.classicTag')}` : ''}<br />{t('online.specials', { you: specials(me), opponent: specials(them) })}</p>
        {!result && (
          <div className="grid grid-cols-2 gap-2">
            {match.drawOffer === them
              ? <><Button onClick={() => send({ t: 'draw.accept' })}>{t('online.acceptDraw')}</Button><Button onClick={() => send({ t: 'draw.decline' })}>{t('online.decline')}</Button></>
              : <Button disabled={match.drawOffer === me} onClick={() => send({ t: 'draw.offer' })}>{match.drawOffer === me ? t('online.drawOffered') : t('game.offerDraw')}</Button>}
            <Button onClick={() => setConfirm(true)}>{t('game.resign')}</Button>
            {game.claim && <Button onClick={() => send({ t: 'claim' })}>{t('online.claimDraw')}</Button>}
          </div>
        )}
        <AbilityPanel game={game} />
        <MoveHistory history={game.history} />
      </aside>
      {game.pending && (
        <Dialog title={t('game.promote')} onCancel={game.cancelPromotion}>
          {(['q', 'r', 'b', 'n'] as const).map((p) => <Button key={p} aria-label={tx(CLASS_NAMES[p])} onClick={() => game.promote(p)}>{p.toUpperCase()}</Button>)}
        </Dialog>
      )}
      {confirm && <Dialog title={t('online.resignTitle')} onCancel={() => setConfirm(false)}><Button onClick={() => { send({ t: 'resign' }); setConfirm(false) }}>{t('game.resign')}</Button></Dialog>}
      {result && (
        <Dialog verdict title={result.winner ? (result.winner === me ? t('online.victory') : t('online.defeat')) : t('online.draw')} onCancel={leave} cancelLabel={t('online.backToLobby')}>
          <p className="w-full text-sm opacity-80">{t('online.by', { reason: tx(result.reason) })}</p>
        </Dialog>
      )}
    </div>
  )
}
