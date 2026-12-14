import { constantTimeEqual } from './timing'
import { getSession, withRefreshedSession, type SessionCookieOptions } from './cookies'
import { validateCSRFToken } from './csrf'
import type { ScaleMuleServer } from './client'
import { ScaleMuleApiError } from '../types'

const COOKIE = 'sm_export_intent'
const TTL = 600
const encoder = new TextEncoder()

// No account, session, token or user-supplied redirect is placed in the intent.
// The API key stays server-side. Rotating it invalidates pending intents.
async function signature(key: CryptoKey, values: string[]) {
  const data = encoder.encode(JSON.stringify(['scalemule:account-export:v1', ...values]))
  const mac = await crypto.subtle.sign('HMAC', key, data)
  return Array.from(new Uint8Array(mac), b => b.toString(16).padStart(2, '0')).join('')
}

function error(code: string, message: string, status: number) {
  return Response.json({ success: false, error: { code, message } }, { status })
}

// A credential refresh preserves the Auth session ID and creation time. Require
// a *new* sign-in after the export intent, including the normal provider/MFA
// checks. The cookie's claimed user ID and any request body are never authority.
export async function accountExport(
  request: Request,
  start: boolean,
  sm: ScaleMuleServer,
  apiKey: string | undefined,
  options: SessionCookieOptions,
): Promise<Response> {
  if (validateCSRFToken(request)) return error('CSRF_ERROR', 'Refresh this page and try again.', 403)
  if (!apiKey?.startsWith('sm_sk_')) return error('EXPORT_UNAVAILABLE', 'Export is not configured.', 503)
  const session = await getSession({ allowBearer: false })
  if (!session) return error('UNAUTHORIZED', 'Sign in to export your account.', 401)
  const secure = process.env.NODE_ENV === 'production' || options.secure
  const cookie = (value: string) => COOKIE + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
    (value ? TTL : 0) + (secure ? '; Secure' : '')
  let rotated: string | undefined
  const onTokenRotated = (value: string) => { rotated = value }
  const finish = (response: Response) => {
    if (rotated) {
      const fresh = withRefreshedSession(rotated, session.userId, {}, options)
      for (const value of fresh.headers.getSetCookie()) response.headers.append('Set-Cookie', value)
    }
    return response
  }
  const refused = () => {
    const response = error('REAUTHENTICATION_REQUIRED', 'Start again and sign in to the same account to download your data.', 403)
    response.headers.append('Set-Cookie', cookie(''))
    return finish(response)
  }

  let response: Response
  try {
    const intent = request.headers.get('cookie')?.split(';').map(p => p.trim()).find(p => p.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || ''
    const [issued, previous, mac] = intent.split('.')
    const now = Date.now()
    if (!start && (!/^\d{13}\.[0-9a-f]{64}\.[0-9a-f]{64}$/.test(intent) ||
        Number(issued) > now || now - Number(issued) > TTL * 1000)) return refused()
    const key = await crypto.subtle.importKey('raw', encoder.encode(apiKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    const user = await sm.user.exportIdentity(session.sessionToken, onTokenRotated)
    if (!user?.id || user.id !== session.userId || user.status !== 'active') return refused()
    if (!start && !constantTimeEqual(mac, await signature(key, ['intent', user.id, issued, previous]))) return refused()
    const listed = await sm.user.exportSessions(rotated || session.sessionToken, onTokenRotated)
    const current = listed.sessions.filter(s => s.is_current === true)
    if (current.length !== 1 || !current[0].id) return refused()
    const fingerprint = await signature(key, ['session', current[0].id])
    if (start) {
      const time = String(Date.now())
      const seal = await signature(key, ['intent', user.id, time, fingerprint])
      response = Response.json({ success: true, data: { expires_in: TTL } })
      response.headers.append('Set-Cookie', cookie([time, fingerprint, seal].join('.')))
    } else {
      const signedIn = Date.parse(current[0].created_at)
      if (!Number.isFinite(signedIn) || signedIn <= Number(issued) || signedIn > Date.now() ||
          constantTimeEqual(previous, fingerprint)) return refused()
      const data = await sm.user.readAccountExport(rotated || session.sessionToken, onTokenRotated)
      const result = projectAccountExport(data, user.id)
      if (!result) return refused()
      response = Response.json({ success: true, data: result })
      response.headers.append('Set-Cookie', cookie(''))
    }
  } catch (err) {
    if (err instanceof ScaleMuleApiError && err.status === 401) return refused()
    // Do not expose upstream messages, account data or session metadata to telemetry.
    response = error('EXPORT_UNAVAILABLE', 'Account export is unavailable. Try again later.', 503)
  }
  return finish(response)
}

type RecordData = Record<string, unknown>
function fields(row: unknown, names: string[]) {
  if (!row || typeof row !== 'object') throw new Error('Invalid export record')
  const result: RecordData = {}
  for (const name of names) {
    const value = (row as RecordData)[name]
    if (value !== null && (name.endsWith('_verified') ? typeof value !== 'boolean' : typeof value !== 'string')) throw new Error('Invalid export field')
    result[name] = value
  }
  return result
}

// Project only Auth's documented account fields. Never download credentials,
// identifiers for sessions, potentially signed avatar URLs or future extras.
function projectAccountExport(data: RecordData, id: string) {
  if (!Array.isArray(data.sessions) || !Array.isArray(data.oauth_providers) ||
      typeof data.exported_at !== 'string' || !Number.isFinite(Date.parse(data.exported_at))) return null
  const user = fields(data.user, ['id', 'email', 'email_verified', 'phone', 'phone_verified', 'full_name', 'username', 'status', 'created_at'])
  if (user.id !== id || user.status !== 'active') return null
  return {
    user,
    sessions: data.sessions.map(s => fields(s, ['ip_address', 'user_agent', 'created_at', 'expires_at'])),
    oauth_providers: data.oauth_providers.map(p => fields(p, ['provider', 'provider_email', 'linked_at'])),
    exported_at: data.exported_at,
  }
}
