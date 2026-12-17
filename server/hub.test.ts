import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { classicArmy } from '../src/army/rules'
import { snapshot } from '../src/engine/notchess'
import type { Db } from './db'
import { createHub } from './hub'

const pg = new PGlite()
const db: Db = {
  query: async (s, p) => (await pg.query(s, p as unknown[])).rows as never,
  tx: (fn) => pg.transaction((t) => fn(async (s, p) => (await t.query(s, p as unknown[])).rows as never)),
}
const [A, B, C, D] = ['a', 'b', 'c', 'd'].map((x) => `00000000-0000-0000-0000-00000000000${x}`)
let clock = 1_000_000, hub: ReturnType<typeof createHub>, port = 0, open: Client[] = []
const armyIds: Record<string, string> = {}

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
  close() { this.ws.close() }
  async next(t: string, pred: (m: any) => boolean = () => true) {
    const end = Date.now() + 3000
    for (;;) {
      const i = this.inbox.findIndex((m) => m.t === t && pred(m))
      if (i >= 0) return this.inbox.splice(i, 1)[0]
      if (Date.now() > end) throw new Error(`timeout waiting for ${t}; inbox: ${JSON.stringify(this.inbox)}`)
      await new Promise<void>((r) => { this.wake = r; setTimeout(r, 50) })
    }
  }
  error = (code: string) => this.next('error', (m) => m.code === code)
}

