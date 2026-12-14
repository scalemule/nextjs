/** Cookie-authenticated transport for browser SDK data calls. */
import { getSession, withSession, withRefreshedSession, clearSession, type SessionCookieOptions } from './cookies'
import { resolveGatewayUrl, type ServerConfig } from './client'

export interface BrowserProxyConfig {
  client?: Partial<ServerConfig>
  cookies?: SessionCookieOptions
  /** Publishable application key. Never use a secret key for the browser proxy. */
  publishableKey?: string
  /** Must match the browser realtime gateway so tickets use the same Redis pool. */
  browserGatewayUrl?: string
  /**
   * Extra gateway services this application's own browser may reach through
   * the cookie proxy, by the name after `/v1/` (for example
   * `['agent-projects', 'workspaces', 'agents']`). Default: none.
   *
   * Name only the services your pages call. Every operation the gateway lets a
   * signed-in person perform on a named service becomes reachable from your
   * pages, so a script injected into a page could call it too. The same
   * same-origin, publishable-key and session checks apply as for the built-in
   * services. Names are lower-case letters, digits and hyphens; `auth`,
   * `admin`, `internal` and the other names in `REFUSED_BROWSER_SERVICES` are
   * always refused, and a refused or malformed name is a configuration error
   * (it throws), never a silently ignored entry.
   */
  browserServices?: readonly string[]
}

function error(code: string, status: number): Response {
  return Response.json({ success: false, error: { code, message: code === 'UNAUTHORIZED' ? 'Authentication required' : 'Request not permitted' } }, { status, headers: { 'Cache-Control': 'no-store' } })
}

/** Reject browser cross-origin mutations, including SameSite=None iframe sessions. */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get('origin')
  const site = request.headers.get('sec-fetch-site')
  // Fetch Metadata is browser-controlled and survives host-rewriting ingress.
  if (site) return site === 'same-origin' || site === 'none'
  // Next's request URL can use the internal container host. Host is the
  // application's HTTP authority; do not trust X-Forwarded-Host from callers.
  const url = new URL(request.url)
  const host = request.headers.get('host') || url.host
  if (origin) {
    try {
      const source = new URL(origin)
      if (!['http:', 'https:'].includes(source.protocol) || source.host !== host) return false
    } catch { return false }
  }
  return true
}

// Data APIs available with a publishable key + validated user session. Auth and
// platform administration are deliberately absent: those have dedicated routes
// that consume credentials and set cookies without returning session tokens.
// The SDK calls Photo and Video at /v1/photos and /v1/videos; the singular names are kept for older callers.
const SERVICES = new Set(['storage', 'photo', 'photos', 'video', 'videos', 'audio', 'media', 'tts', 'social', 'chat', 'realtime', 'money', 'billing', 'flags', 'notifications', 'search', 'presence', 'conference', 'gallop', 'data', 'forms', 'preferences', 'feedback', 'referrals'])

/**
 * Never reachable through the browser proxy, whatever an application lists in
 * `browserServices`. `auth` has its own allow-list below (its other routes
 * issue session tokens); the rest administer the platform or hold credentials.
 */
export const REFUSED_BROWSER_SERVICES: ReadonlySet<string> = new Set(['auth', 'admin', 'internal', 'vault', 'secrets', 'identity', 'ops'])
const BROWSER_SERVICE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const MAX_BROWSER_SERVICES = 16
const NO_BROWSER_SERVICES: ReadonlySet<string> = new Set()
const checkedBrowserServices = new WeakMap<readonly string[], ReadonlySet<string>>()

/**
 * Validate an application's `browserServices` list and return it as a set.
 * Throws on anything that is not a plain service name, so a mistake stops the
 * route from being created instead of quietly widening or narrowing the proxy.
 */
