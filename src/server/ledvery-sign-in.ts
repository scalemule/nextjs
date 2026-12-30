/**
 * Sign-in through Ledvery for a ScaleMule application: Google, the shared
 * email account and Apple, ending in the application's own ScaleMule session.
 *
 * ```ts
 * // app/api/auth/ledvery/[action]/route.ts
 * import { createLedverySignInRoutes } from '@scalemule/nextjs/server'
 * export const dynamic = 'force-dynamic'
 * export const { GET, POST } = createLedverySignInRoutes({
 *   origin: 'https://www.example.com',
 *   clientId: 'example-web',
 * })
 * ```
 *
 * The application's server asks ScaleMule Auth (with its `SCALEMULE_API_KEY`)
 * for the authorization address, sends the person to Ledvery, and gives the
 * returned code back to Auth, which answers the session. The application
 * holds no Ledvery secret.
 *
 * - `GET  <basePath>/start?provider=google&next=/path` begins a sign-in.
 *   `provider` is `google`, `apple` or `email` by default (see `providers`);
 *   any other unconfigured name, including `facebook`, returns the person with `unavailable`.
 * - `GET  <basePath>/callback` is where Ledvery returns the person.
 * - `POST <basePath>/link` connects an account the person made here before,
 *   after Auth answered `LINK_REQUIRED`: JSON `{ password, mfa_code?,
 *   challenge_code?, challenge_token? }`. The page at `signInPath` shows that
 *   step when it is opened with `?link=1`.
 * - Sign-in inside the card, without leaving the site (when ScaleMule staff
 *   turned it on for the application; see `getLedveryNativeSignIn`), all JSON
 *   from a page of this application:
 *   - `POST <basePath>/email-start` `{ email }` emails a six-digit code;
 *   - `POST <basePath>/email-finish` `{ email, code, attempt_id, next? }`
 *     signs in, making the account the first time;
 *   - `POST <basePath>/phone-start` `{ phone }` texts a code (only to the
 *     countries the application texts);
 *   - `POST <basePath>/phone-finish` `{ phone, code, attempt_id, next? }`;
 *   - `POST <basePath>/phone-number` `{ phone }` keeps a phone number with the
 *     signed-in person's account, unconfirmed (nobody is texted).
 *   A finish answers `{ success: true, data: { next, is_new_user } }` with
 *   the session in cookies, or `{ success: false, error: { code, message? } }`.
 *   `LINK_REQUIRED` also carries `data.redirect`, the connect step.
 *
 * A failure returns the person to `signInPath?error=<code>&next=<path>` with
 * one of: `unavailable`, `expired`, `cancelled`, `denied`, `mfa_required`.
 */

import { resolveGatewayUrl, type ServerConfig } from './client'
import { buildClientContextHeaders, extractClientContext, type ClientContextOptions } from './context'
import { getLedverySignInMethods } from './ledvery-sign-in-methods'
import { getLedveryNativeSignIn } from './ledvery-native-sign-in'
import { lastMethodCookie } from '../ledvery-preferences'
import { SESSION_COOKIE_NAME, withSession, type SessionCookieOptions } from './cookies'
import { validateSafeRedirect } from './redirect'

/** A way to sign in at Ledvery. */
export type LedveryUpstream = 'google' | 'scalemule_consumer' | 'apple_web' | 'facebook'

export type LedverySignInErrorCode = 'unavailable' | 'expired' | 'cancelled' | 'denied' | 'mfa_required'

export interface LedverySignInResult {
  userId: string
  /** The sign-in made this account. */
  isNewUser: boolean
  /** The sign-in connected Ledvery to an account that existed. */
  isNewLink: boolean
  /** The button the person used (a key of `providers`); absent after a link step. */
  provider?: string
}