async function boot(extra: Partial<Parameters<typeof createHub>[0]> = {}) {
  hub = createHub({
    ...extra, db, now: () => clock, graceMs: 10_000, random: () => 0, noTimers: true,
    verify: async (t) => (/^0{8}-/.test(t) ? { id: t } : null),
  })
  port = await hub.listen(0)
  await waitForReady(port)
}
async function waitForReady(port: number) {
  const end = Date.now() + 3000
  while (Date.now() < end) {
    if ((await fetch(`http://localhost:${port}/health`)).ok) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('server did not become ready')
}
const tokenOf = (c: string) => c

async function pair(opts: { classic?: boolean; tc?: string; mode?: string; ids?: [string?, string?] } = {}) {
  const a = await Client.connect(A), b = await Client.connect(B)
  const base = { t: 'queue', mode: opts.mode ?? 'casual', classic: opts.classic ?? true, tc: opts.tc ?? '5+3' }
  a.send({ ...base, armyId: opts.ids?.[0] }); await a.next('queued')
  b.send({ ...base, armyId: opts.ids?.[1] })
  return { a, b, sa: await a.next('state'), sb: await b.next('state') }
}
const play = async (who: Client, others: Client[], ply: number, from: string, to: string) => {
  who.send({ t: 'move', ply, action: { from, to } })
  const s = await who.next('state', (m) => m.match.actions.length === ply + 1)
  for (const o of others) await o.next('state', (m) => m.match.actions.length === ply + 1)
  return s.match
}

beforeAll(async () => {
  await pg.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;`)
  for (const f of ['20261208000000_accounts_collection', '20261209000000_armies', '20261210000000_matches', '20261211000000_economy', '20261211000000_hardening', '20261212000000_competitive', '20261213000000_ranked_experience', '20261214000000_sacreficer', '20261215000000_arcane_machine', '20261216000000_arcane_fragment_price', '20261217000000_bomber', '20261218000000_legendary_horses', '20261219000000_legendary_horse_artwork', '20261220000000_notpawn_pass', '20261221000000_notpawn_pass_themes', '20261222000000_piece_skins'])
    await pg.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
  for (const [id, n] of [[A, 'alice'], [B, 'bob'], [C, 'carol'], [D, 'dave']])
    await pg.exec(`insert into auth.users values ('${id}', '{"username":"${n}"}')`)
  for (const id of [A, B]) await pg.exec(`insert into player_pieces (player_id, piece_id, quantity, acquisition_source) select '${id}', id, 1, 'test' from pieces where is_special`)
  const slots = classicArmy(); slots[0] = 'sacreficer'; slots[3] = 'dragon'; slots[5] = 'wizard'
  for (const [name, owner] of [['A', A], ['B', B], ['C', C]]) {  // C owns no specials; rows are inserted directly
    armyIds[name] = ((await pg.query<{ id: string }>(`insert into armies (user_id, name) values ($1, 'x') returning id`, [owner])).rows[0]).id
    await pg.query(`insert into army_slots select $1, pos::int - 1, pid from unnest($2::text[]) with ordinality s(pid, pos)`, [armyIds[name], slots])
  }
  const whiteSlots = classicArmy(), bomberSlots = classicArmy()
  bomberSlots[13] = 'bomber'
  for (const [name, owner, army] of [['Classic', A, whiteSlots], ['Bomber', B, bomberSlots]] as const) {
    armyIds[name] = ((await pg.query<{ id: string }>(`insert into armies (user_id, name) values ($1, 'x') returning id`, [owner])).rows[0]).id
    await pg.query(`insert into army_slots select $1, pos::int - 1, pid from unnest($2::text[]) with ordinality s(pid, pos)`, [armyIds[name], army])
  }
  const iceSlots = classicArmy()
  iceSlots[1] = 'iceHorse'
  armyIds.Ice = ((await pg.query<{ id: string }>(`insert into armies (user_id, name) values ($1, 'Ice') returning id`, [A])).rows[0]).id
  await pg.query(`insert into army_slots select $1, pos::int - 1, pid from unnest($2::text[]) with ordinality s(pid, pos)`, [armyIds.Ice, iceSlots])
}, 60_000)
beforeEach(async () => {
  clock = 1_000_000
  await pg.exec(`update matches set status = 'finished', mode = 'casual', result_reason = 'test' where status = 'active'`)
  await boot()
})
afterEach(async () => { open.forEach((c) => c.ws.terminate()); open = []; await hub.close() })

describe('matches', () => {
  it('serves health as not ready while active matches are restoring', async () => {
    await hub.close()
    let release!: () => void
    let started!: () => void
    const restoreGate = new Promise<void>((resolve) => { release = resolve })
    const restoreStarted = new Promise<void>((resolve) => { started = resolve })
    const delayedDb: Db = {
      query: async <T>(sql: string, params?: unknown[]) => {
        if (sql === `select * from matches where status = 'active'`) {
          started()
          await restoreGate
        }
        return db.query<T>(sql, params)
      },
      tx: (fn) => db.tx(fn),
    }
    hub = createHub({
      db: delayedDb, now: () => clock, graceMs: 10_000, random: () => 0, noTimers: true,
      verify: async (t) => (/^0{8}-/.test(t) ? { id: t } : null),
    })
    port = await hub.listen(0)
    await restoreStarted

    const startingHealth = await fetch(`http://localhost:${port}/health`)
    expect(startingHealth.status).toBe(503)
    expect(await startingHealth.json()).toMatchObject({ ok: false })

    release()
    await waitForReady(port)
    expect((await fetch(`http://localhost:${port}/health`)).status).toBe(200)
  })

  it('reconciles finished ranked games missing rating history on server startup', async () => {
    const id = (await pg.query<{ id: string }>(`insert into matches
      (mode, classic, time_control, setup, white_ms, black_ms, turn_started_ms, status, winner, result_reason, finished_at)
      values ('ranked', true, '5+3', '{}', 1000, 1000, 0, 'finished', 'w', 'checkmate', now())
      returning id`)).rows[0].id
    await pg.query(`insert into match_players values ($1, 'w', $2, '[]'), ($1, 'b', $3, '[]')`, [id, C, D])
    await pg.query(`insert into match_moves select $1, n, '{}', 'x' from generate_series(0, 3) n`, [id])

    await hub.close()
    await boot()

    let rows: unknown[] = []
    for (let attempt = 0; attempt < 100; attempt++) {
      rows = (await pg.query(`select player_id from rating_history where match_id = $1`, [id])).rows
      if (rows.length === 2) break
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    expect(rows).toHaveLength(2)
  })

  it('plays a full game between two accounts and stores it', async () => {
    const { a, b, sa, sb } = await pair({ mode: 'ranked' })
    expect([sa.match.you, sb.match.you, sa.match.mode]).toEqual(['w', 'b', 'ranked'])
    expect(sa.match.players.map((p: any) => p.name)).toEqual(['alice', 'bob'])
    await play(a, [b], 0, 'f2', 'f3'); await play(b, [a], 1, 'e7', 'e5')
    await play(a, [b], 2, 'g2', 'g4')
    const end = (await play(b, [a], 3, 'd8', 'h4')).result
    expect(end).toEqual({ winner: 'b', reason: 'checkmate' })
    const row = (await db.query<any>(`select status, winner, result_reason, mode from matches order by created_at desc limit 1`))[0]
    expect(row).toMatchObject({ status: 'finished', winner: 'b', result_reason: 'checkmate', mode: 'ranked' })
    expect((await db.query(`select 1 from match_moves`)).length).toBeGreaterThanOrEqual(4)
    const ratings = await db.query<any>(`select player_id, rating, wins, losses from ratings where player_id in ($1, $2) order by player_id`, [A, B])
    expect(ratings).toEqual([
      { player_id: A, rating: 984, wins: 0, losses: 1 },
      { player_id: B, rating: 1016, wins: 1, losses: 0 },
    ])
    const xp = await db.query<any>(`select id, level, experience from profiles where id in ($1, $2) order by id`, [A, B])
    expect(xp).toEqual([
      { id: A, level: 1, experience: 10 },
      { id: B, level: 1, experience: 50 },
    ])
    a.send({ t: 'move', ply: 4, action: { from: 'a2', to: 'a3' } }); await a.error('no_match')
  })

  it('sends each player’s equipped visuals to both clients and freezes them for the match', async () => {
    await db.query(`insert into player_cosmetics (player_id, cosmetic_id, source)
      values ($1, 'royal_amethyst', 'test'), ($2, 'ember_forge', 'test')`, [A, B])
    await db.query(`insert into player_equipped_skins (player_id, target_piece, cosmetic_id)
      values ($1, 'q', 'royal_amethyst'), ($2, '*', 'ember_forge')`, [A, B])
    const { a, b, sa, sb } = await pair()
    const alice = sa.match.players.find((p: any) => p.name === 'alice')!
    const bob = sa.match.players.find((p: any) => p.name === 'bob')!
    expect(alice.visuals.q).toMatchObject({ id: 'royal_amethyst', name: 'Royal Amethyst', imageUrl: null })
    expect(bob.visuals['*']).toMatchObject({ id: 'ember_forge', name: 'Ember Forge', imageUrl: null })
    expect(sb.match.players.map((p: any) => p.visuals)).toEqual(sa.match.players.map((p: any) => p.visuals))

    await db.query(`update player_equipped_skins set cosmetic_id = 'frostbound' where player_id = $1`, [A])
    const next = await play(a, [b], 0, 'e2', 'e4')
    expect(next.players.find((p: any) => p.name === 'alice')!.visuals.q.id).toBe('royal_amethyst')
  })

  it('validates a Bomber capture and relays the same resulting actions to both clients', async () => {
    const { a, b } = await pair({ classic: false, ids: [armyIds.Classic, armyIds.Bomber] })
    await play(a, [b], 0, 'e2', 'e4')
    await play(b, [a], 1, 'f7', 'f5')

    a.send({ t: 'move', ply: 2, action: { from: 'e4', to: 'f5' } })
    const [white, black] = await Promise.all([
      a.next('state', (m) => m.match.actions.length === 3),
      b.next('state', (m) => m.match.actions.length === 3),
    ])
    expect(white.match.actions).toEqual(black.match.actions)
    const whiteBoard = snapshot(white.match.actions, white.match.setup)
    const blackBoard = snapshot(black.match.actions, black.match.setup)
    expect(whiteBoard.pieces).toEqual(blackBoard.pieces)
    expect(whiteBoard.pieces.some((p) => p.square === 'f5')).toBe(false)
    expect(whiteBoard.captured).toEqual({ w: ['p'], b: ['p'] })
  })

  it('synchronizes Ice Horse trail effects to both multiplayer clients', async () => {
    const { a, b } = await pair({ classic: false, ids: [armyIds.Ice, armyIds.Bomber] })
    a.send({ t: 'move', ply: 0, action: { from: 'b1', to: 'c3' } })
    const [white, black] = await Promise.all([
      a.next('state', (m) => m.match.actions.length === 1),
      b.next('state', (m) => m.match.actions.length === 1),
    ])
    const whiteState = snapshot(white.match.actions, white.match.setup)
    const blackState = snapshot(black.match.actions, black.match.setup)
    expect(black.match.actions).toEqual(white.match.actions)
    expect(blackState.effects).toEqual(whiteState.effects)
    expect(whiteState.effects).toContainEqual(expect.objectContaining({ type: 'iceTrail', squares: ['b2', 'b3'] }))
  })

  it('handles the queue: cancel, double entry, self-match, separate modes', async () => {
    const a = await Client.connect(A), a2 = await Client.connect(A), b = await Client.connect(B)
    const q = { t: 'queue', mode: 'casual', classic: true, tc: '5+3' }
    a.send(q); await a.next('queued')
    a2.send(q); await a2.error('already_active')
    a.send({ t: 'cancel' }); await a.next('cancelled')
    b.send({ ...q, mode: 'ranked' }); await b.next('queued')
    a.send(q); await a.next('queued')               // casual and ranked never pair
    a.close(); await new Promise((r) => setTimeout(r, 100))
    const c = await Client.connect(C)
    c.send(q); await c.next('queued')               // A's dead queue entry is gone
    expect((await (await fetch(`http://localhost:${port}/health`)).json())).toMatchObject({ ok: true, queued: 2 })
  })

  it('runs private rooms', async () => {
    const a = await Client.connect(A), b = await Client.connect(B), c = await Client.connect(C)
    a.send({ t: 'room.create', classic: true, tc: '10+5' })
    const { code } = await a.next('room')
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    b.send({ t: 'room.join', code: 'ZZZZZZ' }); await b.error('room_not_found')
    a.send({ t: 'room.join', code }); await a.error('own_room')
    b.send({ t: 'room.join', code: code.toLowerCase() })
    const s = await b.next('state')
    expect([s.match.mode, s.match.tc]).toEqual(['friend', '10+5'])
    await a.next('state')
    c.send({ t: 'room.join', code }); await c.error('room_not_found')
  })

  it('rejects bad, out-of-turn, stale and unauthorized actions', async () => {
    const { a, b } = await pair()
    b.send({ t: 'move', ply: 0, action: { from: 'e7', to: 'e5' } }); await b.error('not_your_turn')
    a.send({ t: 'move', ply: 0, action: { from: 'e2', to: 'e5' } }); await a.error('illegal')
    a.send({ t: 'move', ply: 0, action: { from: 'e2', to: 'e4', promotion: 'k' } }); await a.error('bad_action')
    a.send({ t: 'move', ply: 3, action: { from: 'e2', to: 'e4' } }); await a.error('stale')
    a.send({ t: 'move', ply: 0, action: 'nonsense' }); await a.error('bad_action')
    const raw = new Client(new WebSocket(`ws://localhost:${port}`)); await new Promise((r) => raw.ws.once('open', r))
    raw.send({ t: 'move', ply: 0, action: { from: 'e2', to: 'e4' } }); await raw.error('unauthenticated')
    const c = await Client.connect(C)
    c.send({ t: 'move', ply: 0, action: { from: 'e2', to: 'e4' } }); await c.error('no_match')
    const bad = new Client(new WebSocket(`ws://localhost:${port}`)); await new Promise((r) => bad.ws.once('open', r))
    bad.send({ t: 'auth', token: 'garbage' }); await bad.error('unauthenticated')
  })

  it('validates armies on the server and applies abilities', async () => {
    const c = await Client.connect(C), d = await Client.connect(D), stranger = await Client.connect(B)
    const q = { t: 'queue', mode: 'casual', classic: false, tc: '5+3' }
    c.send({ ...q, armyId: armyIds.C }); await c.error('army_invalid')          // owns no Wizard or Dragon
    d.send({ ...q, armyId: 'not-a-uuid' }); await d.error('army_invalid')
    stranger.send({ ...q, armyId: armyIds.A }); await stranger.error('army_invalid') // someone else's army
    const { a, b, sa } = await pair({ classic: false, ids: [armyIds.A, armyIds.B] })
    expect(sa.match.players[0].army[3]).toBe('dragon')
    expect(Object.values(sa.match.setup.specials)).toContain('wizard')
    for (const action of [{ from: 'f1', picks: ['e1', 'e2'] }, { from: 'a1', picks: ['a2', 'a3'] }, { from: 'f1', picks: ['a2', 'a4'] }]) {
      a.send({ t: 'move', ply: 0, action }); await a.error('illegal')
    }
    a.send({ t: 'move', ply: 0, action: { from: 'f1', picks: ['a2', 'a3'] } })
    const s = await b.next('state', (m) => m.match.actions.length === 1)
    expect(s.match.actions[0].picks).toEqual(['a2', 'a3'])
  })

  it('validates Stone Wall castling on the server and synchronizes the effect', async () => {
    const { a, b } = await pair({ classic: false, ids: [armyIds.A, armyIds.B] })
    a.send({ t: 'move', ply: 0, action: { from: 'a1', sacrifices: ['a2'], target: 'a7' } })
    await a.error('bad_action')
    for (const [ply, from, to] of [
      [0, 'b1', 'a3'], [1, 'b8', 'a6'], [2, 'd2', 'd3'], [3, 'h7', 'h6'],
      [4, 'c1', 'd2'], [5, 'h6', 'h5'], [6, 'd1', 'e3'], [7, 'g7', 'g6'],
    ] as const) {
      const current = ply % 2 === 0 ? a : b
      const rival = ply % 2 === 0 ? b : a
      current.send({ t: 'move', ply, action: { from, to } })
      await current.next('state', (m) => m.match.actions.length === ply + 1)
      await rival.next('state', (m) => m.match.actions.length === ply + 1)
    }
    const stoneWall = { from: 'e1', to: 'c1', rook: 'a1', stoneWall: true as const }
    a.send({ t: 'move', ply: 8, action: stoneWall })
    const [white, black] = await Promise.all([
      a.next('state', (m) => m.match.actions.length === 9),
      b.next('state', (m) => m.match.actions.length === 9),
    ])
    expect(white.match.actions[8]).toEqual(stoneWall)
    expect(black.match.actions[8]).toEqual(stoneWall)
    expect(snapshot(white.match.actions, white.match.setup).effects).toEqual([
      expect.objectContaining({ type: 'stoneWall', owner: 'w', turns: 3 }),
    ])
  })

  it('keeps authoritative clocks with increment, flagging and no client input', async () => {
    const { a, b } = await pair()
    clock += 10_000
    const m1 = await play(a, [b], 0, 'e2', 'e4')
    expect([m1.clock.w, m1.clock.b, m1.clock.running]).toEqual([293_000, 300_000, 'b'])
    clock += 5_000
    const m2 = await play(b, [a], 1, 'e7', 'e5')
    expect([m2.clock.w, m2.clock.b]).toEqual([293_000, 298_000])
    clock += 400_000
    await hub.tick()
    const end = (await a.next('state', (m) => m.match.result)).match
    expect(end.result).toEqual({ winner: 'b', reason: 'timeout' })
  })

  it('flags a late move without waiting for the timer', async () => {
    const { a } = await pair()
    clock += 301_000
    a.send({ t: 'move', ply: 0, action: { from: 'e2', to: 'e4' } }); await a.error('timeout')
    expect((await a.next('state', (m) => m.match.result)).match.result.reason).toBe('timeout')
  })

  it('lets a player reconnect within the grace period, then applies abandonment', async () => {
    const { a, b } = await pair()
    await play(a, [b], 0, 'e2', 'e4')
    a.close()
    const gone = await b.next('state', (m) => !m.match.players[0].online)
    clock += 5_000; await hub.tick()
    const back = await Client.connect(A)
    const s = await back.next('state')
    expect(s.match.actions.length).toBe(1)
    expect(s.match.clock.b).toBe(300_000 - 5_000)  // the clock kept running, never reset
    await b.next('state', (m) => m.match.players[0].online)
    expect(gone.match.result).toBeUndefined()
    await play(b, [back], 1, 'e7', 'e5')
    back.close(); await b.next('state', (m) => !m.match.players[0].online)
    clock += 11_000; await hub.tick()
    expect((await b.next('state', (m) => m.match.result)).match.result).toEqual({ winner: 'b', reason: 'abandonment' })
  })

  it('handles resignation and draw offers', async () => {
    let { a, b } = await pair()
    a.send({ t: 'draw.accept' }); await a.error('no_offer')
    a.send({ t: 'draw.offer' })
    expect((await b.next('state', (m) => m.match.drawOffer)).match.drawOffer).toBe('w')
    a.send({ t: 'draw.accept' }); await a.error('no_offer')                         // cannot accept own offer
    b.send({ t: 'draw.accept' })
    expect((await a.next('state', (m) => m.match.result)).match.result).toEqual({ winner: null, reason: 'agreement' })
    for (const c of open) c.ws.terminate()
    ;({ a, b } = await pair())
    a.send({ t: 'draw.offer' }); await b.next('state', (m) => m.match.drawOffer)
    b.send({ t: 'draw.decline' }); await a.next('state', (m) => !m.match.drawOffer)
    b.send({ t: 'resign' })
    expect((await a.next('state', (m) => m.match.result)).match.result).toEqual({ winner: 'w', reason: 'resignation' })
  })

  it('survives a server restart', async () => {
    const { a, b } = await pair()
    await play(a, [b], 0, 'e2', 'e4'); await play(b, [a], 1, 'e7', 'e5')
    await hub.close(); open.forEach((c) => c.ws.terminate()); open = []
    await boot()
    const a2 = await Client.connect(A), b2 = await Client.connect(B)
    const s = await a2.next('state', (m) => m.match.actions.length === 2)
    expect([s.match.you, s.match.clock.w, s.match.clock.running]).toEqual(['w', 300_000 - 0 + 3_000 - 0, 'w'])
    await play(a2, [b2], 2, 'g1', 'f3')
  })

  it('accepts exactly one of several simultaneous requests', async () => {
    const { a, b } = await pair()
    a.send({ t: 'move', ply: 0, action: { from: 'e2', to: 'e4' } })
    a.send({ t: 'move', ply: 0, action: { from: 'd2', to: 'd4' } })
    b.send({ t: 'move', ply: 0, action: { from: 'e7', to: 'e5' } })
    await a.error('stale')
    expect(['stale', 'not_your_turn']).toContain((await b.next('error')).code)  // which one depends on arrival order
    const s = await b.next('state', (m) => m.match.actions.length === 1)
    expect(s.match.actions[0]).toEqual({ from: 'e2', to: 'e4' })
    expect((await db.query<any>(`select count(*)::int n from match_moves where match_id = $1`, [s.match.id]))[0].n).toBe(1)
  })

  it('applies row level security to match tables', async () => {
    const { sa } = await pair()
    const as = async (uid: string, sql: string) => { await pg.exec(`set role authenticated; set test.uid = '${uid}'`); try { return (await pg.query(sql)).rows } finally { await pg.exec('reset role') } }
    expect((await as(A, `select id from matches where id = '${sa.match.id}'`)).length).toBe(1)
    expect((await as(C, `select * from matches where id = '${sa.match.id}'`)).length).toBe(0)
    expect((await as(C, `select * from match_players where match_id = '${sa.match.id}'`)).length).toBe(0)
    for (const sql of [`update matches set winner = 'w'`, `insert into match_moves values ('${sa.match.id}', 9, '{}', 'x')`, `delete from match_players`])
      await expect(as(A, sql)).rejects.toThrow('permission denied')
  })

  it('protects the socket layer', async () => {
    const raw = async () => { const c = new Client(new WebSocket(`ws://localhost:${port}`)); await new Promise((r) => c.ws.once('open', r)); open.push(c); return c }
    const a = await raw()
    a.ws.send('null'); await a.error('bad_request')
    a.ws.send('{"t":5}'); await a.error('bad_request')
    a.ws.send('[1,2]'); await a.error('bad_request')
    for (let i = 0; i < 5; i++) await Client.connect(A)
    const sixth = new Client(new WebSocket(`ws://localhost:${port}`)); await new Promise((r) => sixth.ws.once('open', r))
    sixth.send({ t: 'auth', token: A }); await sixth.error('too_many_connections')
    await hub.close(); await boot({ maxPerSecond: 5 })
    const flood = await raw()
    for (let i = 0; i < 20; i++) flood.ws.send('{}')
    await flood.error('rate_limited')
    await new Promise((r) => flood.ws.once('close', r))
    await hub.close(); await boot({ authTimeoutMs: 100 })
    const idle = await raw()
    await new Promise((r) => idle.ws.once('close', r))  // never authenticated, so it is dropped
  })
})
