# NotChess progress

## Phase 0: complete

- Stack: React 19, TypeScript 7, Vite 8, Tailwind 4, supabase-js 2 (exact versions in package-lock.json). Node 22.12+.
- Supabase: client prepared, **no project connected**; no tables or migrations; `supabase init` not yet run (no config.toml).
- Resend: server helper written, **not configured or tested**; no endpoint.
- Assets: organized; 12 special pieces, shop background and logo re-cropped from the reference sheet because the supplied crops were offset or cut off.
- Verified: typecheck, production build, dev server, desktop and 390px layouts, npm audit (0).

## Environment variables
| Name | File | Exposure |
|---|---|---|
| VITE_SUPABASE_URL | .env.local | browser |
| VITE_SUPABASE_PUBLISHABLE_KEY | .env.local | browser |
| RESEND_API_KEY | supabase/functions/.env | server only |
| EMAIL_FROM | supabase/functions/.env | server only |

## Remaining
- Provide credentials and run `supabase init` / `supabase link`.
- Clean transparent sprites; split UI icon sheets.
- Shared UI components (Button etc.) when first needed.

## Phase 1: complete, complete
- Features: local two-player chess with all standard rules, promotion picker, draw claims and automatic draws, history, captures, flip, new/restart, draw offer, resign.
- Added: `src/engine/*`, `src/hooks/useChessGame.ts`, `src/components/{Button,Dialog}.tsx`, `src/components/chess/*`, `src/pages/GamePage.tsx`.
- Modified: `src/main.tsx`, `package.json` (`npm test`). Removed: `HomePage.tsx`.
- Dependencies: chess.js; vitest (dev).
- Tests: 20 engine tests; typecheck and build; scripted browser run (checkmate, no moves after game end, promotion, draw offer, resign, 360px layout).

### Known limitations
- Draw claims apply to the position on the board, not to an announced next move.
- Dead positions: insufficient material only (not blocked positions).
- Draw offers and resignation are for the side to move.
- No saved games (reload resets).
- Pieces are temporary vector shapes.

## Phase 2: complete, complete
- Pieces and abilities: Teleporter, Guardian, Dragon, Phoenix, Wizard, Ice Mage.
- Engine: own move generator replaces chess.js at runtime (`chessEngine.ts` removed).
- Added: `engine/{pieces,board,abilities,notchess}.ts`, `parity.test.ts`, `specials.test.ts`, `components/chess/AbilityPanel.tsx`.
- Modified: `engine/types.ts`, `useChessGame.ts`, `Board.tsx`, `GamePage.tsx`, `MoveHistory.tsx`.
- Dependencies: none new; chess.js moved to dev.
- Tests: 38 pass (classic rules, chess.js parity, abilities); build; browser run of Telekinesis, Freeze, cooldown display, 360px width.

### Rule interpretations (owner to confirm)
- Any legal ability (King Exchange, Wizard block) prevents checkmate.
- Frozen pieces still give check.
- Guardian triggers automatically; a capture that would then leave the attacker in check is illegal.
- Cooldown/countdown N ends at the owner's Nth following turn start.
- Phoenix is lost if returning would check the enemy King.
- Teleporter cannot be swapped onto its promotion rank; promoted specials lose their ability.

### Known limitations
- The army picker is a temporary fixed preset (army rules are Phase 4).
- Ability animations are simple pulses.
- Long-game performance not measured (state is replayed on each action).

