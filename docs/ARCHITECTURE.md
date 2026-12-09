# Architecture

## Layout
- `src/pages`, `layouts`, `components`: UI
- `src/services`: all data access; UI never queries Supabase directly
- `src/lib`: client setup. `hooks`, `types`, `utils`, `styles` as named
- `public/assets`: `pieces`, `boards`, `backgrounds`, `ui`, `effects`
- `supabase/migrations`, `supabase/functions` (`_shared` for server helpers)
- `docs/art`: reference sheet and asset manifest (not shipped)

## Decisions
- Tailwind 4: theme tokens live in `src/styles/index.css` (no tailwind.config).
- Supabase client is lazy so the app runs without credentials.
- Only the publishable (or legacy anon) key goes in the browser. Never service-role. Every future table needs Row Level Security.
- Resend is called with `fetch` from Edge Functions (no SDK). Any future endpoint must authenticate callers and fix recipients/templates server-side.
- Supabase Auth emails are separate: set Resend as custom SMTP in the Supabase dashboard.
- Multiplayer: separate Node service later, server-authoritative moves.
- No router yet; add with the second page.
- Vercel: Vite preset, output `dist`.

## Engine (`src/engine`)
- `pieces.ts` definitions; `board.ts` movement and attacks; `abilities.ts` targeting and execution; `notchess.ts` turns, effects, King safety, results; `types.ts` contract.
- State is derived by replaying the action list. Pieces keep stable IDs (starting square).
- Effects (cooldown, frozen, resurrect) tick on the owner's turn start or end. Used-once is the piece's `reborn` flag (Guardian is simply removed).
- Legality is always judged on the actual outcome, including Guardian interception.
- chess.js is test-only: the reference for classic-rule parity.
- New piece: add a `Kind` and a definition. A new behaviour also needs its trait handled in the engine.

## Multiplayer
See `docs/MULTIPLAYER.md`. `useChessGame(setup, online?)` is the one game hook: offline it keeps moves locally, online it sends actions to the server and renders the server's list.
