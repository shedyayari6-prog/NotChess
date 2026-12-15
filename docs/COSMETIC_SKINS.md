# Piece skins

Piece skins are visual-only entries in the existing `public.cosmetics` catalog. Ownership remains in `public.player_cosmetics`; the equipped appearance is saved per player and piece target in `public.player_equipped_skins`. Match-start appearance snapshots are stored in `public.match_players.visuals`.

## Apply the migration

Apply `supabase/migrations/20261222000000_piece_skins.sql` after the existing migrations, using the Supabase CLI linked to this project or the Supabase SQL editor. No Storage bucket existed when the connected project was inspected; the four existing skins are palette-only and remain available as universal skins.

The migration adds:

- `target_piece`: `*` for universal skins, one of `k/q/r/b/n/p` for a standard piece, or an existing special-piece ID such as `dragon` or `iceMage`.
- `image_url`: optional public artwork URL. Special-piece-targeted skins require an image URL.
- `unlock_method`: `shop`, `pack`, `mission`, `pass`, `event`, or `grant`.
- A secure, ownership-checked equip RPC and private per-player equipment rows.

To use uploaded artwork, create a public `piece-skins` bucket in Supabase Storage, upload the image, and set `image_url` to its public URL. A bucket is not created by this migration.

## Add a targeted shop skin

Set `image_url` to the URL returned by Supabase Storage. Use a new ID rather than changing the target of an existing universal skin.

```sql
insert into public.cosmetics (
  id, name, description, rarity, price_currency, price, palette,
  target_piece, image_url, unlock_method, sort, active
) values (
  'golden_queen', 'Golden Queen', 'A gilded look for the Queen.',
  'epic', 'gems', 250, null,
  'q', 'https://YOUR_PROJECT.supabase.co/storage/v1/object/public/piece-skins/golden-queen.png',
  'shop', 20, true
);
```

For a special-piece skin, use the exact special piece ID (for example `dragon`), and provide its own image URL. Targeted standard skins cannot be equipped on special pieces; special skins cannot be equipped on a different special piece.

Existing palette-only skins with `target_piece = '*'` apply to standard pieces. To recolor a special piece, use an image-backed skin targeted at that exact special-piece ID; a universal image-backed skin can also apply to specials. Universal skins can be equipped globally or assigned as a per-piece override. Purchase and ownership continue to use the existing shop/reward RPCs and `player_cosmetics` inventory. Only `unlock_method = 'shop'` entries are purchasable through the shop.

The army builder's appearance controls save to the player's equipment, separately from the army's 16 slots. Skins are captured when a multiplayer match starts and do not change during that match. The engine, server move validation, piece abilities, and four-special-piece limit do not read skin data.
