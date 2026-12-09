import { sendEmail } from '../_shared/email.ts'
import { handle } from './handler.ts'

const url = Deno.env.get('SUPABASE_URL')!
const anon = Deno.env.get('SUPABASE_ANON_KEY')!
const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }

async function patch(query: string, welcomed_at: string | null) {
  const res = await fetch(`${url}/rest/v1/profiles?${query}`, {
    method: 'PATCH',
    headers: { apikey: service, Authorization: `Bearer ${service}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ welcomed_at }),
  })
  if (!res.ok) throw new Error(`Profile update failed (${res.status})`)
  return (await res.json()) as unknown[]
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response(null, { status: req.method === 'OPTIONS' ? 204 : 405, headers: cors })
  const { status, body } = await handle(req.headers.get('Authorization'), {
    async getUser(authorization) {
      const res = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: authorization } })
      return res.ok ? await res.json() : null
    },
    claim: async (id) => (await patch(`id=eq.${id}&welcomed_at=is.null`, new Date().toISOString())).length > 0,
    release: async (id) => { await patch(`id=eq.${id}`, null) },
    send: sendEmail,
  })
  return Response.json(body, { status, headers: cors })
})
