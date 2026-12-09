export interface User { id: string; email?: string; email_confirmed_at?: string }
export interface Deps {
  getUser(authorization: string): Promise<User | null>
  claim(id: string): Promise<boolean> // true only the first time
  release(id: string): Promise<void>
  send(msg: { to: string; subject: string; html: string }): Promise<unknown>
}
const html = `<div style="background:#101014;color:#f8fafc;padding:32px;font-family:Georgia,serif;border-top:6px solid #9333ea">
<h1 style="color:#facc15">Welcome to NotChess</h1>
<p>Your starter army of sixteen pieces is waiting in your collection.</p></div>`

// The recipient and content never come from the request body.
export async function handle(authorization: string | null, deps: Deps) {
  const user = authorization ? await deps.getUser(authorization) : null
  if (!user?.email) return { status: 401, body: { error: 'Sign in required' } }
  if (!user.email_confirmed_at) return { status: 403, body: { error: 'Verify your email first' } }
  if (!(await deps.claim(user.id))) return { status: 200, body: { sent: false } }
  try {
    await deps.send({ to: user.email, subject: 'Welcome to NotChess', html })
    return { status: 200, body: { sent: true } }
  } catch (error) {
    console.error(error)
    await deps.release(user.id)
    return { status: 502, body: { error: 'Email could not be sent' } }
  }
}
