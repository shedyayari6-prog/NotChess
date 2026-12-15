import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const db = new PGlite()
const u = (n: number) => `00000000-0000-0000-0000-${n.toString(16).padStart(12, '0')}`
async function as(uid: string, sql: string) {
  await db.exec(`set role authenticated; set test.uid = '${uid}'`)
  try { return await db.query<any>(sql) } finally { await db.exec('reset role') }
}
const rpc = async (uid: string, sql: string) => (await as(uid, `select ${sql} as r`)).rows[0].r
const rows = async <T = any>(sql: string) => (await db.query<T>(sql)).rows
const rating = async (n: number) => Number((await rows(`select rating from ratings where player_id = '${u(n)}'`))[0]?.rating ?? 1000)
const setRating = (n: number, r: number) => db.exec(`insert into ratings (player_id, rating, peak) values ('${u(n)}', ${r}, ${r}) on conflict (player_id) do update set rating = ${r}, peak = ${r}`)
let seq = 100
async function mk(o: { w: number; b: number; winner: 'w' | 'b' | null; mode?: string; reason?: string; plies?: number; status?: string }) {
  const id = `30000000-0000-0000-0000-${(seq++).toString().padStart(12, '0')}`, fin = (o.status ?? 'finished') === 'finished'
  await db.exec(`insert into matches (id, mode, classic, time_control, setup, white_ms, black_ms, turn_started_ms, status, winner, result_reason, finished_at)
    values ('${id}', '${o.mode ?? 'ranked'}', true, '5+3', '{}', 1, 1, 0, '${o.status ?? 'finished'}', ${o.winner ? `'${o.winner}'` : 'null'}, ${fin ? `'${o.reason ?? 'checkmate'}'` : 'null'}, ${fin ? 'now()' : 'null'});
    insert into match_players values ('${id}', 'w', '${u(o.w)}', '[]'), ('${id}', 'b', '${u(o.b)}', '[]');
    insert into match_moves select '${id}', g, '{}', 'x' from generate_series(1, ${o.plies ?? 8}) g`)
  return id
}
const settle = (id: string) => db.exec(`select public.process_ranked('${id}')`)
const play = async (o: Parameters<typeof mk>[0]) => { const id = await mk(o); await settle(id); return id }

