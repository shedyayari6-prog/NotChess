# Multiplayer

## Architecture
- `server/` is a separate persistent Node service (WebSocket + `/health`). It must **not** run on Vercel serverless. Use any host with long-lived processes (Fly.io, Railway, Render, a VPS); the `Dockerfile` is ready.
- The server imports the same engine (`src/engine`) and army rules as the browser. It re-validates every action, army and turn; clients only send intentions.
- State lives in Postgres: `matches` (clocks, result), `match_players` (armies used), `match_moves` (one row per action, primary key = no duplicate/racing moves). The engine state is replayed from the stored actions, so `match_effects` is not needed.
- The matchmaking queue and private rooms are in memory and tied to a live socket (disconnect = removed). They are not persisted.
- Supabase Realtime is not used. Supabase RLS lets players read only their own matches.
- **Run one server instance** (in-memory hub). Scaling out needs a shared queue/pub-sub.

## Protocol
Client: `auth`, `queue`, `cancel`, `room.create`, `room.join`, `move {ply, action}`, `resign`, `draw.offer|accept|decline`, `claim`. Server: `ready`, `queued`, `cancelled`, `room`, `state`, `error`. Types: `src/online/protocol.ts`. `ply` must equal the number of actions the client has seen, so duplicates and stale submissions are rejected.

## Clocks, disconnects
5+3, 10+5, 15+10. The server stores remaining time and checks flags on every move and every 500 ms. A disconnected player's clock keeps running. If they have not returned within `GRACE_MS` (default 60 s) they lose by abandonment. Server downtime is not charged to either clock; after a restart both players get a fresh grace period.

## Run locally
1. Apply migrations (`npx supabase db push`).
2. Copy `server/.env.example` to `server/.env` values into your shell (SUPABASE_URL, SUPABASE_ANON_KEY, DATABASE_URL).
3. `npm run server` (or `npm run dev:server`), then `npm run dev` with `VITE_MULTIPLAYER_URL=ws://localhost:8787`.
4. Two accounts: sign in as user 1 in a normal window and user 2 in a private window (separate sessions). Both open **Online**, choose Casual Clash with the same time control (or create a room in one and join with the code in the other).

## Deploy
Build the image from the repo root, set the variables from `server/.env.example`, expose the port, point the health check at `/health`, and set `VITE_MULTIPLAYER_URL=wss://<host>` on Vercel. Set `ALLOWED_ORIGINS` to the site URL. Use TLS in front of the server.
