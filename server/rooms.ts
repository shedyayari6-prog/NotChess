// Rooms for 3 or 4 players. In memory: a room lives as long as the server (the 2-player matches are the ones stored in the database).
import { randomInt } from 'node:crypto'
import { armiesToSetup3 } from '../src/engine3/armies3'
import { snapshot } from '../src/engine3/notchess3'
import type { Action, Player, Setup, Snapshot } from '../src/engine3/types'
import type { MultiClientMessage, RoomSeat, RoomSize, RoomView, ServerMessage } from '../src/online/protocol'

export class RoomErr extends Error { constructor(public code: string, message: string) { super(message) } }

export interface RoomsDeps {
  send(userId: string, msg: ServerMessage): void
  name(userId: string): Promise<string>
  army(userId: string, classic: boolean, armyId?: string): Promise<string[]>
  isBusy(userId: string): boolean // in a 2-player queue, room or match
  now(): number
  random(): number
  turnMs: number // a player who does not move in time is out
  graceMs: number // a disconnected player who does not come back is out
  lobbyMs?: number // an unfilled room is closed after this long
}
interface Member { id: string; name: string; army: string[]; offlineAt?: number }
interface Room {
  code: string; size: RoomSize; classic: boolean; host: string; members: Member[]; phase: RoomView['phase']
  colors: Map<string, Player>; setup: Setup; actions: Action[]; snap?: Snapshot; turnStarted: number; created: number
}

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const SEATS: Record<RoomSize, Player[]> = { 3: ['r', 'b', 'y'], 4: ['r', 'b', 'y', 'g'] }
const sq = (v: unknown): v is string => typeof v === 'string' && /^[a-n](?:[1-9]|1[0-4])$/.test(v)

/** Only plain moves, abilities and Stone Wall castling can come from a client; resigning has its own message. */
function clean(a: any): Action | undefined {
  if (!sq(a?.from)) return
  if (a.stoneWall === true) return sq(a.to) && sq(a.rook) ? { from: a.from, to: a.to, rook: a.rook, stoneWall: true } : undefined
  if (Array.isArray(a.picks)) return a.picks.length >= 1 && a.picks.length <= 2 && a.picks.every(sq) ? { from: a.from, picks: a.picks } : undefined
  if (!sq(a.to)) return
  if (a.promotion === undefined) return { from: a.from, to: a.to }
  return typeof a.promotion === 'string' && a.promotion.length === 1 && 'qrbn'.includes(a.promotion) ? { from: a.from, to: a.to, promotion: a.promotion } : undefined
}