## Phase 3: code complete (setup still pending), **not yet run against a real Supabase project**
- Features: register, verify, log in/out, recovery, protected routes, profile (preset avatars), collection with filters, sorting and details, one-time welcome email.
- Migration `20261208000000_accounts_collection.sql`: `profiles`, `player_stats`, `pieces`, `player_pieces`; RLS on all; signup trigger grants the 16 standard pieces; specials stay locked. The Sacreficer rook is added by `20261214000000_sacreficer.sql`.
- Policies: own-row reads; update own username/display name/avatar only; catalog read-only; no client writes to stats or ownership.
- Edge Function: `send-welcome`. Templates: `supabase/templates/`.
- Added: `App.tsx`, `data/catalog.ts`, `services/account.ts`, `hooks/useAuth.tsx`, account pages, `utils/collection.ts`, `vercel.json`, tests.
- Modified: `main.tsx`, `AppLayout.tsx`, `GamePage.tsx`, `pieces.ts`, `tsconfig.json`, `package.json` (fixed a broken entry from Phase 2).
- Dependencies: react-router; @electric-sql/pglite (dev).
- Tests: 50 pass (incl. RLS on local Postgres with a stubbed `auth` schema, email handler); mocked-backend browser run; build.
- Env: unchanged from the table above. Supabase supplies the function's SUPABASE_* values.

### Setup
1. Fill `.env.local`.
2. `npx supabase init`, `npx supabase link`, `npx supabase db push`.
3. `npx supabase secrets set RESEND_API_KEY=... EMAIL_FROM=...`, then `npx supabase functions deploy send-welcome`.
4. Dashboard, Authentication: enable email confirmation; set Site URL; allow `<site>/profile` and `<site>/reset-password` redirects; custom SMTP (smtp.resend.com, 465, user `resend`, password = API key); paste the two templates.

### Known limitations
- Real registration, emails, duplicate address, recovery link and session expiry untested.
- No avatar upload. Stats stay zero until matches are recorded.
- (Resolved in Phase 4.)

## Phase 4: army builder, code complete, **not yet run against a real Supabase project**
- Features: army list (create, edit, rename, duplicate, delete with confirmation, default), builder with 8x8 formation, slot compatibility, owned/locked pieces, drag and drop, `16/16` and `n/4` counters, live messages, piece details. The local game can now use a saved army per side (default army preselected) or Classic/Demo.
- Rules: 16 slots (0-7 Rook, Knight, Bishop, Queen, King, Bishop, Knight, Rook; 8-15 pawns), one King, at most four specials, one of each special, specials must be owned. Standard pieces are always available.
- Migration `20261209000000_armies.sql`: `armies`, `army_slots`, RLS (read own only), partial unique index for one default per player. All writes go through `save_army`, `duplicate_army`, `set_default_army`, `delete_army`, which validate in `validate_army` in one transaction. Clients have no direct write access.
- Added: `army/rules.ts` (UI-side mirror), `services/armies.ts`, `ArmiesPage`, `ArmyBuilderPage`, tests. Modified: `App.tsx`, `AppLayout.tsx`, `GamePage.tsx`.
- Tests: 64 pass, including rule parity between database and client, and two-user RLS, direct-write and anonymous rejection on local Postgres; mocked-backend browser run (desktop and 390px); build.
- Manual steps: `npx supabase db push` for the new migration. Nothing else.
- Known limitations: army data is untested against live Supabase; armies are only saved when valid, so there are no drafts; the formation preview shows empty ranks 3-8; the "Demo" army has four specials (was five); duplicate/delete are not unit-tested in the browser beyond the RPC call.

## Phase 5: online multiplayer, code complete, **not yet run against real Supabase or a deployed host**
- Features: Casual, Ranked, Friend rooms, Classic Chess option; queue with cancel; server-side army re-validation; live synced board, abilities, history; server clocks (5+3, 10+5, 15+10); reconnect and grace-period abandonment; resign, draw offer/accept/decline, draw claims; match recovery after restart; lobby, match screen and result dialog.
- Migration `20261210000000_matches.sql`: `matches`, `match_players`, `match_moves`, RLS (members read only, no client writes). Not created: `match_queue`, `private_rooms`, `match_effects` (in memory / derived; see docs/MULTIPLAYER.md).
- Added: `server/*`, `src/online/protocol.ts`, `hooks/useOnline.ts`, `pages/OnlinePage.tsx`, `Dockerfile`, `docs/MULTIPLAYER.md`. Modified: `useChessGame.ts` (optional online mode), `types.ts` (timeout, abandonment), `App.tsx`, `AppLayout.tsx`, `package.json`, env examples.
- Dependencies: ws, pg, tsx (runtime); @types/ws, @types/pg (dev).
- Tests: 76 pass, 12 of them multiplayer with real WebSocket clients on local Postgres (full game, queue, rooms, invalid/unauthorized actions, abilities, army ownership, clocks, reconnect, resign/draw, restart recovery, simultaneous moves, RLS). A scripted two-browser run (separate sessions) against the real server code played moves, rejected a wrong-turn click, survived a refresh and resigned. Server typecheck and build pass.
- Env: see `server/.env.example`; frontend adds `VITE_MULTIPLAYER_URL`.
- Known limitations: untested with real Supabase auth tokens, `pg` against Supabase, or TLS hosting; single server instance only; army is chosen in the lobby and shown on the match screen (no separate pre-match confirmation); queue is first-come with no rating; no rate limiting beyond 16 KB messages; draw offers are not persisted across restarts; finished matches are not browsable yet; no stats/rating updates; both players offline together: the one who left first loses.

