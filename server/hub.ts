// Authoritative match server: sockets, matchmaking, rooms, clocks, reconnection.
import { randomInt, randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage } from 'node:http'
import { WebSocketServer, type WebSocket } from 'ws'
import { armiesToSetup, classicArmy } from '../src/army/rules'
import { snapshot } from '../src/engine/notchess'
import type { Action, Color, Result, Snapshot } from '../src/engine/types'
import { TIME_CONTROLS, type ClientMessage, type MatchView, type MultiClientMessage, type ServerMessage, type TimeControl } from '../src/online/protocol'
import type { Db } from './db'
import { createRooms, RoomErr } from './rooms'
import { createMatch, displayName, finishMatch, loadActive, loadPlayerVisuals, loadValidArmy, reconcileRanked, saveMove, type Match } from './store'

export interface Deps {
  db: Db
  verify(token: string): Promise<{ id: string } | null>
  now?: () => number
  graceMs?: number          // how long a disconnected player may stay away
  origins?: string[]        // allowed browser origins (empty = any)
  random?: () => number
  noTimers?: boolean        // tests drive tick() themselves
  authTimeoutMs?: number    // sockets that never authenticate are closed
  maxPerSecond?: number     // per-socket message budget
  roomTurnMs?: number       // 3–4 player rooms: time to move before a player is out (default 2 minutes)
  lobbyMs?: number          // 3–4 player rooms: an unfilled room closes after this long
}
interface Conn { ws: WebSocket; userId?: string; alive: boolean; hits: number; windowStart: number }
interface Entry { id: string; conn: Conn; army: string[]; classic: boolean; tc: TimeControl; key: string }

class Err extends Error { constructor(public code: string, message: string) { super(message) } }
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
const sq = (v: unknown): v is string => typeof v === 'string' && /^[a-h][1-8]$/.test(v)

function clean(a: any): Action | undefined {
  if (!sq(a?.from)) return
  if (a.stoneWall === true) {
    return sq(a.to) && sq(a.rook)
      ? { from: a.from, to: a.to, rook: a.rook, stoneWall: true } : undefined
  }
  if (Array.isArray(a.picks)) return a.picks.length >= 1 && a.picks.length <= 2 && a.picks.every(sq) ? { from: a.from, picks: a.picks } : undefined
  if (!sq(a.to)) return
  if (a.promotion === undefined) return { from: a.from, to: a.to }
  return typeof a.promotion === 'string' && 'qrbn'.includes(a.promotion) && a.promotion.length === 1 ? { from: a.from, to: a.to, promotion: a.promotion } : undefined
}

