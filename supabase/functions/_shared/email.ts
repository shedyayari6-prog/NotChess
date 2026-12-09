// Server only (Supabase Edge Functions, Deno). Never import from src/.
// No HTTP endpoint yet, so it cannot be abused as an open mail relay.
export async function sendEmail(msg: { to: string; subject: string; html: string }) {
  const apiKey = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('EMAIL_FROM')
  if (!apiKey || !from) throw new Error('RESEND_API_KEY or EMAIL_FROM is not set')

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, ...msg }),
  })
  if (!res.ok) throw new Error(`Resend failed (${res.status}): ${await res.text()}`)
  return (await res.json()) as { id: string }
}