## Phase 8: polish and release prep (partial, see scope)
**Scope note:** Phases 6 and 7 (Gold/Gems, packs, crafting, missions, ratings, leaderboards, tournaments, seasonal rewards) were never specified or built in this project, so their review, testing and animations are **not done**. Phase 8 covers Phases 0-5.
- Added: Settings page (sound, music, motion, legal-move dots, auto-queen, password change, logout, privacy text, reset), synthesised sounds and ambient music, `useGameSounds`, `ErrorBoundary`, lazy-loaded pages, page fade, motion preferences, README, `docs/DEPLOYMENT.md`.
- Security fixes: server drops sockets that never authenticate (10 s), limits messages (30/s) and tabs (5/user), rejects non-object JSON, requires `ALLOWED_ORIGINS` in production; 100-army cap per player (trigger); CSP and security headers; client ignores malformed server messages and refuses `ws://` from an https page.
- Reviewed, no change needed: RLS on all tables, SECURITY DEFINER functions (fixed search_path, execute revoked), engine-side move/ability/cooldown validation, `ply` duplicate protection, server-owned clocks and results, no secrets in the bundle.
- Performance: one engine replay reused per render (cache), board lookup map, route-level code splitting (main bundle about 98 kB gzip), immutable-cached assets.
- Tests: 79 pass; builds; real-browser checks of settings persistence, no horizontal overflow at 360/768/1280 px, no CSP violations on the production build.
- Not done: sounds untested by ear; art PNGs not converted (about 2.5 MB); no pack/reward animations (no such features); privacy settings informational only; no account deletion; no load tests; nothing run against real Supabase, Resend or a host.

## Visual redesign (Clash Royale-inspired), complete for existing features
- Design system in `src/styles/index.css`: panels, 3D buttons (purple, gold, danger), chips, rarity frames (common to mythical, mythical animated), board frame and square gradients, capture burst, check glow, victory title. Components: `Button`, `Dialog`, `Field`, `ui/PieceCard`, `ui/PlayerBar`.
- New: main menu (`HomePage`, now at `/`; local game moved to `/play`), bottom tab bar on phones and top bar on desktop, per-page illustrated backgrounds, card-style Collection (chips, rarity cards, detail card), Army Builder (cards, special-piece gem meter, clearer error panels), battlefield (framed board, player bars, clocks, victory/defeat dialog), restyled Settings, Profile, Auth, Armies, Online lobby.
- All game logic, server, database and engine code untouched (79 tests pass; full two-browser multiplayer run repeated through the new UI).
- **Not redesigned because the features do not exist** (Phases 6-7 were never built): Gold/Gems counters, rank badge and progress, Shop, reward packs and opening animations, crafting, Missions, Leaderboard, match history, tournaments, seasonal rewards, notifications. The menu shows Shop, Missions and Leaderboard as locked "Coming soon" tiles; nothing is faked.
- Limits: backgrounds are low-resolution concept crops (about 240 px wide) shown blurred behind gradients; icons are emoji; standard pieces are still vector shapes; no particle effects beyond CSS glows; sounds unchanged; visuals checked in headless Chromium only.
