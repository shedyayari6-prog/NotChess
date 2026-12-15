import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const db = new PGlite()
const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', C = '00000000-0000-0000-0000-00000000000c'
const D = '00000000-0000-0000-0000-00000000000d', E = '00000000-0000-0000-0000-00000000000e', F = '00000000-0000-0000-0000-00000000000f'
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
  for (const f of ['20261208000000_accounts_collection', '20261209000000_armies', '20261210000000_matches', '20261211000000_economy', '20261214000000_sacreficer', '20261215000000_arcane_machine', '20261216000000_arcane_fragment_price', '20261220000000_notpawn_pass', '20261221000000_notpawn_pass_themes', '20261222000000_piece_skins', '20261223000000_notpawn_golden_king']) {
    if (f === '20261221000000_notpawn_pass_themes')
      await db.exec('alter table notpawn_pass_rewards drop column artwork_url')
    await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
    if (f === '20261221000000_notpawn_pass_themes')
      await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
  }
  await db.exec(`insert into auth.users values ('${A}', '{"username":"alice"}'), ('${B}', '{"username":"bob"}'), ('${C}', '{"username":"carol"}'),
    ('${D}', '{"username":"dave"}'), ('${E}', '{"username":"erin"}'), ('${F}', '{"username":"fran"}')`)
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
    await db.exec(`delete from player_pieces where player_id = '${B}' and piece_id = 'dragon'`)
    const r = await call(B, `public.craft_piece('dragon', 'fragments')`)  // legendary: 600 fragments
    expect(r.wallet.fragments).toBe(400)
    expect(await rows(`select acquisition_source from player_pieces where player_id = '${B}' and piece_id = 'dragon'`)).toEqual([{ acquisition_source: 'craft' }])
    expect((await ledger(B)).filter((t) => t.type === 'craft').map((t) => t.asset).sort()).toEqual(['fragments', 'piece'])
  })
  it('can pay with Gold instead', async () => {
    await setBalance(B, 600, 0, 0)
    await db.exec(`delete from player_pieces where player_id = '${B}' and piece_id = 'guardian'`)
    expect((await call(B, `public.craft_piece('guardian', 'gold')`)).wallet.gold).toBe(100)  // rare: 500 Gold
  })
  it('rejects crafting an owned piece, unknown pieces and short balances', async () => {
    await expect(call(B, `public.craft_piece('dragon', 'gold')`)).rejects.toThrow('already own')
    await expect(call(B, `public.craft_piece('ghost', 'gold')`)).rejects.toThrow('Unknown piece')
    await setBalance(B, 10, 0, 10)
    await db.exec(`delete from player_pieces where player_id = '${B}' and piece_id = 'wizard'`)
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
    expect(await rows(`select target_piece, cosmetic_id from player_equipped_skins where player_id = '${B}'`))
      .toEqual([{ target_piece: '*', cosmetic_id: 'royal_amethyst' }])
    await expect(as('authenticated', B, `select public.equip_cosmetic('royal_amethyst', 'dragon')`))
      .rejects.toThrow('require artwork')
    await as('authenticated', B, `select public.equip_cosmetic('royal_amethyst', 'q')`)
    expect(await rows(`select target_piece from player_equipped_skins where player_id = '${B}' order by target_piece`))
      .toEqual([{ target_piece: '*' }, { target_piece: 'q' }])
    await as('authenticated', B, `select public.equip_cosmetic(null, 'q')`)
    expect(await rows(`select target_piece from player_equipped_skins where player_id = '${B}'`))
      .toEqual([{ target_piece: '*' }])
    expect((await as('authenticated', A, `select * from player_equipped_skins where player_id = '${B}'`)).rows).toEqual([])
    await expect(as('authenticated', B, `select public.equip_cosmetic('frostbound')`)).rejects.toThrow('do not own')
    await expect(as('authenticated', A, `select public.equip_cosmetic('royal_amethyst')`)).rejects.toThrow('do not own')
    await as('authenticated', B, `select public.equip_cosmetic(null)`)
    expect((await rows(`select equipped_skin from profiles where id = '${B}'`))[0]).toEqual({ equipped_skin: null })
    expect(await rows(`select * from player_equipped_skins where player_id = '${B}'`)).toEqual([])
  })

  it('enforces skin compatibility, ownership and image requirements for special-piece skins', async () => {
    await db.exec(`insert into cosmetics
        (id, name, description, rarity, price_currency, price, palette, target_piece, image_url, unlock_method)
      values ('queen_visual', 'Golden Queen', 'Visual Queen skin.', 'epic', 'gems', 100, null, 'q', 'https://cdn.example/queen.png', 'pass'),
        ('dragon_visual', 'Golden Dragon', 'Visual Dragon skin.', 'legendary', 'gems', 200, null, 'dragon', 'https://cdn.example/dragon.png', 'grant');
      insert into player_cosmetics (player_id, cosmetic_id, source) values ('${B}', 'queen_visual', 'test'), ('${B}', 'dragon_visual', 'test');`)

    await as('authenticated', B, `select public.equip_cosmetic('queen_visual', 'q')`)
    await as('authenticated', B, `select public.equip_cosmetic('dragon_visual', 'dragon')`)
    expect(await rows(`select target_piece, cosmetic_id from player_equipped_skins where player_id = '${B}' order by target_piece`))
      .toEqual([
        { target_piece: 'dragon', cosmetic_id: 'dragon_visual' },
        { target_piece: 'q', cosmetic_id: 'queen_visual' },
      ])
    await expect(as('authenticated', B, `select public.equip_cosmetic('queen_visual', 'k')`))
      .rejects.toThrow('incompatible')
    await expect(as('authenticated', B, `select public.equip_cosmetic('queen_visual', 'dragon')`))
      .rejects.toThrow('incompatible')
    await expect(as('authenticated', A, `select public.equip_cosmetic('queen_visual', 'q')`))
      .rejects.toThrow('do not own')
    await expect(call(B, `public.buy_cosmetic('queen_visual')`)).rejects.toThrow('not available in the shop')
    await expect(db.exec(`insert into cosmetics
      (id, name, description, rarity, price_currency, price, palette, target_piece, unlock_method)
      values ('dragon_palette_only', 'Bad Dragon', 'Missing artwork.', 'epic', 'gems', 10,
        '{"w":{"fill":"#ffffff","stroke":"#000000"},"b":{"fill":"#000000","stroke":"#ffffff"}}', 'dragon', 'shop')`))
      .rejects.toThrow('cosmetics_special_art_check')
    await expect(as('authenticated', B,
      `insert into player_equipped_skins (player_id,target_piece,cosmetic_id) values ('${B}','q','queen_visual')`))
      .rejects.toThrow('permission denied')
  })
})

