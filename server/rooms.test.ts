import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import type { Db } from './db'
import { createHub } from './hub'
import type { RoomView } from '../src/online/protocol'

// Rooms are in memory, so a stub database is enough: it only has to know display names.
const db: Db = {
  query: async (sql: string, p?: unknown[]) => (sql.includes('display_name n') ? [{ n: `user-${String(p![0]).slice(-1)}` }] : []) as never,
  tx: async () => undefined as never,
}
const U = ['a', 'b', 'c', 'd', 'e'].map((x) => `00000000-0000-0000-0000-00000000000${x}`)
let clock = 1_000_000, hub: ReturnType<typeof createHub>, port = 0, open: Client[] = []

class Client {
  inbox: any[] = []
  private wake?: () => void
  constructor(public ws: WebSocket) { ws.on('message', (d) => { this.inbox.push(JSON.parse(String(d))); this.wake?.() }) }
  static async connect(user: string) {
    const ws = new WebSocket(`ws://localhost:${port}`)
    await new Promise((r) => ws.once('open', r))
    const c = new Client(ws); open.push(c)
    c.send({ t: 'auth', token: user })
    await c.next('ready')
    return c
  }
  send(m: unknown) { this.ws.send(JSON.stringify(m)) }
  async next(t: string, pred: (m: any) => boolean = () => true) {
    const end = Date.now() + 3000
    for (;;) {
      const i = this.inbox.findIndex((m) => m.t === t && pred(m))
      if (i >= 0) return this.inbox.splice(i, 1)[0]
      if (Date.now() > end) throw new Error(`timeout waiting for ${t}; inbox: ${JSON.stringify(this.inbox).slice(0, 400)}`)
      await new Promise<void>((r) => { this.wake = r; setTimeout(r, 50) })
    }
  }
  state = async (pred: (r: RoomView) => boolean = () => true): Promise<RoomView> => (await this.next('mp.state', (m) => pred(m.room))).room
  error = (code: string) => this.next('error', (m) => m.code === code)
}

beforeEach(async () => {
  clock = 1_000_000
  hub = createHub({ db, now: () => clock, graceMs: 10_000, roomTurnMs: 60_000, lobbyMs: 600_000, random: () => 0.3, noTimers: true, verify: async (t) => (/^0{8}-/.test(t) ? { id: t } : null) })
  port = await hub.listen(0)
  const end = Date.now() + 3000
  while (Date.now() < end && !(await fetch(`http://localhost:${port}/health`)).ok) await new Promise((r) => setTimeout(r, 10))
})
afterEach(async () => { open.forEach((c) => c.ws.terminate()); open = []; await hub.close() })

async function fillRoom(size: 3 | 4) {
  const clients = await Promise.all(U.slice(0, size).map(Client.connect))
  clients[0].send({ t: 'mp.create', size, classic: true })
  const lobby = await clients[0].state()
  for (const c of clients.slice(1)) c.send({ t: 'mp.join', code: lobby.code })
  const views = await Promise.all(clients.map((c) => c.state((r) => r.phase === 'playing')))
  return { clients, lobby, views }
}
const byTurn = (clients: Client[], views: RoomView[], color: string) => clients[views.findIndex((v) => v.you === color)]