export function createRooms(deps: RoomsDeps) {
  const rooms = new Map<string, Room>(), userRoom = new Map<string, string>() // 'pending' while a join is being validated
  const lobbyMs = deps.lobbyMs ?? 30 * 60_000

  function view(r: Room, id: string): RoomView {
    const you = r.colors.get(id)
    const seat = (m: Member): RoomSeat => ({ name: m.name, color: r.colors.get(m.id), online: m.offlineAt === undefined, host: m.id === r.host, you: m.id === id })
    const seats = r.phase === 'lobby' ? r.members.map(seat)
      : [...r.colors].sort((a, b) => 'rbyg'.indexOf(a[1]) - 'rbyg'.indexOf(b[1])).map(([uid]) => seat(r.members.find((m) => m.id === uid)!))
    return {
      code: r.code, size: r.size, classic: r.classic, phase: r.phase, you, setup: r.setup, actions: r.actions, seats,
      turnLeftMs: r.phase === 'playing' ? Math.max(0, deps.turnMs - (deps.now() - r.turnStarted)) : undefined, result: r.snap?.result,
    }
  }
  const push = (r: Room) => { for (const m of r.members) if (userRoom.get(m.id) === r.code) deps.send(m.id, { t: 'mp.state', room: view(r, m.id) }) }
  const dissolve = (r: Room, reason: 'host_left' | 'left' | 'expired', except?: string) => {
    rooms.delete(r.code)
    for (const m of r.members) if (userRoom.get(m.id) === r.code) {
      userRoom.delete(m.id)
      if (m.id !== except) deps.send(m.id, { t: 'mp.closed', reason })
    }
  }
  const forget = (r: Room, id: string) => {
    userRoom.delete(id)
    if (![...userRoom.values()].includes(r.code)) rooms.delete(r.code) // nobody left in it
  }

  function start(r: Room) {
    const seats = SEATS[r.size].map((c) => [c, deps.random()] as const).sort((a, b) => a[1] - b[1]).map(([c]) => c) // random seating
    const order = r.members.map((m) => m.id).sort(() => deps.random() - 0.5)
    order.forEach((id, i) => r.colors.set(id, seats[i]))
    const players = SEATS[r.size]
    const armies: Partial<Record<Player, string[]>> = {}
    for (const m of r.members) armies[r.colors.get(m.id)!] = m.army
    r.setup = r.classic ? { players } : armiesToSetup3(armies, players)
    r.actions = []
    r.snap = snapshot([], r.setup)
    r.phase = 'playing'
    r.turnStarted = deps.now()
    push(r)
  }

  /** Applies an action that the engine has accepted. */
  function apply(r: Room, action: Action) {
    const next = snapshot([...r.actions, action], r.setup) // throws if illegal
    r.actions = [...r.actions, action]
    r.snap = next
    r.turnStarted = deps.now()
    if (next.result) r.phase = 'over'
    push(r)
  }
  const resignIn = (r: Room, player: Player) => {
    if (r.phase === 'playing' && r.snap!.active.includes(player)) apply(r, { resign: true, player })
  }

  async function join(id: string, claim: () => Room, armyId?: string, create?: { size: RoomSize; classic: boolean }) {
    if (deps.isBusy(id) || userRoom.has(id)) throw new RoomErr('already_active', 'Finish or leave your current game, room or queue first')
    userRoom.set(id, 'pending')
    try {
      const existing = create ? undefined : claim()
      const classic = create?.classic ?? existing!.classic
      const [army, name] = await Promise.all([
        deps.army(id, classic, armyId).catch((e: Error) => { throw new RoomErr('army_invalid', e.message) }), deps.name(id),
      ])
      let r = existing
      if (create) {
        let code = ''
        do code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('')
        while (rooms.has(code))
        r = {
          code, size: create.size, classic, host: id, members: [], phase: 'lobby', colors: new Map(), setup: {}, actions: [],
          turnStarted: 0, created: deps.now(),
        }
        rooms.set(code, r)
      } else if (rooms.get(existing!.code) !== existing || existing!.phase !== 'lobby' || existing!.members.length >= existing!.size) {
        throw new RoomErr('room_not_found', 'That room just closed or filled up')
      }
      r!.members.push({ id, name, army })
      userRoom.set(id, r!.code)
      if (r!.members.length === r!.size) start(r!)
      else push(r!)
    } catch (e) { userRoom.delete(id); throw e }
  }

  return {
    has: (id: string) => userRoom.has(id),
    count: () => rooms.size,

    async handle(id: string, msg: MultiClientMessage) {
      if (msg.t === 'mp.create') {
        if (msg.size !== 3 && msg.size !== 4) throw new RoomErr('bad_request', 'A room is for 3 or 4 players')
        return join(id, () => undefined as never, msg.armyId, { size: msg.size, classic: !!msg.classic })
      }
      if (msg.t === 'mp.join') {
        const code = String(msg.code).trim().toUpperCase()
        return join(id, () => {
          const r = rooms.get(code)
          if (!r || r.phase !== 'lobby') throw new RoomErr('room_not_found', 'No open room has that code')
          if (r.members.length >= r.size) throw new RoomErr('room_full', 'That room is full')
          return r
        }, msg.armyId)
      }
      const code = userRoom.get(id), r = code && rooms.get(code)
      if (!r) throw new RoomErr('no_room', 'You are not in a room')
      const me = r.members.find((m) => m.id === id)!
      if (msg.t === 'mp.leave') {
        if (r.phase === 'lobby') {
          if (r.host === id) return dissolve(r, 'host_left', id)
          r.members = r.members.filter((m) => m !== me)
          userRoom.delete(id)
          return push(r)
        }
        const color = r.colors.get(id)!
        resignIn(r, color)
        forget(r, id)
        deps.send(id, { t: 'mp.closed', reason: 'left' })
      } else if (msg.t === 'mp.resign') {
        if (r.phase !== 'playing') throw new RoomErr('no_game', 'There is no game to resign')
        if (!r.snap!.active.includes(r.colors.get(id)!)) throw new RoomErr('out', 'You are already out of this game')
        resignIn(r, r.colors.get(id)!)
      } else if (msg.t === 'mp.move') {
        if (r.phase !== 'playing') throw new RoomErr('no_game', 'The game is not running')
        if (msg.ply !== r.actions.length) throw new RoomErr('stale', 'The board changed; try again')
        if (r.snap!.turn !== r.colors.get(id)) throw new RoomErr('not_your_turn', 'It is not your turn')
        const action = clean(msg.action)
        if (!action) throw new RoomErr('bad_action', 'Malformed action')
        try { apply(r, action) } catch { throw new RoomErr('illegal', 'That action is not legal') }
      } else throw new RoomErr('bad_request', 'Unknown message')
    },

    /** The player's last socket closed. */
    disconnect(id: string) {
      const r = rooms.get(userRoom.get(id) ?? '')
      const me = r?.members.find((m) => m.id === id)
      if (!r || !me) { userRoom.delete(id); return }
      if (r.phase === 'lobby') { // a lobby seat belongs to the connection that took it
        if (r.host === id) return dissolve(r, 'host_left', id)
        r.members = r.members.filter((m) => m !== me)
        userRoom.delete(id)
        return push(r)
      }
      me.offlineAt = deps.now()
      push(r)
    },
    reconnect(id: string) {
      const r = rooms.get(userRoom.get(id) ?? '')
      const me = r?.members.find((m) => m.id === id)
      if (!r || !me) return
      delete me.offlineAt
      push(r)
    },

    /** Turn timeouts, abandonment and cleanup. Called by a timer; tests call it directly. */
    tick() {
      const t = deps.now()
      for (const r of [...rooms.values()]) {
        if (r.phase === 'lobby') { if (t - r.created >= lobbyMs) dissolve(r, 'expired'); continue }
        if (r.phase === 'over') { // a finished room is kept while someone is still looking at the result
          const here = r.members.filter((m) => userRoom.get(m.id) === r.code)
          if (here.every((m) => m.offlineAt !== undefined && t - m.offlineAt >= deps.graceMs)) dissolve(r, 'expired')
          continue
        }
        if (r.phase !== 'playing') continue
        const gone = r.members.filter((m) => m.offlineAt !== undefined && t - m.offlineAt >= deps.graceMs && r.snap!.active.includes(r.colors.get(m.id)!))
          .sort((a, b) => a.offlineAt! - b.offlineAt!)[0]
        if (gone) { resignIn(r, r.colors.get(gone.id)!); continue }
        if (t - r.turnStarted >= deps.turnMs) resignIn(r, r.snap!.turn)
      }
    },
  }
}