export interface LedverySignInRoutesConfig {
  /** The application's public origin, for example `https://www.example.com`. */
  origin: string
  /** The application's Ledvery client id. An authorization address for any other client is refused. */
  clientId: string
  /**
   * Buttons the application offers: its own name for each, and the Ledvery
   * upstream behind it. Default
   * `{ google: 'google', apple: 'apple_web', email: 'scalemule_consumer' }`,
   * the names `LedverySignInCard` uses. To opt in, include `facebook: 'facebook'` once the issuer enables it.
   */
  providers?: Record<string, LedveryUpstream>
  /** Use the standard enabled provider names, including Facebook, for LedveryAppCard. */
  discoverMethods?: boolean
  /** Where these routes are mounted. Default `/api/auth/ledvery`. */
  basePath?: string
  /** The sign-in page: failures and the connect step return here. Default `/sign-in`. */
  signInPath?: string
  /** Exact same-origin path already registered for this client. */
  callbackPath?: string
  /** Optional page for confirmed account-link challenges. Defaults to signInPath. */
  linkPath?: string
  /** Where a person lands when `next` is missing or unsafe. Default `/`. */
  defaultReturn?: string
  /** The application's own rule for `next`. Default: same-origin paths only. */
  returnTo?: (value: string | null | undefined) => string
  /** Ledvery's origin. Default `SCALEMULE_LEDVERY_ISSUER`, else `https://api.ledvery.com`. */
  issuer?: string
  /** Server client settings (optional when the environment variables are set). */
  client?: Partial<ServerConfig>
  /** Session cookie options: pass the same ones `createAuthRoutes` gets. */
  cookies?: SessionCookieOptions
  /** Network boundary used to attest the browser address, as in `createAuthRoutes`. */
  clientContext?: ClientContextOptions
  /** An email-backed account can use an enrolled number without creating a new phone-only identity. */
  enrolledPhoneOnly?: boolean
  /** Server-only continuation. Keep the pending challenge out of response JSON. */
  onMfaRequired?: (message: string, via: 'phone' | 'email') => Response
  /**
   * Called after the session is set. A failure here never undoes the sign-in.
   * It may return cookies of the application's own (whole `Set-Cookie`
   * values) to send with the answer, for example a note for its analytics
   * that an account was just made. Session cookies are not accepted here.
   */
  onSignedIn?: (
    result: LedverySignInResult,
    request: Request
  ) => void | { cookies?: string[] } | Promise<void | { cookies?: string[] }>
}

type RouteHandler = (
  request: Request,
  context: { params: Promise<{ action?: string }> }
) => Promise<Response>

interface AuthAnswer {
  success?: boolean
  data?: {
    url?: string
    state?: string
    challenge_id?: string
    methods?: unknown
    session_token?: string
    user?: { id?: string }
    is_new_user?: boolean
    is_new_link?: boolean
  }
  error?: { code?: string; message?: string }
}

const DEFAULT_PROVIDERS: Record<string, LedveryUpstream> = {
  google: 'google',
  apple: 'apple_web',
  email: 'scalemule_consumer',
}
const UPSTREAMS: readonly string[] = ['google', 'scalemule_consumer', 'apple_web', 'facebook']
const FLOW_SECONDS = 600
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
/** A visitor id as the browser SDK makes it: letters, digits, `-` and `_`. */
const VISITOR_ID = /^[A-Za-z0-9_-]{8,128}$/

function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get('cookie')
  if (!header) return undefined
  for (const part of header.split(';')) {
    const at = part.indexOf('=')
    if (at < 0 || part.slice(0, at).trim() !== name) continue
    try {
      return decodeURIComponent(part.slice(at + 1).trim())
    } catch {
      return undefined
    }
  }
  return undefined
}

/** Compares in time that depends on the length only. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let difference = 0
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return difference === 0
}

/**
 * Whether this browser is on the connect step, so the sign-in page shows it
 * for `?link=1`. Pass `await cookies()` from `next/headers`.
 */
export function ledveryLinkPending(cookieStore: { has(name: string): boolean }): boolean {
  if (cookieStore.has('__Host-sm-ledvery-link')) return true
  // The plain name exists for http in local development only: on a live
  // site another subdomain could set it.
  return process.env.NODE_ENV !== 'production' && cookieStore.has('sm-ledvery-link')
}

