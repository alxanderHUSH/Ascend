/** Shared helpers for the server functions. Files starting with "_" are not deployed as routes. */

// Public project values (same as the app's VITE_ variables); can be overridden by env.
export const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://mlovjjgrqnsedjvglrcl.supabase.co'
export const SUPABASE_KEY =
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_u65KFkPPc5V-tcYyoE3xqg_13XUAa3t'

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

/** Verifies the caller's Supabase session. Returns the token and user id, or an error response. */
export async function signedInUser(request: Request): Promise<{ token: string; id: string } | Response> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Sign in to Ascend (Profile → Account & sync) first.' }, 401)
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) return json({ error: 'Your session expired. Sign in again under Profile.' }, 401)
    const { id } = (await r.json()) as { id?: string }
    if (!id) return json({ error: 'Your session expired. Sign in again under Profile.' }, 401)
    return { token, id }
  } catch {
    return json({ error: 'Could not verify your sign-in. Try again.' }, 502)
  }
}

/** Calls a Postgres function through PostgREST, as the user (token) or anonymously. */
export async function rpc<T>(fn: string, args: Record<string, unknown>, token?: string): Promise<{ data?: T; error?: string; status: number }> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${token ?? SUPABASE_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
  })
  const text = await r.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }
  if (!r.ok) return { error: (body as { message?: string })?.message ?? String(body), status: r.status }
  return { data: body as T, status: r.status }
}
