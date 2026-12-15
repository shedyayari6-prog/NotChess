import type { Db } from './db'
import type { Action, Color, Result, Setup } from '../src/engine/types'
import type { Mode, TimeControl } from '../src/online/protocol'
import type { EquippedVisuals, PieceVisual, SkinTarget } from '../src/skins/types'

export interface Match {
  id: string; mode: Mode; classic: boolean; tc: TimeControl; setup: Setup
  players: Record<Color, { id: string; name: string; army: string[]; visuals: EquippedVisuals }>
  actions: Action[]; clock: { w: number; b: number; since: number }
  result?: Result; drawOffer?: Color; offline: Partial<Record<Color, number>>
}

export async function createMatch(db: Db, m: Match) {
  await db.tx(async (q) => {
    await q(`insert into matches (id, mode, classic, time_control, setup, white_ms, black_ms, turn_started_ms) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [m.id, m.mode, m.classic, m.tc, JSON.stringify(m.setup), m.clock.w, m.clock.b, m.clock.since])
    for (const c of ['w', 'b'] as const)
      await q(`insert into match_players (match_id, color, player_id, army, visuals) values ($1,$2,$3,$4,$5)`,
        [m.id, c, m.players[c].id, JSON.stringify(m.players[c].army), JSON.stringify(m.players[c].visuals)])
  })
}
export const saveMove = (db: Db, m: Match, ply: number, notation: string) => db.tx(async (q) => {
  await q(`insert into match_moves (match_id, ply, action, notation) values ($1,$2,$3,$4)`, [m.id, ply, JSON.stringify(m.actions[ply]), notation])
  await q(`update matches set white_ms=$2, black_ms=$3, turn_started_ms=$4 where id=$1`, [m.id, m.clock.w, m.clock.b, m.clock.since])
})
export const finishMatch = (db: Db, id: string, r: Result) => db.tx(async (q) => {
  const finished = await q<{ mode: string }>(
    `update matches set status='finished', winner=$2, result_reason=$3, finished_at=now()
      where id=$1 and status='active' returning mode`,
    [id, r.winner, r.reason],
  )
  if (finished[0]) {
    if (finished[0].mode === 'ranked') await q(`select public.process_ranked($1)`, [id])
    await q(`select public.award_match($1)`, [id])
  }
})

export async function reconcileRanked(db: Db) {
  const pending = await db.query<{ id: string }>(`
    select m.id from matches m
    where m.mode = 'ranked' and m.status = 'finished'
      and not (m.result_reason = 'agreement' and
        (select count(*) from match_moves mm where mm.match_id = m.id) < 4)
      and not exists (select 1 from rating_history h where h.match_id = m.id)
    order by m.finished_at nulls first, m.created_at, m.id
  `)
  for (const { id } of pending) await db.tx(async (q) => {
    const match = await q<{ id: string }>(
      `select id from matches where id = $1 and mode = 'ranked' and status = 'finished' for update`, [id])
    if (match.length) await q(`select public.process_ranked($1)`, [id])
  })
}

export async function loadActive(db: Db, now: number): Promise<Match[]> {
  const rows = await db.query<any>(`select * from matches where status = 'active'`)
  return Promise.all(rows.map(async (r) => {
    const players = await db.query<any>(`select mp.color, mp.player_id id, mp.army, mp.visuals, p.display_name name
      from match_players mp join profiles p on p.id = mp.player_id where match_id = $1`, [r.id])
    const moves = await db.query<any>(`select action from match_moves where match_id = $1 order by ply`, [r.id])
    return {
      id: r.id, mode: r.mode, classic: r.classic, tc: r.time_control, setup: r.setup,
      players: Object.fromEntries(players.map((p) => [p.color, {
        id: p.id, name: p.name, army: p.army, visuals: p.visuals ?? {},
      }])) as Match['players'],
      actions: moves.map((x) => x.action), clock: { w: r.white_ms, b: r.black_ms, since: now }, // downtime is not charged
      offline: { w: now, b: now },
    }
  }))
}

/** Loads the army the player owns and re-runs the database's army rules. */
export async function loadValidArmy(db: Db, playerId: string, armyId: string): Promise<string[]> {
  const rows = await db.query<{ slots: string[] }>(
    `select array_agg(s.piece_id order by s.slot_position) slots from armies a join army_slots s on s.army_id = a.id where a.id = $1 and a.user_id = $2`, [armyId, playerId])
  if (!rows[0]?.slots) throw new Error('Army not found')
  await db.query(`select public.validate_army($1, $2::text[])`, [playerId, rows[0].slots])
  return rows[0].slots
}
export const displayName = async (db: Db, id: string) => (await db.query<{ n: string }>(`select display_name n from profiles where id = $1`, [id]))[0]?.n ?? 'Player'

export async function loadPlayerVisuals(db: Db, playerId: string): Promise<EquippedVisuals> {
  const rows = await db.query<{
    target_piece: SkinTarget; id: string; name: string; imageUrl: string | null; palette: PieceVisual['palette']
  }>(`select e.target_piece, c.id, c.name, c.image_url as "imageUrl", c.palette
    from public.player_equipped_skins e
    join public.cosmetics c on c.id = e.cosmetic_id
    where e.player_id = $1`, [playerId])
  return Object.fromEntries(rows.map(({ target_piece, id, name, imageUrl, palette }) => [
    target_piece, { id, name, imageUrl, palette },
  ])) as EquippedVisuals
}
