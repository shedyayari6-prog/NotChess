# NotChess

Collectible chess variant: React + TypeScript + Vite + Tailwind frontend, Supabase (auth, Postgres), a separate Node WebSocket server for multiplayer, Resend for email.

```
npm install
cp .env.example .env.local        # fill Supabase values
npm run dev                       # frontend
npm run server                    # multiplayer server (needs server/.env.example variables)
npm test && npm run build && npm run typecheck:server
```
Docs: `docs/ARCHITECTURE.md`, `docs/MULTIPLAYER.md`, `docs/DEPLOYMENT.md`, `PROJECT_PROGRESS.md`.
