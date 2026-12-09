import { afterEach, expect, it, vi } from 'vitest'
import { sendEmail } from './functions/_shared/email'
import { handle, type Deps } from './functions/send-welcome/handler'

const msg = { to: 'a@b.co', subject: 's', html: 'h' }
const env = (vars: Record<string, string>) => vi.stubGlobal('Deno', { env: { get: (k: string) => vars[k] } })
const deps = (over: Partial<Deps> = {}): Deps => ({
  getUser: async () => ({ id: '1', email: 'a@b.co', email_confirmed_at: 'now' }),
  claim: async () => true, release: vi.fn(async () => {}), send: vi.fn(async () => {}), ...over,
})
afterEach(() => vi.unstubAllGlobals())

it('rejects anonymous and unverified callers; sends once', async () => {
  expect((await handle(null, deps())).status).toBe(401)
  expect((await handle('t', deps({ getUser: async () => ({ id: '1', email: 'a@b.co' }) }))).status).toBe(403)
  const again = deps({ claim: async () => false })
  await handle('t', again)
  expect(again.send).not.toHaveBeenCalled()
})
it('handles a missing key and delivery failures', async () => {
  env({})
  await expect(sendEmail(msg)).rejects.toThrow('not set')
  env({ RESEND_API_KEY: 'test', EMAIL_FROM: 'x@y.z' })
  vi.stubGlobal('fetch', async () => new Response('no', { status: 500 }))
  await expect(sendEmail(msg)).rejects.toThrow('500')
  const d = deps({ send: sendEmail })
  expect((await handle('t', d)).status).toBe(502)
  expect(d.release).toHaveBeenCalled()
})
