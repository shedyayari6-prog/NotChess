import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { RoomChat } from '../components/RoomChat'
import { GameView } from '../components/three/GameView'
import type { Action, Player } from '../engine3/types'
import { useAuth } from '../hooks/useAuth'
import { MULTIPLAYER_URL, useOnline } from '../hooks/useOnline'
import { useThreePlayerGame } from '../hooks/useThreePlayerGame'
import { useI18n } from '../i18n'
import type { ClientMessage, RoomSize, RoomView } from '../online/protocol'
import { listArmies, type Army } from '../services/armies'

/** Online rooms for 3 or 4 players: create one and share the code, or join a friend's. */
export function MultiplayerRoomPage() {
  const { session } = useAuth()
  const { t } = useI18n()
  const token = useRef(session?.access_token)
  token.current = session?.access_token
  const online = useOnline(useCallback(() => token.current, []))
  if (!MULTIPLAYER_URL) return <p role="alert">{t('online.notConfigured')}</p>
  return online.multi && online.multi.phase !== 'lobby'
    ? <RoomGame room={online.multi} send={online.send} error={online.error} status={online.status} />
    : <RoomLobby lobby={online.multi} {...online} />
}

function RoomLobby({ lobby: room, status, error, closed, send, clearClosed }: Omit<ReturnType<typeof useOnline>, 'room'> & { lobby?: RoomView }) {
  const { t, tx } = useI18n()
  const [armies, setArmies] = useState<Army[]>([])
  const [armyId, setArmyId] = useState('classic')
  const [size, setSize] = useState<RoomSize>(4)
  const [code, setCode] = useState('')
  useEffect(() => { listArmies().then((a) => { setArmies(a); const d = a.find((x) => x.is_default); if (d) setArmyId(d.id) }, () => undefined) }, [])
  const classic = armyId === 'classic'
  const army = classic ? undefined : armyId
  const ready = status === 'open' && !room
  return (
    <div className="panel mx-auto max-w-md space-y-3 p-4">
      <h1 className="font-display text-3xl text-gold">{t('room.title')}</h1>
      <p role="status">{status === 'open' ? t('online.connected') : status === 'connecting' ? t('online.connecting') : t('online.disconnected')}</p>
      {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
      {closed && <p role="alert" className="text-red-400">{t(`room.closed.${closed === 'host_left' || closed === 'expired' ? closed : 'left'}`)}
        {' '}<button type="button" className="underline" onClick={clearClosed}>{t('common.cancel')}</button></p>}
      {room ? (
        <>
          <p role="status">{t('online.roomCode')} <strong dir="ltr" className="text-2xl text-gold">{room.code}</strong></p>
          <p>{t('room.waiting', { n: room.seats.length, size: room.size })}</p>
          <ul className="space-y-1">
            {room.seats.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="size-3 rounded-full bg-gold" />
                <span>{s.name}{s.host ? ` ★` : ''}{s.you ? ` (${t('online.you')})` : ''}</span>
              </li>
            ))}
            {Array.from({ length: room.size - room.seats.length }, (_, i) => <li key={`e${i}`} className="opacity-50">… {t('room.empty')}</li>)}
          </ul>
          <p className="text-sm opacity-80">{room.classic ? t('online.classicTag') : t('room.ownArmies')}</p>
          <Button onClick={() => send({ t: 'mp.leave' })}>{room.seats.find((s) => s.you)?.host ? t('online.closeRoom') : t('room.leave')}</Button>
        </>
      ) : (
        <>
          <label className="block">{t('online.army')}{' '}
            <select value={armyId} onChange={(e) => setArmyId(e.target.value)} className="input-game p-2">
              <option value="classic">{t('online.classic')}</option>
              {armies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <fieldset className="flex gap-2" disabled={!ready}>
            <legend>{t('room.size')}</legend>
            {([3, 4] as const).map((n) => (
              <label key={n} className="flex items-center gap-1"><input type="radio" name="size" checked={size === n} onChange={() => setSize(n)} /> {t('room.players', { n })}</label>
            ))}
          </fieldset>
          <Button variant="gold" disabled={!ready} onClick={() => send({ t: 'mp.create', size, classic, armyId: army })}>{t('online.createRoom')}</Button>
          <span className="flex gap-1">
            <input aria-label={t('online.roomCodeLabel')} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} maxLength={6} className="w-28 rounded border border-purple-dark bg-bg p-2 uppercase" />
            <Button disabled={!ready || code.length < 6} onClick={() => send({ t: 'mp.join', code, armyId: army })}>{t('online.join')}</Button>
          </span>
        </>
      )}
    </div>
  )
}

function RoomGame({ room, send, error, status }: { room: RoomView; send: (m: ClientMessage) => void; error: string; status: string }) {
  const { t } = useI18n()
  // Keep the same objects for actions the client already has, so the engine only replays what is new.
  const known = useRef<Action[]>([])
  const actions = useMemo(() => {
    const next = room.actions.map((a, i) => (known.current[i] && JSON.stringify(known.current[i]) === JSON.stringify(a) ? known.current[i] : a))
    known.current = next
    return next
  }, [room.actions])
  const setupKey = JSON.stringify(room.setup), setup = useMemo(() => room.setup, [setupKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const game = useThreePlayerGame(setup, {
    actions, you: room.you,
    send: (action) => send({ t: 'mp.move', ply: actions.length, action }),
    resign: () => send({ t: 'mp.resign' }),
  })
  const received = useMemo(() => Date.now(), [room]) // eslint-disable-line react-hooks/exhaustive-deps
  const [, setTick] = useState(0)
  useEffect(() => { const i = setInterval(() => setTick((n) => n + 1), 500); return () => clearInterval(i) }, [])
  const names: Partial<Record<Player, string>> = {}, presence: Partial<Record<Player, boolean>> = {}
  for (const s of room.seats) if (s.color) { names[s.color] = s.name; presence[s.color] = s.online }
  const left = room.turnLeftMs === undefined ? undefined : (room.turnLeftMs - (Date.now() - received)) / 1000
  return (
    <>
      {status !== 'open' && <p role="alert" className="mb-2">{t('online.connectionLost')}</p>}
      <GameView game={game} names={names} presence={presence} turnSecondsLeft={left} error={error} onLeave={() => send({ t: 'mp.leave' })} />
      {room.you && <RoomChat key={room.code} code={room.code} you={room.you} names={names} />}
    </>
  )
}
