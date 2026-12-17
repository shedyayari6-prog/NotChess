# Deployment checklist

## 1. Supabase
- [ ] Create the project. `npx supabase init`, `link`, then `npx supabase db push` (4 migrations: accounts, armies, matches, hardening).
- [ ] Auth: enable email confirmation; set Site URL; allow redirects `<site>/profile` and `<site>/reset-password`.
- [ ] Auth confirmation, recovery, and other Supabase Auth emails use Supabase's configured SMTP provider. In **Authentication → SMTP Settings**, enable custom SMTP and enter Resend host `smtp.resend.com`, port `465`, username `resend`, password = Resend API key, plus a verified sender email and sender name. Paste the templates in `supabase/templates/*`.
- [ ] Verify the sender domain in Resend. Separately set `RESEND_API_KEY` and `EMAIL_FROM` as Supabase Edge Function secrets and deploy `send-welcome`; these are used only for NotChess's post-verification welcome email, not Supabase Auth emails.
- [ ] Use DATABASE_URL and service-role keys only on the multiplayer server and Edge Functions.

## 2. Multiplayer server (persistent host, one instance)
- [ ] Build the root `Dockerfile` (or `npm ci --omit=dev && npm run server`).
- [ ] Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DATABASE_URL`, `ALLOWED_ORIGINS=https://<site>` (required in production), optional `PORT`, `GRACE_MS`.
- [ ] Put TLS in front (wss). Health check: `GET /health`.
- [ ] Do not run more than one copy.

## 3. Frontend (Vercel)
- [ ] Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_MULTIPLAYER_URL=wss://<server>`.
- [ ] `vercel.json` provides routing, security headers and a CSP. If Supabase project or asset hosts change, update `img-src` for Storage images and `connect-src` for API calls.

## 4. Smoke test after deploy
Register, verify email, log in, build an army, queue two accounts (normal and private window), play a few moves, resign, refresh mid-match, reset password.

## Maintenance
New migrations go in `supabase/migrations` (never edit applied ones). Run `npm test` before each release. Rotate keys if leaked. Back up Postgres.