export function createHub(deps: Deps) {
  const { db } = deps
  const now = deps.now ?? Date.now, grace = deps.graceMs ?? 60_000, rnd = deps.random ?? Math.random
  const conns = new Map<string, Set<Conn>>()
  const matches = new Map<string, Match>(), snaps = new Map<string, Snapshot>(), playerMatch = new Map<string, string>()
  const queue = new Map<string, Entry>(), rooms = new Map<string, Entry>()
  const busy = new Set<string>() // users who are validating, queued or hosting a room
  const locks = new Map<string, Promise<unknown>>()
  let ready = false, closed = false

  const multi = createRooms({
    send: (userId, msg) => conns.get(userId)?.forEach((c) => send(c.ws, msg)),
    name: (userId) => displayName(db, userId),
    army: async (userId, classic, armyId) => classic ? classicArmy() : loadValidArmy(db, userId, String(armyId)),
    isBusy: (userId) => busy.has(userId) || playerMatch.has(userId) || queue.has(userId),
    now, random: rnd, turnMs: deps.roomTurnMs ?? 120_000, graceMs: grace, lobbyMs: deps.lobbyMs,
  })
  const isMulti = (m: ClientMessage): m is MultiClientMessage => m.t.startsWith('mp.')

  const send = (ws: WebSocket, msg: ServerMessage) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg))
  const isOnline = (id: string) => (conns.get(id)?.size ?? 0) > 0
  const colorOf = (m: Match, id: string): Color => (m.players.w.id === id ? 'w' : 'b')
  const lock = <T,>(id: string, fn: () => Promise<T>): Promise<T> => {
    const run = (locks.get(id) ?? Promise.resolve()).then(fn, fn)
    locks.set(id, run.catch(() => undefined))
    return run
  }

  function remaining(m: Match, c: Color) {
    const running = !m.result && snaps.get(m.id)!.turn === c
    return m.clock[c] - (running ? now() - m.clock.since : 0)
  }
  function view(m: Match, id: string): MatchView {
    const snap = snaps.get(m.id)!
    return {
      id: m.id, mode: m.mode, classic: m.classic, tc: m.tc, you: colorOf(m, id), setup: m.setup, actions: m.actions,
      players: (['w', 'b'] as const).map((c) => ({
        color: c, name: m.players[c].name, army: m.players[c].army, online: isOnline(m.players[c].id),
        visuals: m.players[c].visuals,
      })),
      clock: { w: remaining(m, 'w'), b: remaining(m, 'b'), running: m.result ? undefined : snap.turn, now: now() },
      result: m.result, drawOffer: m.drawOffer,
    }
  }
  const push = (m: Match) => {
    for (const c of ['w', 'b'] as const)
      for (const conn of conns.get(m.players[c].id) ?? []) send(conn.ws, { t: 'state', match: view(m, m.players[c].id) })
  }

  async function finish(m: Match, result: Result) {
    if (m.result) return
    m.result = result
    await finishMatch(db, m.id, result)
    push(m)
    for (const c of ['w', 'b'] as const) playerMatch.delete(m.players[c].id)
    matches.delete(m.id); snaps.delete(m.id)
  }
  const flagged = (m: Match) => (['w', 'b'] as const).find((c) => snaps.get(m.id)!.turn === c && remaining(m, c) <= 0)

  async function begin(a: Entry, b: Entry, mode: Match['mode']) {
    const [w, bl] = rnd() < 0.5 ? [a, b] : [b, a]
    const [ms] = TIME_CONTROLS[a.tc]
    const [whiteName, blackName, whiteVisuals, blackVisuals] = await Promise.all([
      displayName(db, w.id), displayName(db, bl.id),
      loadPlayerVisuals(db, w.id), loadPlayerVisuals(db, bl.id),
    ])
    const m: Match = {
      id: randomUUID(), mode, classic: a.classic, tc: a.tc, setup: a.classic ? {} : armiesToSetup(w.army, bl.army),
      players: {
        w: { id: w.id, name: whiteName, army: w.army, visuals: whiteVisuals },
        b: { id: bl.id, name: blackName, army: bl.army, visuals: blackVisuals },
      },
      actions: [], clock: { w: ms, b: ms, since: now() }, offline: {},
    }
    await createMatch(db, m)
    matches.set(m.id, m); snaps.set(m.id, snapshot([], m.setup))
    playerMatch.set(w.id, m.id); playerMatch.set(bl.id, m.id)
    push(m)
  }

  async function lobbyEntry(c: Conn, classic: boolean, tc: TimeControl, armyId: string | undefined): Promise<Entry> {
    const id = c.userId!
    if (!(tc in TIME_CONTROLS)) throw new Err('bad_request', 'Unknown time control')
    if (busy.has(id) || playerMatch.has(id) || multi.has(id)) throw new Err('already_active', 'Finish or cancel your current match or queue first')
    busy.add(id)
    try {
      const army = classic ? classicArmy() : await loadValidArmy(db, id, String(armyId)).catch((e: Error) => { throw new Err('army_invalid', e.message) })
      return { id, conn: c, army, classic, tc, key: '' }
    } catch (e) { busy.delete(id); throw e }
  }
  const release = (...ids: string[]) => ids.forEach((i) => busy.delete(i))
  const startFor = async (a: Entry, b: Entry, mode: Match['mode']) => {
    release(a.id, b.id); playerMatch.set(a.id, 'pending'); playerMatch.set(b.id, 'pending')
    try { await begin(a, b, mode) } catch (e) {
      playerMatch.delete(a.id); playerMatch.delete(b.id)
      for (const x of [a, b]) send(x.conn.ws, { t: 'error', code: 'server', message: 'Could not start the match' })
      console.error(e)
    }
  }

  async function handle(c: Conn, msg: ClientMessage) {
    if (msg.t === 'auth') {
      const user = await deps.verify(String(msg.token)).catch(() => null)
      if (!user) { send(c.ws, { t: 'error', code: 'unauthenticated', message: 'Sign in again' }); return c.ws.close() }
      if ((conns.get(user.id)?.size ?? 0) >= 5) { send(c.ws, { t: 'error', code: 'too_many_connections', message: 'Too many open tabs' }); return c.ws.close() }
      c.userId = user.id
      conns.set(user.id, (conns.get(user.id) ?? new Set()).add(c))
      send(c.ws, { t: 'ready' })
      const m = matches.get(playerMatch.get(user.id) ?? '')
      if (m) { delete m.offline[colorOf(m, user.id)]; push(m) }
      multi.reconnect(user.id)
      return
    }
    const id = c.userId
    if (!id) throw new Err('unauthenticated', 'Authenticate first')

    if (isMulti(msg)) return multi.handle(id, msg)
    if (msg.t === 'queue') {
      if (msg.mode !== 'casual' && msg.mode !== 'ranked') throw new Err('bad_request', 'Unknown mode')
      const me = await lobbyEntry(c, !!msg.classic, msg.tc, msg.armyId)
      me.key = `${msg.mode}|${me.classic}|${me.tc}`
      const rival = [...queue.values()].find((e) => e.key === me.key && e.id !== id)
      if (rival) { queue.delete(rival.id); await startFor(rival, me, msg.mode) }
      else { queue.set(id, me); send(c.ws, { t: 'queued' }) }
    } else if (msg.t === 'cancel') {
      if (queue.delete(id) || rooms.delete([...rooms].find(([, e]) => e.id === id)?.[0] ?? '')) busy.delete(id)
      send(c.ws, { t: 'cancelled' })
    } else if (msg.t === 'room.create') {
      const me = await lobbyEntry(c, !!msg.classic, msg.tc, msg.armyId)
      let code = ''
      do code = Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[randomInt(31)]).join('')
      while (rooms.has(code))
      rooms.set(code, me)
      send(c.ws, { t: 'room', code })
    } else if (msg.t === 'room.join') {
      const code = String(msg.code).trim().toUpperCase(), host = rooms.get(code)
      if (!host) throw new Err('room_not_found', 'No open room has that code')
      if (host.id === id) throw new Err('own_room', 'You created this room')
      const me = await lobbyEntry(c, host.classic, host.tc, msg.armyId)
      if (rooms.get(code) !== host) { release(id); throw new Err('room_not_found', 'That room just closed') }
      rooms.delete(code)
      await startFor(host, me, 'friend')
    } else {
      const matchId = playerMatch.get(id)
      if (!matchId || matchId === 'pending') throw new Err('no_match', 'You are not in an active match')
      await lock(matchId, () => act(matchId, id, msg))
    }
  }

  async function act(matchId: string, id: string, msg: ClientMessage) {
    const m = matches.get(matchId)
    if (!m || m.result) throw new Err('finished', 'The match is over')
    const color = colorOf(m, id), snap = snaps.get(matchId)!
    if (msg.t === 'move') {
      if (msg.ply !== m.actions.length) throw new Err('stale', 'The board changed; try again')
      if (flagged(m)) { await finish(m, { winner: other(flagged(m)!), reason: 'timeout' }); throw new Err('timeout', 'Time expired') }
      if (snap.turn !== color) throw new Err('not_your_turn', 'It is not your turn')
      const action = clean(msg.action)
      if (!action) throw new Err('bad_action', 'Malformed action')
      let next: Snapshot
      try { next = snapshot([...m.actions, action], m.setup) } catch { throw new Err('illegal', 'That action is not legal') }
      const t = now(), left = remaining(m, color)
      const before = { actions: m.actions, clock: m.clock, drawOffer: m.drawOffer }
      Object.assign(m, { actions: [...m.actions, action], clock: { ...m.clock, [color]: left + TIME_CONTROLS[m.tc][1], since: t }, drawOffer: undefined })
      try { await saveMove(db, m, before.actions.length, next.history.at(-1)!) } catch (e) { Object.assign(m, before); throw e }
      snaps.set(matchId, next)
      next.result ? await finish(m, next.result) : push(m)
    } else if (msg.t === 'resign') await finish(m, { winner: other(color), reason: 'resignation' })
    else if (msg.t === 'draw.offer') { m.drawOffer = color; push(m) }
    else if (msg.t === 'draw.decline') { m.drawOffer = undefined; push(m) }
    else if (msg.t === 'draw.accept') {
      if (m.drawOffer !== other(color)) throw new Err('no_offer', 'There is no draw offer to accept')
      await finish(m, { winner: null, reason: 'agreement' })
    } else if (msg.t === 'claim') {
      if (!snap.claim) throw new Err('no_claim', 'No draw can be claimed now')
      await finish(m, { winner: null, reason: snap.claim })
    } else throw new Err('bad_request', 'Unknown message')
  }

  /** Flags and abandonment. Called by a timer; tests call it directly. */
  async function tick() {
    await Promise.resolve(multi.tick()).catch(console.error)
    for (const id of [...matches.keys()]) await lock(id, async () => {
      const m = matches.get(id)
      if (!m || m.result) return
      const flag = flagged(m)
      if (flag) return finish(m, { winner: other(flag), reason: 'timeout' })
      const gone = (['w', 'b'] as const).filter((c) => m.offline[c] !== undefined && now() - m.offline[c]! >= grace)
        .sort((a, b) => m.offline[a]! - m.offline[b]!)
      if (gone.length) await finish(m, { winner: other(gone[0]), reason: 'abandonment' })
    }).catch(console.error)
  }

  function onClose(c: Conn) {
    const id = c.userId
    if (!id) return
    // A lobby entry belongs to the socket that created it.
    if (queue.get(id)?.conn === c) { queue.delete(id); busy.delete(id) }
    for (const [code, e] of rooms) if (e.conn === c) { rooms.delete(code); busy.delete(id) }
    const set = conns.get(id)
    set?.delete(c)
    if (set?.size) return
    conns.delete(id)
    multi.disconnect(id)
    const m = matches.get(playerMatch.get(id) ?? '')
    if (m) { m.offline[colorOf(m, id)] = now(); push(m) }
  }

  const http = createServer((req, res) => {
    if (req.url === '/health') { res.writeHead(ready ? 200 : 503, { 'content-type': 'application/json' }); res.end(JSON.stringify({ ok: ready, matches: matches.size, queued: queue.size, rooms: multi.count() })) }
    else { res.writeHead(404); res.end() }
  })
  const wss = new WebSocketServer({
    server: http, maxPayload: 16 * 1024,
    verifyClient: ({ origin }: { origin: string }) => ready && (!deps.origins?.length || deps.origins.includes(origin)),
  })
  wss.on('connection', (ws: WebSocket, _req: IncomingMessage) => {
    const c: Conn = { ws, alive: true, hits: 0, windowStart: Date.now() }
    const authTimer = setTimeout(() => { if (!c.userId) ws.close() }, deps.authTimeoutMs ?? 10_000)
    ws.on('close', () => clearTimeout(authTimer))
    ws.on('pong', () => { c.alive = true })
    ws.on('close', () => onClose(c))
    ws.on('message', (raw) => {
      const t = Date.now()
      if (t - c.windowStart > 1000) { c.windowStart = t; c.hits = 0 }
      if (++c.hits > (deps.maxPerSecond ?? 30)) { send(ws, { t: 'error', code: 'rate_limited', message: 'Slow down' }); return ws.close() }
      let msg: ClientMessage
      try { msg = JSON.parse(String(raw)) } catch { return send(ws, { t: 'error', code: 'bad_request', message: 'Invalid JSON' }) }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return send(ws, { t: 'error', code: 'bad_request', message: 'Invalid message' })
      handle(c, msg).catch((e) => {
        const known = e instanceof Err || e instanceof RoomErr
        if (!known) console.error(e)
        send(ws, { t: 'error', code: known ? e.code : 'server', message: known ? e.message : 'Something went wrong' })
      })
    })
  })

  let timers: NodeJS.Timeout[] = []
  return {
    tick,
    async listen(port: number) {
      await new Promise<void>((r) => http.listen(port, '0.0.0.0', r))
      void (async () => {
        for (const m of await loadActive(db, now())) {
          if (closed) return
          matches.set(m.id, m)
          snaps.set(m.id, snapshot(m.actions, m.setup))
          m.players && (playerMatch.set(m.players.w.id, m.id), playerMatch.set(m.players.b.id, m.id))
        }
        if (closed) return
        ready = true
        void reconcileRanked(db).catch((e) => console.error('Ranked match recovery failed', e))
      })().catch((e) => console.error('Active match recovery failed', e))
      if (!deps.noTimers) timers = [setInterval(tick, 500), setInterval(() => wss.clients.forEach((ws) => {
        const c = [...conns.values()].flatMap((s) => [...s]).find((x) => x.ws === ws)
        if (c && !c.alive) return ws.terminate()
        if (c) c.alive = false
        ws.ping()
      }), 30_000)]
      return (http.address() as { port: number }).port
    },
    async close() {
      closed = true
      timers.forEach(clearInterval)
      wss.clients.forEach((ws) => ws.terminate())
      await new Promise((r) => wss.close(r))
      await new Promise((r) => http.close(r))
    },
  }
}