beforeAll(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;`)
  for (const f of ['20261208000000_accounts_collection', '20261209000000_armies', '20261210000000_matches', '20261211000000_economy', '20261212000000_competitive', '20261213000000_ranked_experience', '20261214000000_sacreficer', '20261215000000_arcane_machine', '20261216000000_arcane_fragment_price', '20261220000000_notpawn_pass', '20261221000000_notpawn_pass_themes', '20261222000000_piece_skins'])
    await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
  await db.exec(`insert into auth.users select ('00000000-0000-0000-0000-' || lpad(to_hex(n), 12, '0'))::uuid, jsonb_build_object('username', 'user' || n) from generate_series(1, 20) n`)
}, 60_000)

describe('rating maths', () => {
  it('computes Elo deltas for wins, losses and draws', async () => {
    const d = async (a: number, b: number, s: number) => Number((await rows(`select public.elo_delta(${a}, ${b}, ${s}) d`))[0].d)
    expect([await d(1000, 1000, 1), await d(1000, 1000, 0), await d(1000, 1000, 0.5)]).toEqual([16, -16, 0])
    expect([await d(1000, 1400, 1), await d(1400, 1000, 1), await d(1000, 1400, 0.5), await d(1400, 1000, 0.5)]).toEqual([29, 3, 13, -13])
    expect(await d(2100, 2100, 1)).toBe(12)    // K drops to 24 from 2000
  })
  it('maps ratings to ranks and divisions with progress to the next step', async () => {
    const r = async (n: number) => (await rows(`select public.rank_of(${n}) r`))[0].r
    expect(await r(0)).toMatchObject({ tier: 'Bronze', division: 'III', next: 800 })
    expect(await r(1000)).toMatchObject({ tier: 'Silver', division: 'III', min: 1000, next: 1075, nextName: 'Silver II' })
    expect(await r(1074)).toMatchObject({ tier: 'Silver', division: 'III' })
    expect(await r(1075)).toMatchObject({ tier: 'Silver', division: 'II' })
    expect(await r(1999)).toMatchObject({ tier: 'Diamond', division: 'I', next: 2000, nextName: 'Master' })
    expect(await r(5000)).toMatchObject({ tier: 'Master', next: null })
  })
})

describe('ranked processing', () => {
  it('rates a win and a loss once, server side', async () => {
    const id = await mk({ w: 1, b: 2, winner: 'w' })
    await settle(id); await settle(id)                       // duplicate processing changes nothing
    expect([await rating(1), await rating(2)]).toEqual([1016, 984])
    expect((await rows(`select * from rating_history where match_id = '${id}'`)).length).toBe(2)
    expect(await rows(`select wins, losses, draws, peak from ratings where player_id = '${u(1)}'`)).toEqual([{ wins: 1, losses: 0, draws: 0, peak: 1016 }])
    expect(await rows(`select level, experience from profiles where id = '${u(1)}'`)).toEqual([{ level: 1, experience: 50 }])
    expect(await rows(`select level, experience from profiles where id = '${u(2)}'`)).toEqual([{ level: 1, experience: 10 }])
    await play({ w: 1, b: 2, winner: 'w' })
    expect(await rows(`select level, experience from profiles where id = '${u(1)}'`)).toEqual([{ level: 2, experience: 100 }])
    expect(await rows(`select level, experience from profiles where id = '${u(2)}'`)).toEqual([{ level: 1, experience: 20 }])
  })
  it('handles draws and keeps the peak after a loss', async () => {
    await setRating(3, 1400); await setRating(4, 1000)
    await play({ w: 3, b: 4, winner: null, reason: 'stalemate' })
    expect([await rating(3), await rating(4)]).toEqual([1387, 1013])
    await play({ w: 3, b: 4, winner: 'b' })
    expect((await rows(`select peak, losses, draws from ratings where player_id = '${u(3)}'`))[0]).toMatchObject({ peak: 1400, losses: 1, draws: 1 })
  })
  it('ignores casual, friend, tournament, unfinished and unknown matches', async () => {
    await setRating(5, 1000); await setRating(6, 1000)
    for (const mode of ['casual', 'friend', 'tournament']) await play({ w: 5, b: 6, winner: 'w', mode })
    await play({ w: 5, b: 6, winner: null, status: 'active' })
    await db.exec(`select public.process_ranked(gen_random_uuid())`)
    expect([await rating(5), await rating(6)]).toEqual([1000, 1000])
    expect((await rows(`select 1 from rating_history where player_id = '${u(5)}'`)).length).toBe(0)
  })
  it('leaves very short draws by agreement unrated', async () => {
    await play({ w: 5, b: 6, winner: null, reason: 'agreement', plies: 2 })
    expect(await rating(5)).toBe(1000)
  })
  it('stops rating repeated pairings after three games in 24 hours', async () => {
    await setRating(7, 1000); await setRating(8, 1000)
    for (let i = 0; i < 3; i++) await play({ w: 7, b: 8, winner: 'w' })
    const before = [await rating(7), await rating(8)]
    await play({ w: 7, b: 8, winner: 'w' })
    expect([await rating(7), await rating(8)]).toEqual(before)
    const last = (await rows(`select delta from rating_history where player_id = '${u(7)}' order by created_at desc, id limit 4`))
    expect(last.filter((h) => h.delta === 0).length).toBe(1)
  })
  it('never lets a rating go below zero', async () => {
    await setRating(9, 0); await setRating(10, 0)
    await play({ w: 9, b: 10, winner: 'w' })
    expect([await rating(9), await rating(10)]).toEqual([16, 0])
    expect((await rows(`select delta from rating_history where player_id = '${u(10)}'`))[0].delta).toBe(0)
  })
  it('keeps history immutable and private', async () => {
    await expect(db.exec(`update rating_history set delta = 99`)).rejects.toThrow('cannot be changed')
    expect((await as(u(1), `select * from rating_history`)).rows.every((r) => r.player_id === u(1))).toBe(true)
  })
})

describe('unauthorised competitive operations', () => {
  it('rejects direct writes and server-only functions from clients', async () => {
    const id = await mk({ w: 11, b: 12, winner: 'w' })
    for (const sql of [`update ratings set rating = 9999`, `insert into ratings (player_id, rating) values ('${u(11)}', 5000)`, `delete from ratings`,
      `insert into rating_history (player_id, match_id, old_rating, new_rating, delta, opponent_id, opponent_rating, result) values ('${u(11)}', '${id}', 1, 2, 1, '${u(12)}', 1, 'win')`,
      `update season_ratings set rating = 9999`, `update seasons set status = 'settled'`, `update tournaments set status = 'finished'`, `update tournament_matches set winner_id = '${u(11)}'`,
      `insert into tournament_players (tournament_id, player_id) values (gen_random_uuid(), '${u(11)}')`, `select * from tournament_matches`,
      `select public.process_ranked('${id}')`, `select public.record_tournament_result('${id}')`, `select public.rollover_seasons()`,
      `select public.tournament_tick()`, `select public.start_tournament(gen_random_uuid())`, `select public.rating_of('${u(11)}')`, `select public._season_apply(1, '${u(11)}', 1000, 500, 1)`])
      await expect(as(u(11), sql)).rejects.toThrow('permission denied')
    await expect(db.exec(`set role anon; select public.leaderboard('global', 5, 0)`)).rejects.toThrow('permission denied')
    await db.exec('reset role')
    expect(await rating(11)).toBe(1000)
  })
  it('reads another player rating only through the leaderboard', async () => {
    expect((await as(u(2), `select * from ratings`)).rows.every((r) => r.player_id === u(2))).toBe(true)
  })
})

describe('leaderboards', () => {
  beforeAll(async () => {
    await db.exec(`delete from season_ratings; delete from ratings`)
    const data: [number, number, number][] = [[1, 1500, 5], [2, 1500, 9], [3, 1800, 2], [4, 1200, 20], [5, 1100, 1], [6, 1700, 3], [7, 1500, 9]]
    for (const [n, r, w] of data) await db.exec(`insert into ratings (player_id, rating, peak, wins) values ('${u(n)}', ${r}, ${r}, ${w})`)
  })
  it('orders by rating, then wins, with shared positions for exact ties', async () => {
    const t = (await as(u(1), `select * from public.leaderboard('global', 50, 0)`)).rows
    expect(t.map((r) => r.player_id)).toEqual([3, 6, 2, 7, 1, 4, 5].map(u))
    expect(t.map((r) => Number(r.pos))).toEqual([1, 2, 3, 3, 5, 6, 7])
    expect(t[0]).toMatchObject({ username: 'user3', rating: 1800, wins: 2, tier: 'Diamond' })
  })
  it('paginates without overlap and caps the page size', async () => {
    const page = async (l: number, o: number) => (await as(u(1), `select player_id from public.leaderboard('global', ${l}, ${o})`)).rows.map((r) => r.player_id)
    const [a, b, c] = [await page(3, 0), await page(3, 3), await page(3, 6)]
    expect([...a, ...b, ...c].length).toBe(7)
    expect(new Set([...a, ...b, ...c]).size).toBe(7)
    expect((await page(1000, 0)).length).toBe(7)
    expect(await page(0, 0)).toHaveLength(1)
    expect(await page(5, 100)).toEqual([])
  })
  it('shows the caller their own position', async () => {
    expect(await rpc(u(1), `public.my_position('global')`)).toEqual({ pos: 5, rating: 1500, wins: 5, total: 7 })
    expect(await rpc(u(20), `public.my_position('global')`)).toBeNull()
  })
  it('updates after a ranked match', async () => {
    await play({ w: 5, b: 3, winner: 'w' })
    const row = (await as(u(1), `select * from public.leaderboard('global', 50, 0) where player_id = '${u(5)}'`)).rows[0]
    expect(row.rating).toBe(await rating(5))
    expect(row.rating).toBeGreaterThan(1100)
    expect(row.wins).toBe(2)
  })
})

describe('statistics', () => {
  it('derives totals, win rate inputs, recent form and history from verified results', async () => {
    for (const w of ['w', 'b', null, 'w'] as const) await play({ w: 13, b: 14, winner: w, reason: w ? 'checkmate' : 'stalemate' })
    const c = await rpc(u(13), 'public.my_competitive()')
    expect(c.stats).toEqual({ total: 4, wins: 2, losses: 1, draws: 1 })
    expect(c.recent).toHaveLength(4)
    expect(c.rating).toBe(await rating(13))
    expect(c.peak).toBeGreaterThanOrEqual(c.rating)
    const h = await rpc(u(13), `public.my_match_history(2, 0)`)
    expect(h).toHaveLength(2)
    expect(h[0].opponent).toBeTruthy()
    expect(await rpc(u(13), `public.my_match_history(10, 3)`)).toHaveLength(1)
    expect((await rpc(u(20), 'public.my_competitive()')).stats.total).toBe(0)
  })
  it('keeps the displayed rank consistent with the season rating', async () => {
    const c = await rpc(u(13), 'public.my_competitive()')
    const r = (await rows(`select public.rank_of(${c.seasonRating}) r`))[0].r
    expect(c.rank).toEqual(r)
  })
})

describe('seasons', () => {
  it('settles a season, preserves it, and pays each player once', async () => {
    await db.exec(`delete from season_ratings; delete from rating_history; delete from ratings`)
    await setRating(15, 1000); await setRating(16, 1000)
    for (const w of ['w', 'w', 'w', 'b', 'b'] as const) await play({ w: 15, b: 16, winner: w })
    await play({ w: 17, b: 18, winner: 'w' })
    await db.exec(`update seasons set starts_at = now() - interval '2 days', ends_at = now() - interval '1 minute' where status = 'active'`)
    await db.exec(`select public.rollover_seasons()`)
    expect((await rows(`select id, status from seasons order by id`)).map((s) => s.status)).toEqual(['settled', 'active'])
    expect((await rows(`select player_id, final_rank from season_ratings where season_id = 1 order by final_rank, player_id`))[0]).toMatchObject({ player_id: u(15), final_rank: 1 })
    const first = await rpc(u(15), 'public.my_seasons()')
    expect(first[0]).toMatchObject({ id: 1, rank: 1, games: 5, claimable: true, claimed: false })
    const w = await rpc(u(15), 'public.claim_season_reward(1)')
    expect(w.wallet).toEqual({ gold: 5500, gems: 300, fragments: 0 })   // 500 welcome + 5000
    expect((await rows(`select 1 from player_pieces where player_id = '${u(15)}' and piece_id = 'dragon'`)).length).toBe(1)
    expect((await rows(`select 1 from player_cosmetics where player_id = '${u(15)}' and cosmetic_id = 'gilded_court'`)).length).toBe(1)
    await expect(rpc(u(15), 'public.claim_season_reward(1)')).rejects.toThrow('no reward to claim')
    expect((await rows(`select 1 from transactions where player_id = '${u(15)}' and type = 'season_reward'`)).length).toBeGreaterThan(0)
    expect((await rpc(u(15), 'public.my_seasons()'))[0]).toMatchObject({ claimed: true, claimable: false })
  })
  it('pays the second place and refuses players with fewer than 5 games', async () => {
    expect((await rpc(u(16), 'public.claim_season_reward(1)')).wallet).toMatchObject({ gold: 3500, gems: 150 })
    await expect(rpc(u(17), 'public.claim_season_reward(1)')).rejects.toThrow('no reward to claim')
    await expect(rpc(u(20), 'public.claim_season_reward(1)')).rejects.toThrow('no reward to claim')
    await expect(rpc(u(15), 'public.claim_season_reward(2)')).rejects.toThrow('no reward to claim')   // the running season
  })
  it('converts a duplicate reward piece into fragments', async () => {
    await db.exec(`insert into season_ratings (season_id, player_id, rating, peak, wins, final_rank) values (1, '${u(19)}', 1000, 1000, 6, 1)`)
    await db.exec(`insert into player_pieces (player_id, piece_id, quantity, acquisition_source) values ('${u(19)}', 'dragon', 1, 'test')`)
    expect((await rpc(u(19), 'public.claim_season_reward(1)')).wallet.fragments).toBe(150)
  })
  it('starts the next season from a soft reset of the lifetime rating', async () => {
    await setRating(15, 1400); await setRating(16, 1400)
    await play({ w: 15, b: 16, winner: 'w', plies: 8 })
    const s = (await rows(`select rating from season_ratings where season_id = 2 and player_id = '${u(15)}'`))[0].rating
    expect(s).toBe(1200 + (await rows(`select delta from rating_history where player_id = '${u(15)}' order by created_at desc limit 1`))[0].delta)
  })
})

describe('tournaments', () => {
  const tour = async (max: number, startsInMinutes = 1440) =>
    (await rows(`insert into tournaments (name, max_players, starts_at) values ('T', ${max}, now() + interval '${startsInMinutes} minutes') returning id`))[0].id as string
  const reg = (n: number, id: string) => rpc(u(n), `public.register_tournament('${id}')`)
  const bracket = async (id: string) => (await rows(`select * from tournament_matches where tournament_id = '${id}' order by round, slot`))
  /** What the multiplayer server does: run a match for a ready slot, then settle it. */
  async function run(tm: any, winner: number | null) {
    const color = winner === null ? null : winner === Number(BigInt('0x' + tm.player_w.slice(-12))) ? 'w' : 'b'
    const w = Number(BigInt('0x' + tm.player_w.slice(-12))), b = Number(BigInt('0x' + tm.player_b.slice(-12)))
    const id = await mk({ w, b, winner: color, mode: 'tournament', reason: winner === null ? 'stalemate' : 'checkmate' })
    await db.exec(`update tournament_matches set match_id = '${id}', status = 'active' where id = '${tm.id}'; select public.record_tournament_result('${id}')`)
  }
  it('registers players, seeds by rating, and builds a bracket when full', async () => {
    for (const [n, r] of [[1, 1400], [2, 1300], [3, 1200], [4, 1100]]) await setRating(n, r)
    const id = await tour(4)
    await reg(1, id); await reg(2, id); await reg(3, id)
    await expect(reg(3, id)).rejects.toThrow('already registered')
    expect((await rpc(u(1), `public.tournament_view('${id}')`)).status).toBe('registration')
    await reg(4, id)
    const m = await bracket(id)
    expect(m.map((x) => [x.round, x.slot, x.status])).toEqual([[1, 0, 'ready'], [1, 1, 'ready'], [2, 0, 'pending']])
    expect([m[0].player_w, m[0].player_b, m[1].player_w, m[1].player_b]).toEqual([u(1), u(4), u(2), u(3)])   // 1v4 and 2v3
    await expect(reg(5, id)).rejects.toThrow('Registration is closed')
    await expect(rpc(u(4), `public.unregister_tournament('${id}')`)).rejects.toThrow('Registration is closed')
  })
  it('advances winners automatically, replays and settles draws, and pays the prizes once', async () => {
    const id = (await rows(`select id from tournaments where status = 'active' limit 1`))[0].id
    let [s0, s1] = await bracket(id)
    await run(s0, 1)
    await run(s1, null)                                             // draw: replay
    s1 = (await bracket(id))[1]
    expect([s1.status, s1.replays, s1.match_id]).toEqual(['ready', 1, null])
    await run(s1, null)                                             // second draw: the higher seed (user 2) advances
    const fin = (await bracket(id))[2]
    expect([fin.status, fin.player_w, fin.player_b]).toEqual(['ready', u(1), u(2)])
    const gold = async (n: number) => Number((await rpc(u(n), 'public.my_wallet()')).gold)
    const before = [await gold(2), await gold(1)]
    await run(fin, 2)
    const t = (await rows(`select * from tournaments where id = '${id}'`))[0]
    expect([t.status, t.winner_id, t.runner_up_id]).toEqual(['finished', u(2), u(1)])
    expect([await gold(2) - before[0], await gold(1) - before[1]]).toEqual([1000, 500])
    await db.exec(`select public.record_tournament_result('${fin.match_id ?? (await rows(`select match_id from tournament_matches where id = '${fin.id}'`))[0].match_id}')`)
    expect(await gold(2) - before[0]).toBe(1000)                    // a repeated result pays nothing more
    expect((await rpc(u(2), 'public.my_wallet()')).gems).toBe(25)
  })
  it('gives byes to the top seeds when the field is not a power of two', async () => {
    for (const [n, r] of [[5, 1500], [6, 1450], [7, 1420]]) await setRating(n, r)
    const id = await tour(8, -1)
    for (const n of [5, 6, 7]) await reg(n, id)
    await db.exec(`select public.tournament_tick()`)
    const m = await bracket(id)
    expect(m).toHaveLength(3)
    expect([m[0].status, m[0].winner_id, m[1].status]).toEqual(['done', u(5), 'ready'])
    expect(m[2].player_w).toBe(u(5))
  })
  it('forfeits no-shows: the player who was online advances', async () => {
    for (const n of [8, 9]) await setRating(n, 1000 + n)
    const id = await tour(2)
    await reg(8, id); await reg(9, id)
    const m = (await bracket(id))[0]
    await db.exec(`select public.tournament_seen('${m.id}', '${u(8)}')`)
    await db.exec(`update tournament_matches set ready_at = now() - interval '11 minutes' where id = '${m.id}'; select public.tournament_tick()`)
    expect((await rows(`select winner_id, status from tournament_matches where id = '${m.id}'`))[0]).toEqual({ winner_id: u(8), status: 'done' })
    expect((await rows(`select status, winner_id from tournaments where id = '${id}'`))[0]).toEqual({ status: 'finished', winner_id: u(8) })
  })
  it('ignores results for matches that are not active or not finished', async () => {
    const id = await tour(2)
    await reg(10, id); await reg(11, id)
    const m = (await bracket(id))[0]
    const unfinished = await mk({ w: 10, b: 11, winner: null, mode: 'tournament', status: 'active' })
    await db.exec(`update tournament_matches set match_id = '${unfinished}', status = 'active' where id = '${m.id}'; select public.record_tournament_result('${unfinished}')`)
    expect((await rows(`select status from tournament_matches where id = '${m.id}'`))[0].status).toBe('active')
    const other = await mk({ w: 10, b: 11, winner: 'w', mode: 'tournament' })
    await db.exec(`select public.record_tournament_result('${other}')`)   // not linked to any slot
    expect((await rows(`select status from tournament_matches where id = '${m.id}'`))[0].status).toBe('active')
  })
  it('keeps one tournament open for registration', async () => {
    await db.exec(`delete from tournaments where status = 'registration'; select public.tournament_tick()`)
    expect((await rows(`select count(*)::int n from tournaments where status = 'registration'`))[0].n).toBe(1)
    await db.exec(`select public.tournament_tick()`)
    expect((await rows(`select count(*)::int n from tournaments where status = 'registration'`))[0].n).toBe(1)
    expect((await rpc(u(1), 'public.list_tournaments()')).length).toBeGreaterThan(1)
  })
})
