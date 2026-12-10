import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { Board } from '../components/chess/Board'
import { AbilityPanel } from '../components/chess/AbilityPanel'
import { MoveHistory } from '../components/chess/MoveHistory'
import { colorNames } from '../components/chess/PieceIcon'
import { CATALOG } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { useGameSounds } from '../hooks/useGameSounds'
import { useChessGame } from '../hooks/useChessGame'
import { MULTIPLAYER_URL, useOnline } from '../hooks/useOnline'
import { TIME_CONTROLS, type ClientMessage, type MatchView, type TimeControl } from '../online/protocol'
import { listArmies, type Army } from '../services/armies'

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

export function OnlinePage() {
  const { session } = useAuth()
  const token = useRef(session?.access_token)
  token.current = session?.access_token
  const online = useOnline(useCallback(() => token.current, []))
  if (!MULTIPLAYER_URL) return <p role="alert">Online play is not configured. Set VITE_MULTIPLAYER_URL.</p>
  return online.match
    ? <Match match={online.match} send={online.send} leave={online.leave} status={online.status} error={online.error} />
    : <Lobby {...online} />
}

function Lobby({ status, queued, room, error, send }: ReturnType<typeof useOnline>) {
  const [armies, setArmies] = useState<Army[]>([])
  const [armyId, setArmyId] = useState('classic')
  const [tc, setTc] = useState<TimeControl>('10+5')
  const [code, setCode] = useState('')
  useEffect(() => { listArmies().then((a) => { setArmies(a); const d = a.find((x) => x.is_default); if (d) setArmyId(d.id) }, () => undefined) }, [])
  const classic = armyId === 'classic'
  const base = { classic, tc, armyId: classic ? undefined : armyId }
  const ready = status === 'open' && !queued && !room
  return (
    <div className="mx-auto max-w-md space-y-3">
      <h1 className="font-display text-3xl text-gold">Online</h1>
      <p role="status">{status === 'open' ? 'Connected' : status === 'connecting' ? 'Connecting…' : 'Disconnected. Retrying…'}</p>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      <label className="block">Army{' '}
        <select value={armyId} onChange={(e) => setArmyId(e.target.value)} className="rounded border border-purple bg-surface p-2">
          <option value="classic">Classic Chess (no special pieces)</option>
          {armies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      <label className="block">Time{' '}
        <select value={tc} onChange={(e) => setTc(e.target.value as TimeControl)} className="rounded border border-purple bg-surface p-2">
          {Object.keys(TIME_CONTROLS).map((k) => <option key={k}>{k}</option>)}
        </select>
      </label>
      {queued && <><p role="status">Searching for an opponent…</p><Button onClick={() => send({ t: 'cancel' })}>Cancel</Button></>}
      {room && <><p role="status">Room code: <strong className="text-2xl text-gold">{room}</strong>. Waiting for a friend…</p><Button onClick={() => send({ t: 'cancel' })}>Close room</Button></>}
      {ready && (
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => send({ t: 'queue', mode: 'casual', ...base })}>Casual Clash</Button>
          <Button onClick={() => send({ t: 'queue', mode: 'ranked', ...base })}>Ranked Clash</Button>
          <Button onClick={() => send({ t: 'room.create', ...base })}>Create friend room</Button>
          <span className="flex gap-1">
            <input aria-label="Room code" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} className="w-24 rounded border border-purple-dark bg-bg p-2 uppercase" />
            <Button disabled={code.length < 6} onClick={() => send({ t: 'room.join', code, armyId: base.armyId })}>Join</Button>
          </span>
        </div>
      )}
    </div>
  )
}

function Match({ match, send, leave, status, error }: { match: MatchView; send: (m: ClientMessage) => void; leave: () => void; status: string; error: string }) {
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
  const row = (c: 'w' | 'b') => (
    <div className={`flex items-center gap-2 rounded-md border px-3 py-2 ${match.clock.running === c ? 'border-gold bg-surface' : 'border-transparent'}`}>
      <span className={`size-3 rounded-full ${who(c).online ? 'bg-green-500' : 'bg-red-500'}`} title={who(c).online ? 'Online' : 'Disconnected'} />
      <strong className="mr-auto">{who(c).name} ({colorNames[c]}){c === me && ' · you'}</strong>
      <span className="font-mono text-xl" aria-label={`${colorNames[c]} clock`}>{fmt(left(c))}</span>
    </div>
  )
  const result = match.result
  const specials = (c: 'w' | 'b') => who(c).army.filter((id) => CATALOG.find((p) => p.id === id)?.isSpecial).map((id) => CATALOG.find((p) => p.id === id)!.name).join(', ') || 'none'
  const status_ = result ? 'Game over' : game.turn === me ? 'Your turn' + (game.inCheck ? ': check!' : '') : `${colorNames[game.turn]}’s turn`

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-14rem))] min-w-0 flex-col gap-2">
        {row(them)}
        <Board game={game} flipped={me === 'b'} onSelect={game.select} />
        {row(me)}
      </div>
      <aside className="flex flex-col gap-3">
        <p role="status" className="text-xl font-bold text-gold">{status_}</p>
        {status !== 'open' && <p role="alert">Connection lost. Reconnecting; your clock keeps running.</p>}
        {error && <p role="alert" className="text-red-400">{error}</p>}
        {!who(them).online && !result && <p role="status">Opponent disconnected. They have a short grace period to return.</p>}
        <p className="text-sm">{match.mode} · {match.tc}{match.classic ? ' · classic' : ''}<br />Specials: you {specials(me)}; opponent {specials(them)}</p>
        {!result && (
          <div className="grid grid-cols-2 gap-2">
            {match.drawOffer === them
              ? <><Button onClick={() => send({ t: 'draw.accept' })}>Accept draw</Button><Button onClick={() => send({ t: 'draw.decline' })}>Decline</Button></>
              : <Button disabled={match.drawOffer === me} onClick={() => send({ t: 'draw.offer' })}>{match.drawOffer === me ? 'Draw offered' : 'Offer draw'}</Button>}
            <Button onClick={() => setConfirm(true)}>Resign</Button>
            {game.claim && <Button onClick={() => send({ t: 'claim' })}>Claim draw</Button>}
          </div>
        )}
        <AbilityPanel game={game} />
        <MoveHistory history={game.history} />
      </aside>
      {game.pending && (
        <Dialog title="Promote pawn to" onCancel={game.cancelPromotion}>
          {(['q', 'r', 'b', 'n'] as const).map((p) => <Button key={p} onClick={() => game.promote(p)}>{p.toUpperCase()}</Button>)}
        </Dialog>
      )}
      {confirm && <Dialog title="Resign this match?" onCancel={() => setConfirm(false)}><Button onClick={() => { send({ t: 'resign' }); setConfirm(false) }}>Resign</Button></Dialog>}
      {result && (
        <Dialog title={result.winner ? (result.winner === me ? 'You won' : 'You lost') : 'Draw'} onCancel={leave}>
          <p className="mr-2 self-center">by {result.reason}</p>
        </Dialog>
      )}
    </div>
  )
}
