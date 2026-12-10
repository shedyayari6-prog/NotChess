import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const db = new PGlite()
const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', C = '00000000-0000-0000-0000-00000000000c'
const rows = async <T = Record<string, unknown>>(sql: string) => (await db.query<T>(sql)).rows
async function as(role: 'anon' | 'authenticated', uid: string, sql: string) {
  await db.exec(`set role ${role}; set test.uid = '${uid}'`)
  try { return await db.query<any>(sql) } finally { await db.exec('reset role') }
}
const call = async (uid: string, sql: string) => (await as('authenticated', uid, `select ${sql} as r`)).rows[0].r
const wallet = (uid: string) => call(uid, 'public.my_wallet()')
const open = (uid: string, pack: string, key: string) => call(uid, `public.open_pack('${pack}', '${key}')`)
const setBalance = (uid: string, g: number, gems: number, frag: number) => db.exec(`update wallets set gold = ${g}, gems = ${gems}, fragments = ${frag} where player_id = '${uid}'`)
const ledger = (uid: string) => rows<{ type: string; asset: string; amount: string; idempotency_key: string }>(`select * from transactions where player_id = '${uid}' order by created_at, id`)

beforeAll(async () => {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;`)
  for (const f of ['20261208000000_accounts_collection', '20261209000000_armies', '20261210000000_matches', '20261211000000_economy'])
    await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
  await db.exec(`insert into auth.users values ('${A}', '{"username":"alice"}'), ('${B}', '{"username":"bob"}'), ('${C}', '{"username":"carol"}')`)
}, 60_000)

describe('wallet and ledger', () => {
  it('creates a wallet once, with one welcome bonus', async () => {
    expect(await wallet(A)).toEqual({ gold: 500, gems: 0, fragments: 0 })
    await wallet(A)
    expect((await ledger(A)).filter((t) => t.type === 'welcome_bonus').length).toBe(1)
  })
  it('refuses unsigned and anonymous callers', async () => {
    await expect(as('anon', '', 'select public.my_wallet()')).rejects.toThrow('permission denied')
    await expect(as('authenticated', '', 'select public.my_wallet()')).rejects.toThrow('Sign in')
  })
  it('does not let clients touch balances, ledger or progress directly', async () => {
    for (const sql of [`update wallets set gold = 999999`, `select * from wallets`, `insert into wallets (player_id) values ('${B}')`,
      `insert into transactions (player_id, type, asset, amount, idempotency_key) values ('${A}', 'match_reward', 'gold', 5, 'x')`,
      `update transactions set amount = 1`, `delete from transactions`, `select * from mission_progress`, `update mission_progress set progress = 99`,
      `insert into player_cosmetics (player_id, cosmetic_id, source) values ('${A}', 'frostbound', 'x')`, `update pack_types set price = 1`,
      `update profiles set equipped_skin = 'frostbound'`, `select public._grant('${A}', 'gold', 1000, 'match_reward', null, null, 'k1')`,
      `select public.award_match(gen_random_uuid())`, `select public._wallet('${A}')`])
      await expect(as('authenticated', A, sql)).rejects.toThrow('permission denied')
  })
  it('keeps ledger rows immutable and private', async () => {
    await expect(db.exec(`update transactions set amount = 1`)).rejects.toThrow('cannot be changed')
    expect((await as('authenticated', B, `select * from transactions where player_id = '${A}'`)).rows).toEqual([])
    expect((await as('authenticated', A, 'select * from transactions')).rows.length).toBeGreaterThan(0)
  })
  it('rejects a duplicate idempotency key', async () => {
    await expect(db.exec(`insert into transactions (player_id, type, asset, amount, idempotency_key) values ('${A}', 'welcome_bonus', 'gold', 1, 'welcome')`)).rejects.toThrow('duplicate key')
  })
})

describe('packs', () => {
  it('shows odds only for rarities that have pieces, summing to 100', async () => {
    for (const pack of ['free_daily', 'standard', 'premium']) {
      const odds = (await as('authenticated', A, `select * from public.pack_odds('${pack}')`)).rows
      expect(odds.map((o) => o.rarity)).toEqual(expect.not.arrayContaining(['uncommon', 'mythical']))
      expect(Math.abs(odds.reduce((s, o) => s + Number(o.pct), 0) - 100)).toBeLessThan(0.1)
    }
  })
  it('refuses a pack the player cannot afford, leaving no trace', async () => {
    await wallet(B); await setBalance(B, 499, 0, 0)
    await expect(open(B, 'standard', 'broke-key-1')).rejects.toThrow('Not enough Gold')
    await expect(open(B, 'premium', 'broke-key-2')).rejects.toThrow('Not enough Gems')
    expect(await wallet(B)).toEqual({ gold: 499, gems: 0, fragments: 0 })
    expect((await rows(`select * from pack_openings where player_id = '${B}'`)).length).toBe(0)
  })
  it('charges once, stores the result and returns it for a repeated key', async () => {
    await setBalance(A, 1000, 0, 0)
    const first = await open(A, 'standard', 'dup-key-0001')
    expect(first.rewards.length).toBe(3)
    expect(first.wallet.gold).toBe(500)
    const again = await open(A, 'standard', 'dup-key-0001')
    expect(again.replayed).toBe(true)
    expect(again.rewards).toEqual(first.rewards)
    expect((await wallet(A)).gold).toBe(500)
    expect((await rows(`select * from pack_openings where player_id = '${A}' and idempotency_key = 'dup-key-0001'`)).length).toBe(1)
  })
  it('treats rapid repeats of one key as one purchase (PGlite is single-connection, so this is not true parallelism)', async () => {
    await wallet(C)
    await setBalance(C, 600, 0, 0)
    for (let i = 0; i < 4; i++) await open(C, 'standard', 'race-key-001')
    expect((await wallet(C)).gold).toBe(100)
    expect((await rows(`select * from pack_openings where player_id = '${C}'`)).length).toBe(1)
  })
  it('limits the free pack to one per day, even with a new key', async () => {
    await open(B, 'free_daily', 'free-key-0001')
    await expect(open(B, 'free_daily', 'free-key-0002')).rejects.toThrow('already opened')
  })
  it('converts duplicates to fragments and unlocks new pieces without exceeding ownership rules', async () => {
    await wallet(A); await db.exec(`update wallets set gold = 100000 where player_id = '${A}'`)
    for (let i = 0; i < 12; i++) await open(A, 'standard', `bulk-key-${i.toString().padStart(4, '0')}`)
    const fragTx = (await ledger(A)).filter((t) => t.type === 'duplicate_conversion')
    expect(fragTx.length).toBeGreaterThan(0)
    expect(Number((await wallet(A)).fragments)).toBe(fragTx.reduce((s, t) => s + Number(t.amount), 0))
    expect((await rows(`select count(*)::int n from (select piece_id from player_pieces where player_id = '${A}' group by piece_id having count(*) > 1) x`))[0].n).toBe(0)
    const unlocks = (await ledger(A)).filter((t) => t.type === 'pack_reward')
    expect(unlocks.length).toBeGreaterThan(0)
  })
  it('follows the advertised odds over many rolls', async () => {
    await db.exec(`create temp table rolls as
      with cum as (select rarity, sum(wt) over (order by ord) c from public._pack_weights('standard')),
      r as (select random() * (select sum(wt) from public._pack_weights('standard')) roll from generate_series(1, 20000))
      select (select cum.rarity from cum where cum.c > r.roll order by cum.c limit 1) r from r`)
    const odds = (await rows<{ rarity: string; pct: string }>(`select * from public.pack_odds('standard')`))
    const counts = Object.fromEntries((await rows<{ r: string; n: number }>(`select r, count(*)::int n from rolls group by r`)).map((x) => [x.r, x.n]))
    for (const o of odds) expect(Math.abs(((counts[o.rarity] ?? 0) / 20000) * 100 - Number(o.pct))).toBeLessThan(2)
  })
})

describe('crafting', () => {
  it('spends fragments, adds the piece and records it', async () => {
    await wallet(B); await setBalance(B, 0, 0, 1000)
    const r = await call(B, `public.craft_piece('dragon', 'fragments')`)  // legendary: 600 fragments
    expect(r.wallet.fragments).toBe(400)
    expect(await rows(`select acquisition_source from player_pieces where player_id = '${B}' and piece_id = 'dragon'`)).toEqual([{ acquisition_source: 'craft' }])
    expect((await ledger(B)).filter((t) => t.type === 'craft').map((t) => t.asset).sort()).toEqual(['fragments', 'piece'])
  })
  it('can pay with Gold instead', async () => {
    await setBalance(B, 600, 0, 0)
    expect((await call(B, `public.craft_piece('guardian', 'gold')`)).wallet.gold).toBe(100)  // rare: 500 Gold
  })
  it('rejects crafting an owned piece, unknown pieces and short balances', async () => {
    await expect(call(B, `public.craft_piece('dragon', 'gold')`)).rejects.toThrow('already own')
    await expect(call(B, `public.craft_piece('ghost', 'gold')`)).rejects.toThrow('Unknown piece')
    await setBalance(B, 10, 0, 10)
    await expect(call(B, `public.craft_piece('wizard', 'fragments')`)).rejects.toThrow('Not enough fragments')
    await expect(call(B, `public.craft_piece('wizard', 'gems')`)).rejects.toThrow('Pay with')
    expect((await rows(`select 1 from player_pieces where player_id = '${B}' and piece_id = 'wizard'`)).length).toBe(0)
  })
})

describe('missions', () => {
  const mission = async (uid: string, id: string) => (await call(uid, 'public.my_missions()')).find((m: { id: string }) => m.id === id)
  it('starts at zero and cannot be claimed early', async () => {
    expect((await mission(C, 'daily_play')).progress).toBe(0)
    await expect(call(C, `public.claim_mission('daily_play')`)).rejects.toThrow('not complete')
    await expect(call(C, `public.claim_mission('nope')`)).rejects.toThrow('not found')
  })
  it('progresses from finished matches only, once per match, and pays once', async () => {
    const m = '10000000-0000-0000-0000-000000000001'
    await db.exec(`insert into matches (id, mode, classic, time_control, setup, white_ms, black_ms, turn_started_ms, status, winner, result_reason, finished_at)
      values ('${m}', 'casual', true, '5+3', '{}', 1, 1, 0, 'finished', 'w', 'resignation', now());
      insert into match_players values ('${m}', 'w', '${C}', '[]'), ('${m}', 'b', '${B}', '[]');
      insert into match_moves select '${m}', g, '{}', 'x' from generate_series(0, 7) g`)
    await setBalance(C, 0, 0, 0); await setBalance(B, 0, 0, 0)
    await db.exec(`select public.award_match('${m}'); select public.award_match('${m}')`)  // twice
    expect((await wallet(C)).gold).toBe(60)
    expect((await wallet(B)).gold).toBe(25)
    expect((await mission(C, 'daily_play')).progress).toBe(1)
    expect((await mission(C, 'daily_win')).progress).toBe(1)
    expect((await mission(B, 'daily_win')).progress).toBe(0)
    const before = await wallet(C)
    await call(C, `public.claim_mission('daily_win')`)
    expect(await wallet(C)).toEqual({ gold: Number(before.gold) + 80, gems: 0, fragments: 5 })
    await expect(call(C, `public.claim_mission('daily_win')`)).rejects.toThrow('already claimed')
    expect((await mission(C, 'daily_win')).claimed).toBe(true)
  })
  it('skips friend rooms, unfinished matches and very short matches', async () => {
    const mk = (id: string, mode: string, status: string, plies: number) => db.exec(`insert into matches (id, mode, classic, time_control, setup, white_ms, black_ms, turn_started_ms, status, winner, result_reason, finished_at)
      values ('${id}', '${mode}', true, '5+3', '{}', 1, 1, 0, '${status}', 'w', ${status === 'finished' ? "'resignation'" : 'null'}, ${status === 'finished' ? 'now()' : 'null'});
      insert into match_players values ('${id}', 'w', '${A}', '[]'), ('${id}', 'b', '${B}', '[]');
      insert into match_moves select '${id}', g, '{}', 'x' from generate_series(1, ${plies}) g;`)
    await mk('10000000-0000-0000-0000-000000000002', 'friend', 'finished', 10)
    await mk('10000000-0000-0000-0000-000000000003', 'casual', 'finished', 2)
    await mk('10000000-0000-0000-0000-000000000004', 'casual', 'active', 10)
    const g = (await wallet(A)).gold
    for (const n of [2, 3, 4]) await db.exec(`select public.award_match('10000000-0000-0000-0000-00000000000${n}')`)
    expect((await wallet(A)).gold).toBe(g)
  })
  it('caps match rewards per day', async () => {
    await setBalance(A, 0, 0, 0)
    await db.exec(`delete from transactions where player_id = '${A}' and type = 'match_reward'`)
    for (let i = 0; i < 12; i++) {
      const id = `20000000-0000-0000-0000-0000000000${(10 + i).toString()}`
      await db.exec(`insert into matches (id, mode, classic, time_control, setup, white_ms, black_ms, turn_started_ms, status, winner, result_reason, finished_at)
        values ('${id}', 'ranked', true, '5+3', '{}', 1, 1, 0, 'finished', null, 'agreement', now());
        insert into match_players values ('${id}', 'w', '${A}', '[]'), ('${id}', 'b', '${C}', '[]');
        insert into match_moves select '${id}', g, '{}', 'x' from generate_series(1, 8) g; select public.award_match('${id}');`)
    }
    expect((await wallet(A)).gold).toBe(10 * 35)
  })
})

describe('cosmetics', () => {
  it('buys once, deducts, and records it', async () => {
    await wallet(B); await setBalance(B, 1000, 200, 0)
    expect((await call(B, `public.buy_cosmetic('royal_amethyst')`)).wallet.gold).toBe(200)
    await expect(call(B, `public.buy_cosmetic('royal_amethyst')`)).rejects.toThrow('already own')
    await expect(call(B, `public.buy_cosmetic('gilded_court')`)).rejects.toThrow('Not enough Gems')
    await expect(call(B, `public.buy_cosmetic('ghost')`)).rejects.toThrow('Unknown')
    expect((await ledger(B)).filter((t) => t.type === 'cosmetic_purchase').length).toBe(2)
  })
  it('equips only owned skins', async () => {
    await as('authenticated', B, `select public.equip_cosmetic('royal_amethyst')`)
    expect((await rows(`select equipped_skin from profiles where id = '${B}'`))[0]).toEqual({ equipped_skin: 'royal_amethyst' })
    await expect(as('authenticated', B, `select public.equip_cosmetic('frostbound')`)).rejects.toThrow('do not own')
    await expect(as('authenticated', A, `select public.equip_cosmetic('royal_amethyst')`)).rejects.toThrow('do not own')
    await as('authenticated', B, `select public.equip_cosmetic(null)`)
    expect((await rows(`select equipped_skin from profiles where id = '${B}'`))[0]).toEqual({ equipped_skin: null })
  })
})