export function resolveBrowserServices(names: readonly string[] | undefined): ReadonlySet<string> {
  if (names === undefined) return NO_BROWSER_SERVICES
  const known = checkedBrowserServices.get(names)
  if (known) return known
  if (!Array.isArray(names)) throw new TypeError('[ScaleMule] browserServices must be an array of service names')
  if (names.length > MAX_BROWSER_SERVICES) throw new TypeError(`[ScaleMule] browserServices accepts at most ${MAX_BROWSER_SERVICES} names`)
  const services = new Set<string>()
  for (const name of names) {
    if (typeof name !== 'string' || name.length > 64 || !BROWSER_SERVICE_NAME.test(name)) {
      throw new TypeError('[ScaleMule] browserServices: each name is the part after /v1/ in lower-case letters, digits and hyphens (for example "agent-projects")')
    }
    if (REFUSED_BROWSER_SERVICES.has(name)) {
      throw new TypeError(`[ScaleMule] browserServices: "${name}" is never available through the browser proxy`)
    }
    services.add(name)
  }
  checkedBrowserServices.set(names, services)
  return services
}

const AUTH_ROUTES = new Set([
  'GET me', 'GET mfa/status', 'GET oauth/providers',
  'PATCH profile', 'POST delete-account',
  'POST mfa/setup', 'POST mfa/verify', 'POST mfa/disable', 'POST mfa/backup-codes',
  'POST oauth/start', 'POST oauth/callback',
])
const PUBLIC_AUTH_ROUTES = new Set(['POST oauth/start', 'POST oauth/callback'])
// Preserve the SDK's anonymous feature-flag and feedback APIs. The gateway
// still validates the publishable key and each endpoint's tenant policy.
const PUBLIC_DATA_ROUTES = new Set(['POST flags/evaluate', 'POST flags/evaluate/all', 'POST flags/evaluate/batch', 'GET feedback/widget-config', 'POST feedback/submit'])
const MAX_BODY_BYTES = 25 * 1024 * 1024

async function boundedBody(request: Request): Promise<Uint8Array | undefined> {
  if (request.method === 'GET' || request.method === 'HEAD' || !request.body) return undefined
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      size += part.value.byteLength
      if (size > MAX_BODY_BYTES) { await reader.cancel(); throw new Error('BODY_TOO_LARGE') }
      chunks.push(part.value)
    }
  } finally { reader.releaseLock() }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
  return bytes
}