describe('rooms for 3 or 4 players', () => {
  it('the host creates a room and sees friends arrive; the game starts when it is full', async () => {
    const [a, b, c, d] = await Promise.all(U.slice(0, 4).map(Client.connect))
    a.send({ t: 'mp.create', size: 4, classic: true })
    const lobby = await a.state()
    expect(lobby).toMatchObject({ phase: 'lobby', size: 4, classic: true })
    expect(lobby.you).toBeUndefined()
    expect(lobby.code).toMatch(/^[A-Z2-9]{6}$/)
    expect(lobby.seats).toEqual([{ name: 'user-a', online: true, host: true, you: true }])
    b.send({ t: 'mp.join', code: lobby.code.toLowerCase() })
    expect((await a.state((r) => r.seats.length === 2)).phase).toBe('lobby')
    await b.state()
    c.send({ t: 'mp.join', code: lobby.code })
    await a.state((r) => r.seats.length === 3); await b.state((r) => r.seats.length === 3); await c.state()
    d.send({ t: 'mp.join', code: lobby.code })
    const views = await Promise.all([a, b, c, d].map((x) => x.state((r) => r.phase === 'playing')))
    expect(views.map((v) => v.you).sort()).toEqual(['b', 'g', 'r', 'y'])
    expect(views[0].setup.players).toEqual(['r', 'b', 'y', 'g'])
    expect(views[0].seats.map((s) => s.color)).toEqual(['r', 'b', 'y', 'g'])
    expect(views[0].seats.filter((s) => s.you)).toHaveLength(1)
  })

  it('also works for three players', async () => {
    const { views } = await fillRoom(3)
    expect(views.map((v) => v.you).sort()).toEqual(['b', 'r', 'y'])
    expect(views[0].seats).toHaveLength(3)
  })

  it('plays moves in turn order, rejects out-of-turn, stale and illegal actions', async () => {
    const { clients, views } = await fillRoom(4)
    const red = byTurn(clients, views, 'r'), blue = byTurn(clients, views, 'b'), yellow = byTurn(clients, views, 'y'), green = byTurn(clients, views, 'g')
    blue.send({ t: 'mp.move', ply: 0, action: { from: 'b5', to: 'c5' } }); await blue.error('not_your_turn')
    red.send({ t: 'mp.move', ply: 0, action: { from: 'e2', to: 'e5' } }); await red.error('illegal')
    red.send({ t: 'mp.move', ply: 0, action: { from: 'z9', to: 'e5' } }); await red.error('bad_action')
    red.send({ t: 'mp.move', ply: 3, action: { from: 'e2', to: 'e3' } }); await red.error('stale')
    red.send({ t: 'mp.move', ply: 0, action: { from: 'e2', to: 'e3' } })
    const seen = await Promise.all(clients.map((c) => c.state((r) => r.actions.length === 1)))
    expect(seen.every((r) => r.phase === 'playing')).toBe(true)
    blue.send({ t: 'mp.move', ply: 1, action: { from: 'b5', to: 'c5' } })
    yellow.send({ t: 'mp.move', ply: 2, action: { from: 'e13', to: 'e12' } }) // may arrive before blue's: stale or not-your-turn is fine
    await Promise.all(clients.map((c) => c.state((r) => r.actions.length >= 2)))
    void green
  })

  it('hides nothing but only the player to move may act, and a resign removes a player while the others play on', async () => {
    const { clients, views } = await fillRoom(4)
    const green = byTurn(clients, views, 'g')
    green.send({ t: 'mp.resign' }) // not green's turn: allowed, resigning is always possible
    const after = await clients[0].state((r) => r.actions.length === 1)
    expect(after.result).toBeUndefined()
    expect(after.actions[0]).toEqual({ resign: true, player: 'g' })
    green.send({ t: 'mp.resign' }); await green.error('out')
  })

  it('the last player standing wins and the room reports the result', async () => {
    const { clients, views } = await fillRoom(3)
    byTurn(clients, views, 'b').send({ t: 'mp.resign' })
    byTurn(clients, views, 'y').send({ t: 'mp.resign' })
    const done = await clients[0].state((r) => r.phase === 'over')
    expect(done.result).toEqual({ winner: 'r', reason: 'last player standing' })
  })

  it('a player who runs out of time is out', async () => {
    const { clients, views } = await fillRoom(3)
    clock += 61_000
    await hub.tick()
    const after = await clients[0].state((r) => r.actions.length === 1)
    expect(after.actions[0]).toEqual({ resign: true, player: 'r' })
    expect(after.turnLeftMs).toBeGreaterThan(50_000)
    void views
  })

  it('a player who disconnects and does not return is out after the grace period; reconnecting in time keeps the seat', async () => {
    const { clients, views } = await fillRoom(3)
    const blue = byTurn(clients, views, 'b'), blueIdx = clients.indexOf(blue)
    blue.ws.close()
    const gone = await clients[0].state((r) => r.seats.some((s) => !s.online))
    expect(gone.seats.find((s) => s.color === 'b')!.online).toBe(false)
    const back = await Client.connect(U[blueIdx])
    expect((await back.state((r) => r.phase === 'playing')).you).toBe('b')
    await clients[0].state((r) => r.seats.every((s) => s.online))
    back.ws.close()
    await clients[0].state((r) => r.seats.some((s) => !s.online))
    clock += 11_000
    await hub.tick()
    const after = await clients[0].state((r) => r.actions.some((a) => 'resign' in a))
    expect(after.actions.find((a) => 'resign' in a)).toEqual({ resign: true, player: 'b' })
  })

  it('closes a lobby when the host leaves, and lets a guest leave without closing it', async () => {
    const [a, b, c] = await Promise.all(U.slice(0, 3).map(Client.connect))
    a.send({ t: 'mp.create', size: 4, classic: true })
    const { code } = await a.state()
    b.send({ t: 'mp.join', code }); c.send({ t: 'mp.join', code })
    await a.state((r) => r.seats.length === 3)
    b.send({ t: 'mp.leave' })
    expect((await a.state((r) => r.seats.length === 2)).phase).toBe('lobby')
    a.send({ t: 'mp.leave' })
    expect((await c.next('mp.closed')).reason).toBe('host_left')
    c.send({ t: 'mp.join', code }); await c.error('room_not_found')
  })

  it('refuses a full room, bad sizes, and being in two things at once', async () => {
    const { clients, lobby } = await fillRoom(3)
    const extra = await Client.connect(U[4])
    extra.send({ t: 'mp.join', code: lobby.code }); await extra.error('room_not_found')
    extra.send({ t: 'mp.create', size: 5, classic: true }); await extra.error('bad_request')
    clients[0].send({ t: 'mp.create', size: 3, classic: true }); await clients[0].error('already_active')
    clients[0].send({ t: 'queue', mode: 'casual', classic: true, tc: '5+3' }); await clients[0].error('already_active')
    extra.send({ t: 'room.create', classic: true, tc: '5+3' }); await extra.next('room')
    extra.send({ t: 'mp.create', size: 3, classic: true }); await extra.error('already_active')
  })

  it('forgets a finished room once everyone in it has gone, but not while someone is still looking at the result', async () => {
    const { clients, views } = await fillRoom(3)
    byTurn(clients, views, 'b').send({ t: 'mp.resign' })
    byTurn(clients, views, 'y').send({ t: 'mp.resign' })
    await clients[0].state((r) => r.phase === 'over')
    const rooms = async () => ((await (await fetch(`http://localhost:${port}/health`)).json()) as any).rooms
    clients[1].ws.terminate(); clients[2].ws.terminate()
    await new Promise((r) => setTimeout(r, 100))
    clock += 60_000; await hub.tick()
    expect(await rooms()).toBe(1) // the winner is still on the result screen
    clients[0].ws.terminate()
    await new Promise((r) => setTimeout(r, 100))
    clock += 11_000; await hub.tick() // past the grace period
    expect(await rooms()).toBe(0)
  })

  it('closes unfilled rooms after a while and reports rooms in /health', async () => {
    const a = await Client.connect(U[0])
    a.send({ t: 'mp.create', size: 3, classic: true }); await a.state()
    expect(((await (await fetch(`http://localhost:${port}/health`)).json()) as any).rooms).toBe(1)
    clock += 601_000
    await hub.tick()
    expect((await a.next('mp.closed')).reason).toBe('expired')
  })
})