export function createLedverySignInRoutes(config: LedverySignInRoutesConfig): { GET: RouteHandler; POST: RouteHandler } {
  const origin = new URL(config.origin).origin
  const secure = origin.startsWith('https://')
  const basePath = (config.basePath ?? '/api/auth/ledvery').replace(/\/+$/, '')
  const signInPath = config.signInPath ?? '/sign-in'
  const defaultReturn = config.defaultReturn ?? '/'
  const issuer = new URL(config.issuer ?? process.env.SCALEMULE_LEDVERY_ISSUER ?? 'https://api.ledvery.com').origin
  const callbackPath = config.callbackPath ?? basePath + '/callback'
  const linkPath = config.linkPath ?? signInPath
  for (const path of [callbackPath, ...(config.linkPath === undefined ? [] : [linkPath])]) {
    if (!/^\/(?!\/)[a-zA-Z0-9._~/-]+$/.test(path) || new URL(path, origin).pathname !== path)
      throw new Error('Ledvery requires a same-origin path')
  }
  const callback = origin + callbackPath
  const providers = config.providers ?? (config.discoverMethods
    ? { ...DEFAULT_PROVIDERS, facebook: 'facebook' as const } : DEFAULT_PROVIDERS)
  for (const [name, upstream] of Object.entries(providers)) {
    if (!UPSTREAMS.includes(upstream)) throw new Error(`Unknown Ledvery upstream for "${name}": ${upstream}`)
  }
  const firstProvider = Object.keys(providers)[0]
  // `__Host-` cookies exist only on https; plain names keep local development working.
  const prefix = secure ? '__Host-sm-ledvery-' : 'sm-ledvery-'
  const STATE = prefix + 'state'
  const NEXT = prefix + 'return'
  const LINK = prefix + 'link'
  const PROVIDER = prefix + 'provider'
  const VISITOR = prefix + 'visitor'
  const FRESH = prefix + 'fresh'
  const FLOW = [STATE, NEXT, LINK, PROVIDER, VISITOR, FRESH]

  /**
   * Where the person goes after signing in: always a path on this
   * application. Whatever rule chose it, the answer is resolved the way a
   * browser would and kept only when it stays on this origin.
   */
  const returnTo = (value: string | null | undefined): string => {
    const chosen = config.returnTo ? config.returnTo(value) : validateSafeRedirect(value, { defaultPath: defaultReturn })
    try {
      const target = new URL(chosen, origin)
      // A path that starts with `//` is another site to a browser (`/.//evil.example`
      // resolves to one), even when the address it came from was on this one.
      if (target.origin === origin && !target.pathname.startsWith('//')) {
        return target.pathname + target.search + target.hash
      }
    } catch {
      // Not an address at all.
    }
    return defaultReturn
  }

  /** The request was made by a page of this application, not by a link or page elsewhere. */
  function fromThisApplication(request: Request): boolean {
    const site = request.headers.get('sec-fetch-site')
    if (site) return site === 'same-origin'
    // Browsers that do not say: the page that sent the person must be ours.
    const referer = request.headers.get('referer')
    if (!referer) return false
    try {
      return new URL(referer).origin === origin
    } catch {
      return false
    }
  }

  function flowCookie(name: string, value: string, maxAge = FLOW_SECONDS): string {
    return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
  }

  function privateHeaders(headers: Headers): Headers {
    headers.set('Cache-Control', 'private, no-store')
    headers.set('Referrer-Policy', 'no-referrer')
    return headers
  }

  function clearFlow(headers: Headers): Headers {
    for (const name of FLOW) headers.append('Set-Cookie', flowCookie(name, '', 0))
    return privateHeaders(headers)
  }

  function redirect(location: string | URL, headers = new Headers()): Response {
    headers.set('Location', typeof location === 'string' ? new URL(location, origin).toString() : location.toString())
    return new Response(null, { status: 303, headers })
  }

  function fail(code: LedverySignInErrorCode, next: string): Response {
    const target = new URL(signInPath, origin)
    target.search = new URLSearchParams({ error: code, next }).toString()
    return redirect(target, clearFlow(new Headers()))
  }

  function json(body: unknown, status: number, headers = new Headers()): Response {
    headers.set('Content-Type', 'application/json')
    return new Response(JSON.stringify(body), { status, headers: privateHeaders(headers) })
  }

  function apiKey(): string {
    const key = config.client?.apiKey ?? process.env.SCALEMULE_API_KEY
    if (!key) throw new Error('Missing SCALEMULE_API_KEY')
    return key
  }

  function gateway(): string {
    return resolveGatewayUrl({ ...config.client, apiKey: '' } as ServerConfig).replace(/\/+$/, '')
  }

  async function auth(request: Request, path: string, body?: object, visitor?: string): Promise<{ response: Response; result: AuthAnswer }> {
    const context = extractClientContext(request, config.clientContext)
    // A return from Ledvery is a page navigation, which cannot carry the
    // visitor header; the id travels in the flow cookie instead.
    if (!context.anonymousId && visitor) context.anonymousId = visitor
    const response = await fetch(`${gateway()}/v1/auth/oauth/ledvery/${path}`, {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: { ...buildClientContextHeaders(context), 'x-api-key': apiKey(), 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    const result = (await response.json().catch(() => ({}))) as AuthAnswer
    return { response, result }
  }

  /** Session cookies for a completed sign-in, or `null` when Auth's answer is not one. */
  function sessionCookies(data: AuthAnswer['data']): string[] | null {
    if (!data?.session_token || !data.user?.id || !UUID.test(data.user.id)) return null
    const session = withSession(
      { session_token: data.session_token, user: { id: data.user.id } },
      {},
      { secure, sameSite: 'lax', ...config.cookies }
    )
    return session.headers.getSetCookie()
  }

  /** Runs the application's follow-up and adds the cookies it returns. */
  async function signedIn(
    data: AuthAnswer['data'],
    provider: string | undefined,
    request: Request,
    headers: Headers
  ): Promise<void> {
    const hint = lastMethodCookie(provider)
    if (hint) headers.append('Set-Cookie', hint)
    if (!config.onSignedIn || !data?.user?.id) return
    try {
      const extra = await config.onSignedIn(
        { userId: data.user.id, isNewUser: data.is_new_user === true, isNewLink: data.is_new_link === true, provider },
        request
      )
      for (const cookie of (extra && Array.isArray(extra.cookies) ? extra.cookies : []).slice(0, 8)) {
        if (typeof cookie !== 'string' || cookie.length > 4096 || /[\r\n]/.test(cookie)) continue
        const name = cookie.slice(0, Math.max(0, cookie.indexOf('='))).trim()
        // The session is this route's to set, and the flow cookies its to clear.
        if (!/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(name) || name.startsWith('sm_') || FLOW.includes(name)) continue
        headers.append('Set-Cookie', cookie)
      }
    } catch {
      // The person is signed in; the application's follow-up is its own concern.
    }
  }

  // Another tab may have signed in while Ledvery was open.
  async function hasActiveAccount(request: Request): Promise<boolean> {
    const session = readCookie(request, SESSION_COOKIE_NAME)
    if (!session) return false
    const response = await fetch(`${gateway()}/v1/auth/me`, {
      headers: { 'x-api-key': apiKey(), authorization: 'Bearer ' + session },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
    })
    if (response.status === 401) return false
    if (!response.ok) throw new Error('Current account lookup failed')
    return true
  }

  const GET: RouteHandler = async (request, context) => {
    const { action } = await context.params
    if (action === 'methods' && config.discoverMethods) {
      const [available, inCard] = await Promise.all([
        getLedverySignInMethods({ clientId: config.clientId, issuer }),
        getLedveryNativeSignIn({
          client: config.client,
          visitorIp: config.clientContext?.trustedIpHeader
            ? extractClientContext(request, config.clientContext).ip ?? null : undefined,
        }),
      ])
      const methods = available.filter(method => Object.prototype.hasOwnProperty.call(providers, method))
      return json({ methods, inCard }, 200)
    }
    if (action !== 'start' && action !== 'callback') return new Response(null, { status: 404 })
    const query = new URL(request.url).searchParams
    const next = returnTo(action === 'start' ? query.get('next') : readCookie(request, NEXT))
    try {
      if (await hasActiveAccount(request)) return redirect(next, clearFlow(new Headers()))

      if (action === 'start') {
        const provider = query.get('provider') ?? firstProvider
        const upstream = Object.prototype.hasOwnProperty.call(providers, provider) ? providers[provider] : undefined
        if (!upstream) return fail('unavailable', next)
        // A fresh sign-in at Ledvery, asked for when an older Ledvery session
        // was not enough to connect an account (see the callback).
        const fresh = query.get('fresh') === '1'
        const { response, result } = await auth(
          request,
          'authorize?' + new URLSearchParams({ redirect_uri: callback, upstream, ...(fresh ? { prompt: 'login' } : {}) })
        )
        const { url, state } = result.data ?? {}
        if (!response.ok || !url || !state || state.length > 1024) return fail('unavailable', next)
        // Only Ledvery, only this client, only this callback, only the way asked for.
        let address: URL
        try {
          address = new URL(url)
        } catch {
          return fail('unavailable', next)
        }
        if (
          address.origin !== issuer ||
          address.pathname !== '/authorize' ||
          address.username ||
          address.password ||
          address.searchParams.get('state') !== state ||
          address.searchParams.get('redirect_uri') !== callback ||
          address.searchParams.get('client_id') !== config.clientId ||
          address.searchParams.getAll('upstream').join() !== upstream
        ) {
          return fail('unavailable', next)
        }
        const headers = clearFlow(new Headers())
        headers.append('Set-Cookie', flowCookie(STATE, state))
        headers.append('Set-Cookie', flowCookie(NEXT, next))
        headers.append('Set-Cookie', flowCookie(PROVIDER, provider))
        // The visitor this sign-in is credited to. Only a page of this
        // application may name it: a link from elsewhere must not put its own
        // id on someone's new account. A restarted sign-in keeps the one the
        // first leg stored.
        const named = fromThisApplication(request) ? query.get('visitor') ?? request.headers.get('x-anonymous-id') : null
        const visitor = named && VISITOR_ID.test(named) ? named : readCookie(request, VISITOR)
        if (visitor && VISITOR_ID.test(visitor)) headers.append('Set-Cookie', flowCookie(VISITOR, visitor))
        if (fresh) headers.append('Set-Cookie', flowCookie(FRESH, '1'))
        return redirect(address, headers)
      }

      const stored = readCookie(request, STATE)
      const state = query.get('state')
      if (!state || !stored || state.length > 1024 || !sameText(state, stored)) return fail('expired', next)
      if (query.has('error')) return fail('cancelled', next)
      const code = query.get('code')
      if (!code || code.length > 4096) return fail('expired', next)
      const visitor = readCookie(request, VISITOR)
      const { response, result } = await auth(
        request,
        'callback?' + new URLSearchParams({ code, state }),
        undefined,
        visitor && VISITOR_ID.test(visitor) ? visitor : undefined
      )
      const challenge = result.data?.challenge_id
      if (response.status === 409 && result.error?.code === 'LINK_REQUIRED' && challenge && UUID.test(challenge)) {
        // The account is the person's by the same Google identity, but their
        // Ledvery session is old: signing in again connects it, no password
        // needed. Asked once; a second refusal shows the connect step.
        const methods = Array.isArray(result.data?.methods) ? result.data.methods : []
        const provider = readCookie(request, PROVIDER)
        if (
          methods.includes('sign_in_again') &&
          readCookie(request, FRESH) !== '1' &&
          provider &&
          Object.prototype.hasOwnProperty.call(providers, provider)
        ) {
          const again = new URL(basePath + '/start', origin)
          again.search = new URLSearchParams({ provider, next, fresh: '1' }).toString()
          // The visitor stays in its cookie for the second leg.
          const headers = clearFlow(new Headers())
          if (visitor && VISITOR_ID.test(visitor)) headers.append('Set-Cookie', flowCookie(VISITOR, visitor))
          return redirect(again, headers)
        }
        const target = new URL(linkPath, origin)
        target.search = new URLSearchParams({ link: '1' }).toString()
        const headers = clearFlow(new Headers())
        headers.append('Set-Cookie', flowCookie(LINK, challenge))
        headers.append('Set-Cookie', flowCookie(NEXT, next))
        return redirect(target, headers)
      }
      if (result.error?.code === 'MFA_REQUIRED' || result.error?.code === 'MFA_SETUP_REQUIRED') {
        return fail('mfa_required', next)
      }
      if (!response.ok || result.success === false) return fail('denied', next)
      const cookies = sessionCookies(result.data)
      if (!cookies) return fail('unavailable', next)
      // The session cookies go on after the one-time flow cookies are cleared.
      const headers = clearFlow(new Headers())
      for (const cookie of cookies) headers.append('Set-Cookie', cookie)
      await signedIn(result.data, readCookie(request, PROVIDER), request, headers)
      return redirect(next, headers)
    } catch {
      return fail('unavailable', next)
    }
  }

  /** A JSON request made by a page of this application. */
  function fromOwnPage(request: Request): boolean {
    return (
      request.headers.get('origin') === origin &&
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json'
    )
  }

  /**
   * Auth's refusal as this route's answer: its code, and its sentence for a
   * refusal of the request (4xx). A failure on the server side (5xx) carries
   * no sentence: its text is for logs, not for people.
   */
  function refusal(result: AuthAnswer, status: number, fallback: string): Response {
    const code = typeof result.error?.code === 'string' && result.error.code.length <= 64 ? result.error.code : fallback
    const message =
      status >= 400 && status < 500 && typeof result.error?.message === 'string' && result.error.message.length <= 300
        ? result.error.message
        : undefined
    return json({ success: false, error: message ? { code, message } : { code } }, status >= 400 && status < 600 ? status : 502)
  }

  const NATIVE: Record<string, { path: string; field: 'email' | 'phone'; finish: boolean }> = {
    'email-start': { path: 'email-native/start', field: 'email', finish: false },
    'email-finish': { path: 'email-native/finish', field: 'email', finish: true },
    'phone-start': { path: 'phone-native/start', field: 'phone', finish: false },
    'phone-finish': { path: 'phone-native/verify', field: 'phone', finish: true },
  }

  async function native(request: Request, action: string): Promise<Response> {
    const step = NATIVE[action]
    const refuse = (code: string, status: number) => json({ success: false, error: { code } }, status)
    if (!fromOwnPage(request)) return refuse('FORBIDDEN', 403)
    const input = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const text = (value: unknown, max: number) =>
      typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : undefined
    const contact = text(input?.[step.field], step.field === 'email' ? 320 : 40)
    if (!contact) return refuse(step.field === 'email' ? 'EMAIL_INVALID' : 'PHONE_NUMBER_INVALID', 400)
    try {
      if (!step.finish) {
        const { response, result } = await auth(request, step.path, { [step.field]: contact })
        if (!response.ok || result.success === false) return refusal(result, response.status, 'UNAVAILABLE')
        const data = (result.data ?? {}) as Record<string, unknown>
        return json(
          {
            success: true,
            data: {
              [step.field]: typeof data[step.field] === 'string' ? data[step.field] : contact,
              attempt_id: data.attempt_id,
              resend_after_seconds: data.resend_after_seconds,
              expires_in_seconds: data.expires_in_seconds,
            },
          },
          200
        )
      }

      const code = text(input?.code, 16)
      const attempt = text(input?.attempt_id, 64)
      if (!code || !attempt) return refuse(step.field === 'email' ? 'EMAIL_CODE_INVALID' : 'PHONE_CODE_INVALID', 400)
      const next = returnTo(text(input?.next, 2048))
      // Another tab signed in meanwhile: the person is in, and the code is kept.
      if (await hasActiveAccount(request)) return json({ success: true, data: { next, is_new_user: false } }, 200)
      const enrolled = config.enrolledPhoneOnly && step.field === 'phone'
      const { response, result } = await auth(request, enrolled ? 'reader-methods' : step.path, {
        [step.field]: contact, code, attempt_id: attempt, ...(enrolled ? { action: 'phone_login' } : {}),
      })
      if (response.status === 202 && result.error?.code === 'MFA_REQUIRED' && config.onMfaRequired) {
        return config.onMfaRequired(result.error.message ?? '', step.field)
      }
      const challenge = result.data?.challenge_id
      if (response.status === 409 && result.error?.code === 'LINK_REQUIRED' && challenge && UUID.test(challenge)) {
        // The address already has an account here: the connect step, as after Ledvery.
        const target = new URL(linkPath, origin)
        target.search = new URLSearchParams({ link: '1' }).toString()
        const headers = clearFlow(new Headers())
        headers.append('Set-Cookie', flowCookie(LINK, challenge))
        headers.append('Set-Cookie', flowCookie(NEXT, next))
        return json(
          { success: false, error: { code: 'LINK_REQUIRED' }, data: { redirect: target.pathname + target.search } },
          409,
          headers
        )
      }
      if (!response.ok || result.success === false) return refusal(result, response.status, 'UNAVAILABLE')
      const cookies = sessionCookies(result.data)
      if (!cookies) return refuse('UNAVAILABLE', 503)
      const headers = clearFlow(new Headers())
      for (const cookie of cookies) headers.append('Set-Cookie', cookie)
      await signedIn(result.data, step.field, request, headers)
      return json({ success: true, data: { next, is_new_user: result.data?.is_new_user === true } }, 200, headers)
    } catch {
      return refuse('UNAVAILABLE', 503)
    }
  }

  /** Only the selected profile field is forwarded for the signed-in session. */
  async function updateProfile(request: Request, action: 'profile-name' | 'phone-number'): Promise<Response> {
    const refuse = (code: string, status: number) => json({ success: false, error: { code } }, status)
    if (!fromOwnPage(request)) return refuse('FORBIDDEN', 403)
    const session = readCookie(request, SESSION_COOKIE_NAME)
    if (!session) return refuse('UNAUTHORIZED', 401)
    const input = (await request.json().catch(() => null)) as Record<string, unknown> | null
    const phone = typeof input?.phone === 'string' && input.phone.length <= 40 ? input.phone.trim() : undefined
    const fullName = typeof input?.full_name === 'string' ? input.full_name.trim() : ''
    if (action === 'profile-name') {
      if (!fullName || fullName.length > 100) return refuse('NAME_INVALID', 400)
    } else if (phone === undefined) return refuse('PHONE_NUMBER_INVALID', 400)
    try {
      const response = await fetch(`${gateway()}/v1/auth/profile`, {
        method: 'PATCH',
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          ...buildClientContextHeaders(extractClientContext(request, config.clientContext)),
          'x-api-key': apiKey(),
          authorization: 'Bearer ' + session,
          'content-type': 'application/json',
        },
        body: JSON.stringify(action === 'profile-name' ? { full_name: fullName } : { phone }),
      })
      const result = (await response.json().catch(() => ({}))) as AuthAnswer & { data?: { phone?: unknown } }
      if (!response.ok || result.success === false) return refusal(result, response.status, 'UNAVAILABLE')
      if (action === 'profile-name') return json({ success: true, data: {} }, 200)
      return json({ success: true, data: { phone: typeof result.data?.phone === 'string' ? result.data.phone : null } }, 200)
    } catch {
      return refuse('UNAVAILABLE', 503)
    }
  }

  const POST: RouteHandler = async (request, context) => {
    const { action } = await context.params
    if (action && Object.prototype.hasOwnProperty.call(NATIVE, action)) return native(request, action)
    if (action === 'phone-number' || action === 'profile-name') return updateProfile(request, action)
    if (action !== 'link') return new Response(null, { status: 404 })
    const refuse = (code: string, status: number) => json({ success: false, error: { code } }, status)
    if (!fromOwnPage(request)) {
      return refuse('FORBIDDEN', 403)
    }
    const challenge = readCookie(request, LINK)
    if (!challenge || !UUID.test(challenge)) return refuse('LINK_EXPIRED', 400)
    const input = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!input || typeof input.password !== 'string' || !input.password || input.password.length > 1024) {
      return refuse('INVALID_CREDENTIALS', 400)
    }
    const optional = (value: unknown) => (typeof value === 'string' && value.length <= 256 ? value : undefined)
    try {
      if (await hasActiveAccount(request)) return refuse('ACCOUNT_CHANGED', 409)
      const { response, result } = await auth(request, 'link', {
        challenge_id: challenge,
        password: input.password,
        mfa_code: optional(input.mfa_code),
        challenge_code: optional(input.challenge_code),
        challenge_token: optional(input.challenge_token),
      })
      if (!response.ok || result.success === false) {
        const code = result.error?.code ?? 'LINK_FAILED'
        if (code === 'LOGIN_CHALLENGE_REQUIRED') {
          // Auth emailed a code to an address that was never confirmed.
          let token: unknown
          try {
            token = JSON.parse(result.error?.message ?? '{}').challenge_token
          } catch {
            token = undefined
          }
          if (typeof token === 'string' && token.length <= 256) {
            return json({ success: false, code, challenge_token: token }, 409)
          }
        }
        return refuse(code, response.ok ? 400 : response.status)
      }
      const cookies = sessionCookies(result.data)
      if (!cookies) return refuse('UNAVAILABLE', 503)
      const headers = clearFlow(new Headers())
      for (const cookie of cookies) headers.append('Set-Cookie', cookie)
      await signedIn(result.data, undefined, request, headers)
      return json({ success: true, data: { next: returnTo(readCookie(request, NEXT)) } }, 200, headers)
    } catch {
      return refuse('UNAVAILABLE', 503)
    }
  }

  return { GET, POST }
}