export async function browserProxy(request: Request, path: string[], config: BrowserProxyConfig): Promise<Response> {
  if (!isSameOriginRequest(request)) return error('CSRF_ERROR', 403)
  const key = config.publishableKey || process.env.NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY
  // This custom header also prevents cross-site HTML forms from invoking the
  // proxy. There is no OPTIONS/CORS opt-in and no caller credential forwarding.
  if (!key?.startsWith('sm_pb_')) return error('BROWSER_KEY_NOT_CONFIGURED', 503)
  if (request.headers.get('x-api-key') !== key) return error('CSRF_ERROR', 403)
  const authOperation = `${request.method} ${path.slice(2).join('/')}`
  const authRoute = path[1] === 'auth' && (AUTH_ROUTES.has(authOperation) || (request.method === 'DELETE' && path[2] === 'oauth' && path[3] === 'providers' && path.length === 5))
  // A bad list is a deployment mistake: answer 503 for every proxy call rather
  // than forward with a list nobody reviewed. createAuthRoutes reports it at
  // start-up, so this is the second line.
  let appServices: ReadonlySet<string>
  try { appServices = resolveBrowserServices(config.browserServices) } catch { return error('BROWSER_SERVICES_INVALID', 503) }
  if (path[0] !== 'v1' || !(SERVICES.has(path[1]) || appServices.has(path[1]) || authRoute) || path.some(part => !part || part === '.' || part === '..' || /[\\/%\u0000-\u001f]/.test(part))) return error('NOT_FOUND', 404)
  // Storage's MemberEndUserOrPublicKey route returns only the application's media policy.
  // Never attach a user credential or permit other anonymous storage operations.
  const publicPolicy = request.method === 'GET' && path.length === 3 && path[1] === 'storage' &&
    path[2] === 'policy' && !new URL(request.url).search
  const session = publicPolicy ? null : await getSession({ allowBearer: false })
  if (!session && !publicPolicy && !(authRoute && PUBLIC_AUTH_ROUTES.has(authOperation)) && !PUBLIC_DATA_ROUTES.has(`${request.method} ${path.slice(1).join('/')}`)) return error('UNAUTHORIZED', 401)
  const gateway = resolveGatewayUrl({ apiKey: key, ...config.client, gatewayUrl: config.browserGatewayUrl || process.env.NEXT_PUBLIC_SCALEMULE_GATEWAY_URL || config.client?.gatewayUrl })
  const target = new URL(`${gateway.replace(/\/$/, '')}/${path.map(encodeURIComponent).join('/')}`)
  target.search = new URL(request.url).search
  const headers = new Headers({ 'x-api-key': key })
  if (session) headers.set('Authorization', `Bearer ${session.sessionToken}`)
  // Explicit list: never copy Cookie, Authorization, app IDs, forwarding or
  // internal-platform headers supplied by the browser.
  for (const name of ['x-anonymous-id', 'origin', 'content-type', 'accept', 'user-agent', 'range', 'if-none-match', 'x-idempotency-key', 'x-sm-workspace-id']) {
    const value = request.headers.get(name)
    if (value) headers.set(name, value)
  }
  try {
    const body = await boundedBody(request)
    const upstream = await fetch(target, { method: request.method, headers, body: body as BodyInit | undefined, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(60_000) })
    const outputHeaders = new Headers({ 'Cache-Control': 'no-store', 'Vary': 'Cookie' })
    for (const name of ['content-type', 'content-disposition', 'content-range', 'accept-ranges', 'etag', 'retry-after', 'x-request-id']) {
      const value = upstream.headers.get(name)
      if (value) outputHeaders.set(name, value)
    }
    const rotated = upstream.headers.get('x-rotated-session-token')
    if (rotated && session) {
      const refreshed = withRefreshedSession(rotated, session.userId, {}, config.cookies)
      for (const cookie of refreshed.headers.getSetCookie()) outputHeaders.append('Set-Cookie', cookie)
    }
    // These statuses cannot carry a response body, including JSON. Consume
    // rotation first, then preserve the upstream semantics without parsing.
    if ([204, 205, 304].includes(upstream.status)) {
      if (authOperation === 'POST delete-account' && upstream.ok) {
        for (const cookie of clearSession({}, config.cookies).headers.getSetCookie()) outputHeaders.append('Set-Cookie', cookie)
      }
      return new Response(null, { status: upstream.status, headers: outputHeaders })
    }
    if (authRoute) {
      const payload = await upstream.json()
      const data = payload?.data || payload
      if (authOperation === 'POST delete-account' && upstream.ok && payload.success !== false) {
        for (const cookie of clearSession({}, config.cookies).headers.getSetCookie()) outputHeaders.append('Set-Cookie', cookie)
      }
      const token = data?.session_token
      if (typeof token === 'string' && data?.user?.id && upstream.ok && payload.success !== false) {
        const established = withSession({ session_token: token, user: data.user }, {}, config.cookies)
        for (const cookie of established.headers.getSetCookie()) outputHeaders.append('Set-Cookie', cookie)
        data.authenticated = true
      }
      // Auth transport consumes session credentials exclusively on the server.
      if (data && typeof data === 'object') {
        delete data.session_token
        delete data.sessionToken
        delete data.refresh_token
        delete data.access_token
      }
      return Response.json(payload, { status: upstream.status, headers: outputHeaders })
    }
    return new Response(upstream.body, { status: upstream.status, headers: outputHeaders })
  } catch (err) {
    if (err instanceof Error && err.message === 'BODY_TOO_LARGE') return error('BODY_TOO_LARGE', 413)
    // Never log the authenticated request or a transport error containing it.
    console.error('[ScaleMule] Browser proxy upstream request failed')
    return error('UPSTREAM_UNAVAILABLE', 502)
  }
}
