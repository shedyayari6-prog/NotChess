import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { classicArmy, validateArmy } from '../src/army/rules'
import { beforeAll, describe, expect, it } from 'vitest'

const db = new PGlite()
const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b'
const rows = async (sql: string) => (await db.query<Record<string, unknown>>(sql)).rows
async function as(role: 'anon' | 'authenticated', uid: string, sql: string) {
  await db.exec(`set role ${role}; set test.uid = '${uid}'`)
  try { return await db.query(sql) } finally { await db.exec('reset role') }
}

beforeAll(async () => {
  // Minimal stand-in for what Supabase provides.
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;`)
  for (const f of ['20261208000000_accounts_collection', '20261209000000_armies', '20261210000000_matches', '20261211000000_economy', '20261211000000_hardening', '20261212000000_competitive', '20261213000000_ranked_experience', '20261214000000_sacreficer', '20261215000000_arcane_machine', '20261216000000_arcane_fragment_price', '20261217000000_bomber', '20261218000000_legendary_horses', '20261219000000_legendary_horse_artwork', '20261220000000_notpawn_pass', '20261221000000_notpawn_pass_themes', '20261222000000_piece_skins', '20261223000000_notpawn_golden_king', '20261224000000_dark_rook'])
    await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'))
  await db.exec(`insert into auth.users values ('${A}', '{"username":"Alice"}'), ('${B}', '{"username":"alice"}')`)
}, 30_000)

describe('database', () => {
  it('extends the existing skin catalog without replacing its palette cosmetics', async () => {
    expect(await rows(`select count(*)::int count from cosmetics where active and target_piece = '*' and palette is not null`))
      .toEqual([{ count: 4 }])
    expect(await rows(`select id, target_piece, unlock_method from cosmetics where image_url is not null`))
      .toEqual([{ id: 'goldenking', target_piece: 'k', unlock_method: 'pass' }])
  })
  it('seeds the Dark Rook (renamed from Sacreficer) and creates profiles with starter pieces only', async () => {
    expect(await rows(`select name from pieces where id = 'sacreficer'`)).toEqual([{ name: 'Dark Rook' }])
    expect((await rows('select * from pieces')).length).toBe(16)
    expect(await rows(`select deployment_class, artwork_url from pieces where id = 'sacreficer'`))
      .toEqual([{ deployment_class: 'rook', artwork_url: '/assets/pieces/special/mvp/Sacrificateur.png' }])
    expect(await rows(`select deployment_class, rarity, ability_type, artwork_url from pieces where id = 'bomber'`))
      .toEqual([{ deployment_class: 'pawn', rarity: 'epic', ability_type: 'triggered', artwork_url: '/assets/pieces/special/mvp/The Bomber.png' }])
    expect(await rows(`select deployment_class, rarity, movement_type, ability_type from pieces where id in ('shadowHorse', 'iceHorse') order by id`))
      .toEqual([
        { deployment_class: 'knight', rarity: 'legendary', movement_type: 'Knight', ability_type: 'triggered' },
        { deployment_class: 'knight', rarity: 'legendary', movement_type: 'Knight', ability_type: 'triggered' },
      ])
    expect(await rows(`select id, artwork_url from pieces where id in ('shadowHorse', 'iceHorse') order by id`))
      .toEqual([
        { id: 'iceHorse', artwork_url: '/assets/pieces/special/mvp/Ice Horse.png' },
        { id: 'shadowHorse', artwork_url: '/assets/pieces/special/mvp/Shadow Horse.png' },
      ])
    expect((await rows('select username from profiles order by id'))[0].username).toBe('alice')
    const owned = await rows(`select sum(quantity)::int n, count(*)::int kinds from player_pieces where player_id = '${A}'`)
    expect(owned[0]).toEqual({ n: 16, kinds: 6 })
  })
  it('shows players only their own rows', async () => {
    for (const t of ['profiles', 'player_stats', 'player_pieces']) {
      const key = t === 'profiles' ? 'id' : 'player_id'
      expect((await as('authenticated', A, `select * from ${t} where ${key} = '${B}'`)).rows).toEqual([])
      await expect(as('anon', '', `select * from ${t}`)).rejects.toThrow('permission denied')
    }
  })
  it('allows permitted profile edits on own row only', async () => {
    expect((await as('authenticated', A, `update profiles set display_name = 'A' where id = '${A}'`)).affectedRows).toBe(1)
    expect((await as('authenticated', A, `update profiles set display_name = 'x' where id = '${B}'`)).affectedRows).toBe(0)
  })
  it.each([
    `update profiles set level = 99`,
    `update player_stats set wins = 99`,
    `insert into player_pieces (player_id, piece_id, quantity, acquisition_source) values ('${A}', 'dragon', 1, 'x')`,
    `update player_pieces set quantity = 99`,
    `delete from player_pieces`,
    `update pieces set rarity = 'mythical'`,
  ])('rejects: %s', async (sql) => {
    await expect(as('authenticated', A, sql)).rejects.toThrow('permission denied')
  })
})

const arr = (a: (string | null)[]) => `array[${a.map((x) => (x ? `'${x}'` : 'null')).join(',')}]::text[]`
const army = (...edits: [number, string][]) => { const a = classicArmy(); edits.forEach(([i, p]) => (a[i] = p)); return a }
const save = (uid: string, slots: (string | null)[], id = 'null', name = 'Test') =>
  as('authenticated', uid, `select public.save_army(${id}, '${name}', ${arr(slots)}) as id`).then((r) => r.rows[0] as { id: string })

describe('armies', () => {
  beforeAll(async () => {
    await db.exec(`insert into player_pieces (player_id, piece_id, quantity, acquisition_source)
      select '${A}', id, 1, 'test' from pieces where is_special`)
  })
  const cases: [string, (string | null)[], string][] = [
    ['classic', classicArmy(), ''],
    ['four specials', army([3, 'dragon'], [2, 'phoenix'], [5, 'wizard'], [11, 'guardian']), ''],
    ['five specials', army([3, 'dragon'], [2, 'phoenix'], [5, 'wizard'], [11, 'guardian'], [12, 'teleporter']), 'four'],
    ['special in wrong slot', army([4, 'dragon']), 'fit'],
    ['two Kings', army([3, 'king']), 'fit'],
    ['duplicate special', army([2, 'phoenix'], [5, 'phoenix']), 'Only one'],
    ['too few', classicArmy().slice(1), '16'],
    ['empty slot', army().map((p, i) => (i === 7 ? null : p)), 'filled'],
    ['unknown piece', army([2, 'ghost']), 'fit'],
  ]
  it.each(cases)('database and client agree: %s', async (_, slots, error) => {
    const client = validateArmy(slots as string[], new Set(['dragon', 'phoenix', 'wizard', 'guardian', 'teleporter', 'iceMage', 'sacreficer', 'shadowHorse', 'iceHorse']))
    expect(client.length === 0).toBe(!error)
    if (!error) expect((await save(A, slots)).id).toBeTruthy()
    else await expect(save(A, slots)).rejects.toThrow(error)
  })
  it('rejects pieces the player does not own', async () => {
    await expect(save(B, army([3, 'dragon']))).rejects.toThrow('do not own')
  })
  it('accepts the Dark Rook only in a rook slot when owned', async () => {
    const slots = army([0, 'sacreficer'])
    expect(validateArmy(slots, new Set(['sacreficer']))).toEqual([])
    expect((await save(A, slots)).id).toBeTruthy()
    expect(validateArmy(army([1, 'sacreficer']), new Set(['sacreficer']))).toContain('Dark Rook does not fit slot 2')
  })
  it('accepts The Bomber only in a pawn slot when owned', async () => {
    const slots = army([8, 'bomber'])
    expect(validateArmy(slots, new Set(['bomber']))).toEqual([])
    expect((await save(A, slots)).id).toBeTruthy()
    expect(validateArmy(army([0, 'bomber']), new Set(['bomber']))).toContain('The Bomber does not fit slot 1')
  })
  it('accepts both Legendary Horses in Knight slots when owned', async () => {
    const slots = army([1, 'shadowHorse'], [6, 'iceHorse'])
    expect(validateArmy(slots, new Set(['shadowHorse', 'iceHorse']))).toEqual([])
    expect((await save(A, slots)).id).toBeTruthy()
    expect(validateArmy(army([0, 'shadowHorse']), new Set(['shadowHorse']))).toContain('Shadow Horse does not fit slot 1')
  })
  it('edits, duplicates, defaults and deletes', async () => {
    const { id } = await save(A, classicArmy(), 'null', 'Main')
    await save(A, army([3, 'dragon']), `'${id}'`, 'Renamed')
    expect(await rows(`select name, slot_position from armies a join army_slots s on s.army_id = a.id where a.id = '${id}' and piece_id = 'dragon'`)).toEqual([{ name: 'Renamed', slot_position: 3 }])
    const copy = (await as('authenticated', A, `select public.duplicate_army('${id}') as id`)).rows[0] as { id: string }
    for (const target of [id, copy.id]) await as('authenticated', A, `select public.set_default_army('${target}')`)
    expect(await rows(`select id from armies where user_id = '${A}' and is_default`)).toEqual([{ id: copy.id }])
    await as('authenticated', A, `select public.delete_army('${copy.id}')`)
    expect((await rows(`select count(*)::int n from army_slots where army_id = '${copy.id}'`))[0].n).toBe(0)
  })
  it('keeps armies private and writes server-side only', async () => {
    const { id } = await save(A, classicArmy())
    expect((await as('authenticated', B, 'select * from armies')).rows).toEqual([])
    expect((await as('authenticated', B, 'select * from army_slots')).rows).toEqual([])
    await expect(save(B, classicArmy(), `'${id}'`)).rejects.toThrow('not found')
    await expect(as('authenticated', B, `select public.delete_army('${id}')`)).rejects.toThrow('not found')
    await expect(as('authenticated', B, `select public.set_default_army('${id}')`)).rejects.toThrow('not found')
    for (const sql of [`insert into armies (user_id, name) values ('${B}', 'x')`, `update armies set name = 'x'`,
      `delete from armies`, `update army_slots set piece_id = 'dragon'`, `select public.validate_army('${A}', null)`])
      await expect(as('authenticated', B, sql)).rejects.toThrow('permission denied')
    await expect(as('anon', '', `select public.save_army(null, 'x', ${arr(classicArmy())})`)).rejects.toThrow('permission denied')
    await expect(as('anon', '', 'select * from armies')).rejects.toThrow('permission denied')
  })

  it('caps armies per player', async () => {
    const id = '00000000-0000-0000-0000-00000000000c'
    await db.exec(`insert into auth.users values ('${id}', '{"username":"cap"}')`)
    await db.exec(`insert into armies (user_id, name) select '${id}', 'a' || g from generate_series(1, 100) g`)
    await expect(db.exec(`insert into armies (user_id, name) values ('${id}', 'one too many')`)).rejects.toThrow('Army limit')
  })
})
