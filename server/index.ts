import { createHub } from './hub'
import { pgDb } from './db'

const need = (k: string) => process.env[k] || (() => { throw new Error(`${k} is not set`) })()
const url = need('SUPABASE_URL'), anon = need('SUPABASE_ANON_KEY')

const origins = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
if (process.env.NODE_ENV === 'production' && !origins.length) throw new Error('ALLOWED_ORIGINS must be set in production')

const hub = createHub({
  db: pgDb(need('DATABASE_URL')),
  graceMs: Number(process.env.GRACE_MS ?? 60_000),
  origins,
  async verify(token) {
    const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } })
    return res.ok ? { id: ((await res.json()) as { id: string }).id } : null
  },
})
hub.listen(Number(process.env.PORT ?? 8787)).then((p) => console.log(`NotChess server on :${p}`))
process.on('SIGTERM', () => hub.close().then(() => process.exit(0)))