describe('Arcane Machine', () => {
    const spin = (uid: string, option: string, key: string) =>
      call(uid, `public.spin_arcane_machine('${option}', '${key}')`)
    it('uses the configured currencies and publishes rarity odds', async () => {
      const options = await rows<{ id: string; price_currency: string | null; price: number }>(
        `select id, price_currency, price from arcane_machine_options order by sort`)
      expect(options).toEqual([
        { id: 'daily_free', price_currency: null, price: 0 },
        { id: 'fragments', price_currency: 'fragments', price: 1000 },
        { id: 'premium', price_currency: 'gems', price: 50 },
        { id: 'special', price_currency: 'gems', price: 100 },
      ])
      const odds = await rows<{ rarity: string; weight: number }>(
        `select rarity, sum(weight)::int weight from arcane_prizes where active group by rarity`)
      const total = odds.reduce((sum, item) => sum + item.weight, 0)
      const pct = Object.fromEntries(odds.map((item) => [item.rarity, item.weight / total * 100]))
      expect(pct).toMatchObject({ common: 50, rare: 30, epic: 15, legendary: 5 })
    })

    describe('NotPawn Pass', () => {
      const loadPass = (uid: string) => call(uid, 'public.my_notpawn_pass()')
      const claim = (uid: string, level: number, track: string) =>
        call(uid, `public.claim_notpawn_reward('notpawn_s1', ${level}, '${track}')`)

      it('creates Free Pass access at level one for every existing and new profile', async () => {
        const data = await loadPass(D)
        expect(data.current).toMatchObject({
          season: { id: 'notpawn_s1', levelCount: 30, xpPerLevel: 100, elitePrice: 600 },
          xpTotal: 0, level: 1, eliteUnlocked: false,
        })
        expect(data.current.rewards).toHaveLength(30)
        expect(data.current.rewards[0].free).toMatchObject({ available: true, claimed: false })
        expect(data.current.rewards[0].elite).toMatchObject({ available: false, claimed: false })
        expect(await rows(`select season_id from notpawn_pass_progress where player_id = '${E}'`))
          .toEqual([{ season_id: 'notpawn_s1' }])
        await expect(db.exec(`insert into notpawn_pass_seasons (id, name, starts_at, ends_at)
          values ('overlapping-season', 'Overlap', now() + interval '1 day', now() + interval '10 days')`))
          .rejects.toThrow('cannot overlap')
      })

      it('awards match XP from verified completed multiplayer results once', async () => {
        const match = '60000000-0000-0000-0000-000000000001'
        await db.exec(`insert into matches
          (id, mode, classic, time_control, setup, white_ms, black_ms, turn_started_ms, status, winner, result_reason, finished_at)
          values ('${match}', 'casual', true, '5+3', '{}', 1000, 1000, 0, 'finished', 'b', 'checkmate', now());
          insert into match_players values ('${match}', 'w', '${D}', '[]'), ('${match}', 'b', '${E}', '[]');
          insert into match_moves select '${match}', n, '{}', 'x' from generate_series(0, 5) n;
          select public.award_match('${match}');
          select public.award_match('${match}')`)
        expect(await rows(`select player_id, xp_total from notpawn_pass_progress
          where player_id in ('${D}','${E}') order by player_id`))
          .toEqual([{ player_id: D, xp_total: 20 }, { player_id: E, xp_total: 35 }])
      })

      it('grants Pass XP when a daily or weekly mission is successfully claimed', async () => {
        await db.exec(`insert into mission_progress (player_id, mission_id, period_key, progress)
          values ('${E}', 'daily_play', public._period('daily'), 1)
          on conflict (player_id, mission_id, period_key) do update set progress = 1, claimed_at = null`)
        const result = await call(E, `public.claim_mission('daily_play')`)
        expect(result.passXp).toBe(25)
        expect(await rows(`select xp_total from notpawn_pass_progress where player_id = '${E}'`))
          .toEqual([{ xp_total: 60 }])
        await expect(call(E, `public.claim_mission('daily_play')`)).rejects.toThrow('already claimed')
      })

      it('claims Free rewards once and blocks Elite rewards until Elite is unlocked', async () => {
        const before = await wallet(D)
        const first = await claim(D, 1, 'free')
        expect(first.reward).toMatchObject({ name: '80 Gold', replayed: false })
        const retry = await claim(D, 1, 'free')
        expect(retry.reward.replayed).toBe(true)
        expect(retry.wallet.gold).toBe(before.gold + 80)
        await expect(claim(D, 1, 'elite')).rejects.toThrow('Unlock Elite')
      })

      it('shows and grants Golden King as the level-30 Elite reward exactly once', async () => {
        const pass = await loadPass(A)
        expect(pass.current.rewards[29].elite).toMatchObject({
          type: 'cosmetic',
          rewardId: 'goldenking',
          name: 'Golden King',
          artworkUrl: 'https://jyxgzubxblnzvhzfbtil.supabase.co/storage/v1/object/public/skins/goldenking.png',
        })
        await db.exec(`update notpawn_pass_progress set xp_total = 2900
          where player_id = '${A}' and season_id = 'notpawn_s1'`)
        await expect(claim(A, 30, 'elite')).rejects.toThrow('Unlock Elite')
        await db.exec(`update notpawn_pass_progress set elite_unlocked_at = now()
          where player_id = '${A}' and season_id = 'notpawn_s1'`)
        const first = await claim(A, 30, 'elite')
        expect(first.reward).toMatchObject({ type: 'cosmetic', rewardId: 'goldenking', replayed: false })
        expect(await rows(`select cosmetic_id, source from player_cosmetics
          where player_id = '${A}' and cosmetic_id = 'goldenking'`))
          .toEqual([{ cosmetic_id: 'goldenking', source: 'notpawn_pass:notpawn_s1' }])
        await as('authenticated', A, `select public.equip_cosmetic('goldenking', 'k')`)
        expect(await rows(`select target_piece, cosmetic_id from player_equipped_skins
          where player_id = '${A}' and target_piece = 'k'`))
          .toEqual([{ target_piece: 'k', cosmetic_id: 'goldenking' }])
        expect((await claim(A, 30, 'elite')).reward.replayed).toBe(true)
        expect(await rows(`select count(*)::int count from player_cosmetics
          where player_id = '${A}' and cosmetic_id = 'goldenking'`)).toEqual([{ count: 1 }])
      })

      it('deducts exactly 600 Gems once and unlocks previously reached Elite rewards', async () => {
        await setBalance(E, 0, 599, 0)
        await expect(call(E, `public.buy_notpawn_elite('notpawn_s1')`)).rejects.toThrow('Not enough Gems')
        expect(await rows(`select elite_unlocked_at from notpawn_pass_progress where player_id = '${E}' and season_id = 'notpawn_s1'`))
          .toEqual([{ elite_unlocked_at: null }])
        await setBalance(E, 0, 600, 0)
        const first = await call(E, `public.buy_notpawn_elite('notpawn_s1')`)
        expect(first).toMatchObject({ price: 600, replayed: false, wallet: { gems: 0 } })
        const retry = await call(E, `public.buy_notpawn_elite('notpawn_s1')`)
        expect(retry).toMatchObject({ replayed: true, wallet: { gems: 0 } })
        const claimed = await call(E, `public.claim_notpawn_rewards('notpawn_s1', null)`)
        expect(claimed.rewards.map((r: { track: string }) => r.track)).toEqual(['free', 'elite'])
        expect(claimed.rewards.map((r: { level: number }) => r.level)).toEqual([1, 1])
        expect((await call(E, `public.claim_notpawn_rewards('notpawn_s1', null)`)).rewards).toEqual([])
        expect(await rows(`select count(*)::int n from notpawn_pass_claims where player_id = '${E}'`))
          .toEqual([{ n: 2 }])
      })

      it('prevents clients from editing XP, Elite ownership, claims, or calling event XP grants', async () => {
        for (const sql of [
          `update notpawn_pass_progress set xp_total = 999999`,
          `update notpawn_pass_progress set elite_unlocked_at = now()`,
          `insert into notpawn_pass_claims (player_id, season_id, level, track) values ('${C}', 'notpawn_s1', 1, 'free')`,
          `select public.award_notpawn_event('${C}', 'unknown', 'test')`,
          `select public._notpawn_award_xp('${C}', 999999, 'event', 'forged')`,
        ]) await expect(as('authenticated', E, sql)).rejects.toThrow('permission denied')
      })

      it('loads season prices, copy, colors, and reward values from the Supabase catalog', async () => {
        await db.exec(`update notpawn_pass_seasons set elite_price = 750, pass_title = 'Frostbound NotPawn',
          tagline = 'A winter tournament begins.', theme = '{
            "background":"#102030","surface":"#203040","accent":"#40d9ff","secondary":"#315eaa",
            "text":"#f0f8ff","free":"#d6ecff","elite":"#8ff5ff","headerLabel":"Winter season",
            "eliteLabel":"Frost","finalLabel":"Ice Crown","emblem":"❄"
          }'::jsonb where id = 'notpawn_s1';
          update notpawn_pass_rewards set amount = 125, name = '125 Gold'
          where season_id = 'notpawn_s1' and level = 1 and track = 'free'`)
        try {
          const data = await loadPass(C)
          expect(data.current.season).toMatchObject({
            elitePrice: 750, passTitle: 'Frostbound NotPawn', tagline: 'A winter tournament begins.',
            theme: { background: '#102030', accent: '#40d9ff', eliteLabel: 'Frost', finalLabel: 'Ice Crown', emblem: '❄' },
          })
          expect(data.current.rewards[0].free).toMatchObject({ amount: 125, name: '125 Gold' })
          await setBalance(C, 0, 750, 0)
          expect(await call(C, `public.buy_notpawn_elite('notpawn_s1')`))
            .toMatchObject({ price: 750, wallet: { gems: 0 } })
          await expect(db.exec(`update notpawn_pass_seasons set theme = '{"accent":"red"}'::jsonb where id = 'notpawn_s1'`))
            .rejects.toThrow('notpawn_pass_theme_valid')
        } finally {
          await db.exec(`update notpawn_pass_seasons set elite_price = 600, pass_title = 'NotPawn Pass',
            tagline = 'A new season of strategy, rewards, and royal ambition.',
            theme = '{
              "background":"#101014","surface":"#21172f","accent":"#facc15","secondary":"#a855f7",
              "text":"#f8fafc","free":"#cbd5e1","elite":"#fde68a","headerLabel":"NotChess seasonal rewards",
              "eliteLabel":"Elite","finalLabel":"Final Reward","emblem":"♟"
            }'::jsonb where id = 'notpawn_s1';
            update notpawn_pass_rewards set amount = 80, name = '80 Gold'
            where season_id = 'notpawn_s1' and level = 1 and track = 'free'`)
        }
      })

      it('starts fresh progress in a new season and preserves old progress and collectibles', async () => {
        await db.exec(`select public._notpawn_award_xp('${F}', 225, 'event', 'test-old-season');
          insert into player_arcane_collectibles (player_id, collectible_id, source)
            values ('${F}', 'notpawn_basic_sigil', 'test') on conflict do nothing;
          update notpawn_pass_seasons set starts_at = now() - interval '31 days', ends_at = now() - interval '1 minute' where id = 'notpawn_s1';
          insert into notpawn_pass_seasons (id, name, starts_at, ends_at, level_count, xp_per_level, elite_price)
            values ('notpawn_s2', 'Season Two', now() - interval '1 minute', now() + interval '30 days', 1, 100, 600);
          insert into notpawn_pass_rewards (season_id, level, track, reward_type, amount, name, description)
            values ('notpawn_s2', 1, 'free', 'gold', 100, '100 Gold', 'A new-season reward'),
                   ('notpawn_s2', 1, 'elite', 'gold', 500, '500 Gold', 'A new-season Elite reward')`)
        const result = await loadPass(F)
        expect(result.current).toMatchObject({ season: { id: 'notpawn_s2' }, xpTotal: 0, level: 1, eliteUnlocked: false })
        expect(result.previous).toEqual([expect.objectContaining({ season: expect.objectContaining({ id: 'notpawn_s1' }), xpTotal: 225 })])
        expect(await rows(`select season_id, xp_total from notpawn_pass_progress where player_id = '${F}' order by season_id`))
          .toEqual([{ season_id: 'notpawn_s1', xp_total: 225 }, { season_id: 'notpawn_s2', xp_total: 0 }])
        expect(await rows(`select collectible_id from player_arcane_collectibles where player_id = '${F}'`))
          .toContainEqual({ collectible_id: 'notpawn_basic_sigil' })
        expect((await call(F, `public.claim_notpawn_reward('notpawn_s1', 1, 'free')`)).reward.replayed).toBe(false)
      })
    })
    it('charges once per intent and persists the server-selected reward', async () => {
      await setBalance(B, 0, 0, 1250)
      const first = await spin(B, 'fragments', 'arcane-fragments-1')
      expect(first.wallet.fragments).toBe(250)
      expect(first.reward.id).toBeTruthy()
      const again = await spin(B, 'fragments', 'arcane-fragments-1')
      expect(again.replayed).toBe(true)
      expect(again.reward).toEqual(first.reward)
      expect((await wallet(B)).fragments).toBe(250)
      expect((await rows(`select count(*)::int n from arcane_spins where player_id = '${B}'`))[0].n).toBe(1)
    })
    it('rejects unaffordable spins and enforces the daily free limit', async () => {
      await setBalance(C, 0, 0, 0)
      await expect(spin(C, 'fragments', 'arcane-broke-001')).rejects.toThrow('Not enough fragments')
      expect((await rows(`select count(*)::int n from arcane_spins where player_id = '${C}'`))[0].n).toBe(0)
      await spin(C, 'daily_free', 'arcane-free-001')
      await expect(spin(C, 'daily_free', 'arcane-free-002')).rejects.toThrow('Daily spin limit')
      const dailyUses = await as('authenticated', C, `select * from public.arcane_daily_uses()`)
      expect(dailyUses.rows.find((row: { option_id: string }) => row.option_id === 'daily_free').uses).toBe(1)
    })
    it('claims a deterministic prize once and returns the stored claim on retry', async () => {
      await setBalance(A, 0, 0, 0)
      await db.exec(`update arcane_prizes set active = false;
        update arcane_prizes set active = true where id = 'currency:fragments:25'`)
      const outcome = await spin(A, 'daily_free', 'arcane-claim-001')
      expect(outcome.reward.name).toBe('25 Fragments')
      const claimed = await call(A, `public.claim_arcane_reward('${outcome.spinId}')`)
      expect(claimed.reward).toMatchObject({ duplicate: false, kind: 'fragments', amount: 25 })
      expect(claimed.wallet.fragments).toBe(25)
      const again = await call(A, `public.claim_arcane_reward('${outcome.spinId}')`)
      expect(again.replayed).toBe(true)
      expect(again.wallet.fragments).toBe(25)
      await db.exec(`update arcane_prizes set active = true`)
    })
    it('awards piece duplicates as fragments and protects private inventory', async () => {
      await setBalance(B, 0, 0, 0)
      await db.exec(`update arcane_prizes set active = false;
        update arcane_prizes set active = true where id = 'piece:dragon';
        insert into player_pieces (player_id, piece_id, quantity, acquisition_source)
          values ('${B}', 'dragon', 1, 'test') on conflict (player_id, piece_id) do nothing`)
      const outcome = await spin(B, 'daily_free', 'arcane-dup-001')
      const claimed = await call(B, `public.claim_arcane_reward('${outcome.spinId}')`)
      expect(claimed.reward).toMatchObject({ duplicate: true, compensationCurrency: 'fragments' })
      expect(Number(claimed.wallet.fragments)).toBeGreaterThan(0)
      await expect(as('authenticated', A, `select * from arcane_spins where player_id = '${B}'`)).resolves.toMatchObject({ rows: [] })
      await db.exec(`update arcane_prizes set active = true`)
    })
})
