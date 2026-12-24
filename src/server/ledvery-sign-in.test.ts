import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLedverySignInRoutes, ledveryLinkPending, type LedverySignInRoutesConfig } from './ledvery-sign-in'

const ORIGIN = 'https://www.example.com'
const GATEWAY = 'https://api.gateway.test'
const CALLBACK = ORIGIN + '/api/auth/ledvery/callback'
const USER = '01a26c84-fcc4-70fc-a499-b30b4457a539'
const CHALLENGE = '01a26cce-acb3-71c4-8d62-4ba031558eb4'
const TOKEN = 'session-token-that-must-stay-on-the-server'
const VISITOR = '0d3f5d0e-5b0a-4c57-9f3e-2a1c8f6b7d90'

const fetcher = vi.fn()

function config(extra: Partial<LedverySignInRoutesConfig> = {}): LedverySignInRoutesConfig {
  return { origin: ORIGIN, clientId: 'example-web', client: { apiKey: 'sm_sk_test', gatewayUrl: GATEWAY }, ...extra }
}

function request(action: string, options: { query?: Record<string, string>; cookies?: Record<string, string>; init?: RequestInit; origin?: string } = {}) {
  const url = new URL(`${options.origin ?? ORIGIN}/api/auth/ledvery/${action}`)
  for (const [key, value] of Object.entries(options.query ?? {})) url.searchParams.set(key, value)
  const headers = new Headers(options.init?.headers)
  if (options.cookies) {
    headers.set('cookie', Object.entries(options.cookies).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('; '))
  }
  return new Request(url, { ...options.init, headers })
}

const params = (action: string) => ({ params: Promise.resolve({ action }) })

function authorizeAnswer(overrides: Record<string, string> = {}, base = 'https://api.ledvery.com/authorize') {
  const query = new URLSearchParams({
    client_id: 'example-web',
    redirect_uri: CALLBACK,
    response_type: 'code',
    state: 'state-1.signature',
    upstream: 'google',
    ...overrides,
  })
  return Response.json({ success: true, data: { url: `${base}?${query}`, state: 'state-1.signature' } })
}

function signedInAnswer(extra: Record<string, unknown> = {}) {
  return Response.json({
    success: true,
    data: { session_token: TOKEN, user: { id: USER, email: 'ana@example.com' }, is_new_user: false, is_new_link: false, ...extra },
  })
}

function setCookies(response: Response): string[] {
  return response.headers.getSetCookie()
}

function cookieNamed(response: Response, name: string): string | undefined {
  return setCookies(response).filter(cookie => cookie.startsWith(name + '=')).at(-1)
}

function location(response: Response): URL {
  return new URL(response.headers.get('location') ?? '')
}

async function leaksToken(response: Response): Promise<boolean> {
  const body = await response.clone().text()
  return body.includes(TOKEN) || (response.headers.get('location') ?? '').includes(TOKEN)
}

beforeEach(() => {
  fetcher.mockReset()
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => vi.unstubAllGlobals())

describe('start', () => {
  it('supports a registered callback outside the route folder on the same site', async () => {
    const callbackPath = '/auth/callback/ledvery'
    const redirect_uri = ORIGIN + callbackPath
    fetcher.mockResolvedValueOnce(authorizeAnswer({ redirect_uri }))
    const { GET } = createLedverySignInRoutes(config({ callbackPath }))
    const response = await GET(request('start', { query: { provider: 'google' } }), params('start'))
    expect(location(response).searchParams.get('redirect_uri')).toBe(redirect_uri)
    expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('redirect_uri')).toBe(redirect_uri)
  })
  it.each(['//other.example', 'https://other.example', '/a/../b', '/a?b', '/a#b'])('rejects unsafe paths %s', path => {
    expect(() => createLedverySignInRoutes(config({ callbackPath: path }))).toThrow()
    expect(() => createLedverySignInRoutes(config({ linkPath: path }))).toThrow()
  })

  it('asks Auth for the authorization address and sends the person to Ledvery', async () => {
    fetcher.mockResolvedValueOnce(authorizeAnswer())
    const { GET } = createLedverySignInRoutes(config())
    const response = await GET(
      request('start', {
        query: { provider: 'google', next: '/creator/ana?tab=posts', visitor: VISITOR },
        init: { headers: { 'sec-fetch-site': 'same-origin' } },
      }),
      params('start')
    )
    expect(response.status).toBe(303)
    expect(location(response).origin + location(response).pathname).toBe('https://api.ledvery.com/authorize')

    const [url, init] = fetcher.mock.calls[0]
    const asked = new URL(url)
    expect(asked.origin + asked.pathname).toBe(GATEWAY + '/v1/auth/oauth/ledvery/authorize')
    expect(asked.searchParams.get('redirect_uri')).toBe(CALLBACK)
    expect(asked.searchParams.get('upstream')).toBe('google')
    expect(init.headers['x-api-key']).toBe('sm_sk_test')
    expect(init.redirect).toBe('error')

    for (const [name, value] of [
      ['__Host-sm-ledvery-state', 'state-1.signature'],
      ['__Host-sm-ledvery-return', '/creator/ana?tab=posts'],
      ['__Host-sm-ledvery-provider', 'google'],
      ['__Host-sm-ledvery-visitor', VISITOR],
    ]) {
      const cookie = cookieNamed(response, name)
      expect(cookie, name).toContain(`${name}=${encodeURIComponent(value)};`)
      expect(cookie).toContain('HttpOnly')
      expect(cookie).toContain('Secure')
      expect(cookie).toContain('SameSite=Lax')
      expect(cookie).toContain('Path=/')
      expect(cookie).not.toContain('Domain')
    }
    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })

  it('maps each button to its Ledvery upstream and uses the first button by default', async () => {
    const { GET } = createLedverySignInRoutes(config({ providers: { email: 'scalemule_consumer', apple: 'apple_web' } }))
    fetcher.mockResolvedValueOnce(authorizeAnswer({ upstream: 'apple_web' }))
    expect((await GET(request('start', { query: { provider: 'apple' } }), params('start'))).status).toBe(303)
    expect(new URL(fetcher.mock.calls[0][0]).searchParams.get('upstream')).toBe('apple_web')

    fetcher.mockResolvedValueOnce(authorizeAnswer({ upstream: 'scalemule_consumer' }))
    const byDefault = await GET(request('start'), params('start'))
    expect(location(byDefault).searchParams.get('upstream')).toBe('scalemule_consumer')
  })

  it('routes explicitly configured Google, Apple, Facebook and email, each with its Ledvery upstream', async () => {
    const { GET } = createLedverySignInRoutes(config({ providers: { google: 'google', apple: 'apple_web', facebook: 'facebook', email: 'scalemule_consumer' } }))
    for (const [provider, upstream] of [
      ['google', 'google'],
      ['apple', 'apple_web'],
      ['facebook', 'facebook'],
      ['email', 'scalemule_consumer'],
    ]) {
      fetcher.mockResolvedValueOnce(authorizeAnswer({ upstream }))
      const response = await GET(request('start', { query: { provider, next: '/a' } }), params('start'))
      expect(location(response).origin + location(response).pathname, provider).toBe('https://api.ledvery.com/authorize')
      expect(new URL(fetcher.mock.calls[fetcher.mock.calls.length - 1][0]).searchParams.get('upstream')).toBe(upstream)
      expect(cookieNamed(response, '__Host-sm-ledvery-provider')).toContain(`=${provider};`)
    }
    // Google stays the button used when none is named.
    fetcher.mockResolvedValueOnce(authorizeAnswer())
    expect(location(await GET(request('start'), params('start'))).searchParams.get('upstream')).toBe('google')
  })

  it('refuses a button the application does not offer without calling Auth', async () => {
    const { GET } = createLedverySignInRoutes(config())
    for (const provider of ['facebook', 'facebook-web', 'Facebook', 'apple_web', 'scalemule_consumer', 'constructor', '__proto__', 'Google', 'гугл', '谷歌😀']) {
      const response = await GET(request('start', { query: { provider, next: '/a' } }), params('start'))
      expect(location(response).pathname, provider).toBe('/sign-in')
      expect(location(response).searchParams.get('error')).toBe('unavailable')
      expect(location(response).searchParams.get('next')).toBe('/a')
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('goes nowhere but Ledvery, for this client, this callback and the way asked for', async () => {
    const { GET } = createLedverySignInRoutes(config())
    const wrong: Response[] = [
      authorizeAnswer({}, 'https://evil.example/authorize'),
      authorizeAnswer({}, 'https://api.ledvery.com.evil.example/authorize'),
      authorizeAnswer({}, 'https://user:pass@api.ledvery.com/authorize'),
      authorizeAnswer({}, 'https://api.ledvery.com/other'),
      authorizeAnswer({ client_id: 'someone-else' }),
      authorizeAnswer({ redirect_uri: 'https://evil.example/api/auth/ledvery/callback' }),
      authorizeAnswer({ upstream: 'scalemule_consumer' }),
      authorizeAnswer({ state: 'another-state' }),
      Response.json({ success: true, data: { url: 'not a url', state: 's' } }),
      Response.json({ success: true, data: {} }),
      Response.json({ success: false, error: { code: 'NOT_CONFIGURED' } }, { status: 404 }),
    ]
    for (const answer of wrong) {
      fetcher.mockResolvedValueOnce(answer)
      const response = await GET(request('start', { query: { provider: 'google' } }), params('start'))
      expect(location(response).origin).toBe(ORIGIN)
      expect(location(response).searchParams.get('error')).toBe('unavailable')
      expect(cookieNamed(response, '__Host-sm-ledvery-state')).toContain('Max-Age=0')
    }
  })

  // A browser drops tabs and line breaks from an address and reads `\\` as `/`,
  // so each of these would leave the site if it were followed.
  const OFF_SITE = [
    'https://evil.example/x',
    '//evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/\r\\evil.example',
    '/\t\\evil.example',
    '\t//evil.example',
    '/\\evil.example',
    '/\u0000/evil.example',
    'javascript:alert(1)',
  ]

  it('keeps only a safe return path and a well-formed visitor id', async () => {
    const { GET } = createLedverySignInRoutes(config({ defaultReturn: '/home' }))
    for (const next of [...OFF_SITE, '']) {
      fetcher.mockResolvedValueOnce(authorizeAnswer())
      const response = await GET(
        request('start', {
          query: { provider: 'google', next, visitor: 'bad id; Path=/x' },
          init: { headers: { 'sec-fetch-site': 'same-origin' } },
        }),
        params('start')
      )
      expect(cookieNamed(response, '__Host-sm-ledvery-return'), JSON.stringify(next)).toContain('=%2Fhome;')
      expect(setCookies(response).some(c => c.startsWith('__Host-sm-ledvery-visitor=') && !c.includes('Max-Age=0'))).toBe(false)
    }
  })

  it('never sends a signed-in person off the site', async () => {
    const { GET } = createLedverySignInRoutes(config({ defaultReturn: '/home' }))
    for (const next of OFF_SITE) {
      fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { id: USER } }))
      const response = await GET(
        request('start', { query: { provider: 'google', next }, cookies: { sm_session: 'live' } }),
        params('start')
      )
      expect(location(response).origin, JSON.stringify(next)).toBe(ORIGIN)
      expect(location(response).pathname, JSON.stringify(next)).toBe('/home')
    }
  })

  it('keeps the person on the site whatever the application rule answers', async () => {
    for (const answer of [...OFF_SITE, 'https://www.example.com.evil.example/', 'http://www.example.com/x']) {
      fetcher.mockResolvedValueOnce(authorizeAnswer())
      const { GET } = createLedverySignInRoutes(config({ defaultReturn: '/home', returnTo: () => answer }))
      const response = await GET(request('start', { query: { provider: 'google', next: '/x' } }), params('start'))
      const stored = decodeURIComponent((cookieNamed(response, '__Host-sm-ledvery-return') ?? '').split(';')[0].split('=')[1])
      // What is stored is a path, and a browser resolves it to this site.
      expect(stored.startsWith('/') && !stored.startsWith('//'), JSON.stringify(answer)).toBe(true)
      expect(new URL(stored, ORIGIN).origin, JSON.stringify(answer)).toBe(ORIGIN)
      expect(new URL(stored, ORIGIN).href, JSON.stringify(answer)).not.toContain('//evil.example')
      // A NUL is not dropped by browsers: that one stays a (odd) path here.
      if (!answer.includes('\u0000')) expect(stored, JSON.stringify(answer)).toBe('/home')
    }
    // Its own address in full is the same place as the path.
    fetcher.mockResolvedValueOnce(authorizeAnswer())
    const { GET } = createLedverySignInRoutes(config({ returnTo: () => ORIGIN + '/cars?make=audi#top' }))
    const response = await GET(request('start', { query: { provider: 'google' } }), params('start'))
    expect(cookieNamed(response, '__Host-sm-ledvery-return')).toContain(`=${encodeURIComponent('/cars?make=audi#top')};`)
  })

  it('takes the visitor id only from a page of the application', async () => {
    const { GET } = createLedverySignInRoutes(config())
    const kept = (response: Response) => cookieNamed(response, '__Host-sm-ledvery-visitor')
    const start = (headers: Record<string, string>, cookies?: Record<string, string>) => {
      fetcher.mockResolvedValueOnce(authorizeAnswer())
      return GET(request('start', { query: { provider: 'google', visitor: VISITOR }, init: { headers }, cookies }), params('start'))
    }
    // A link on another site, a link in an email, an address typed in.
    for (const headers of [
      { 'sec-fetch-site': 'cross-site' },
      { 'sec-fetch-site': 'same-site' },
      { 'sec-fetch-site': 'none' },
      {},
      { referer: 'https://evil.example/page' },
      { referer: 'https://www.example.com.evil.example/' },
      { referer: 'not an address' },
      // What the browser says wins over a referrer.
      { 'sec-fetch-site': 'cross-site', referer: ORIGIN + '/sign-in' },
    ] as Record<string, string>[]) {
      expect(kept(await start(headers)), JSON.stringify(headers)).toContain('Max-Age=0')
    }
    // The application's own page, also in a browser that sends no fetch metadata.
    for (const headers of [{ 'sec-fetch-site': 'same-origin' }, { referer: ORIGIN + '/sign-in?next=%2Fx' }] as Record<string, string>[]) {
      expect(kept(await start(headers)), JSON.stringify(headers)).toContain(`=${VISITOR};`)
    }
    // The id the first leg stored is kept when a link from elsewhere names another.
    const other = 'ffffffff-5b0a-4c57-9f3e-2a1c8f6b7d90'
    fetcher.mockResolvedValueOnce(authorizeAnswer())
    const restarted = await GET(
      request('start', {
        query: { provider: 'google', visitor: other },
        init: { headers: { 'sec-fetch-site': 'cross-site' } },
        cookies: { '__Host-sm-ledvery-visitor': VISITOR },
      }),
      params('start')
    )
    expect(kept(restarted)).toContain(`=${VISITOR};`)
  })

  it('uses the application rule for the return path when one is given', async () => {
    fetcher.mockResolvedValueOnce(authorizeAnswer())
    const { GET } = createLedverySignInRoutes(config({ returnTo: value => (value === '/cars' ? value : '/garage') }))
    const response = await GET(request('start', { query: { provider: 'google', next: '/elsewhere' } }), params('start'))
    expect(cookieNamed(response, '__Host-sm-ledvery-return')).toContain('=%2Fgarage;')
  })

  it('sends a person who is already signed in straight on', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { id: USER } }))
    const { GET } = createLedverySignInRoutes(config())
    const response = await GET(
      request('start', { query: { provider: 'google', next: '/inbox' }, cookies: { sm_session: 'live' } }),
      params('start')
    )
    expect(location(response).pathname).toBe('/inbox')
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(new URL(fetcher.mock.calls[0][0]).pathname).toBe('/v1/auth/me')
    expect(fetcher.mock.calls[0][1].headers.authorization).toBe('Bearer live')
  })

  it('names the cookies plainly on http, where __Host- cookies cannot exist', async () => {
    fetcher.mockResolvedValueOnce(authorizeAnswer({ redirect_uri: 'http://localhost:3000/api/auth/ledvery/callback' }))
    const { GET } = createLedverySignInRoutes(config({ origin: 'http://localhost:3000' }))
    const response = await GET(
      request('start', { query: { provider: 'google' }, origin: 'http://localhost:3000' }),
      params('start')
    )
    const state = cookieNamed(response, 'sm-ledvery-state')
    expect(state).toContain('sm-ledvery-state=state-1.signature;')
    expect(state).not.toContain('Secure')
  })
})

describe('callback', () => {
  const flow = {
    '__Host-sm-ledvery-state': 'state-1.signature',
    '__Host-sm-ledvery-return': '/creator/ana',
    '__Host-sm-ledvery-provider': 'google',
    '__Host-sm-ledvery-visitor': VISITOR,
  }

  it('gives the code to Auth and ends in the application session, in cookies only', async () => {
    fetcher.mockResolvedValueOnce(signedInAnswer({ is_new_user: true, is_new_link: true }))
    const onSignedIn = vi.fn()
    const { GET } = createLedverySignInRoutes(config({ onSignedIn }))
    const response = await GET(
      request('callback', { query: { code: 'code-1', state: 'state-1.signature' }, cookies: flow }),
      params('callback')
    )
    expect(response.status).toBe(303)
    expect(location(response).toString()).toBe(ORIGIN + '/creator/ana')

    const [url, init] = fetcher.mock.calls[0]
    const asked = new URL(url)
    expect(asked.pathname).toBe('/v1/auth/oauth/ledvery/callback')
    expect(asked.searchParams.get('code')).toBe('code-1')
    expect(asked.searchParams.get('state')).toBe('state-1.signature')
    expect(init.method).toBe('GET')
    expect(init.headers['x-api-key']).toBe('sm_sk_test')
    // The visitor that began the sign-in is credited with the new account.
    expect(init.headers['x-anonymous-id']).toBe(VISITOR)

    expect(cookieNamed(response, '__Host-sm-ledvery-last')).toContain('=google; Path=/; Secure; SameSite=Lax; Max-Age=2592000')
    const session = cookieNamed(response, 'sm_session')
    expect(session).toContain(`sm_session=${TOKEN}`)
    expect(session).toContain('HttpOnly')
    expect(session).toContain('Secure')
    expect(cookieNamed(response, 'sm_user_id')).toContain(USER)
    for (const name of Object.keys(flow)) expect(cookieNamed(response, name)).toContain('Max-Age=0')
    expect(await leaksToken(response)).toBe(false)
    expect(onSignedIn).toHaveBeenCalledWith(
      { userId: USER, isNewUser: true, isNewLink: true, provider: 'google' },
      expect.any(Request)
    )
  })

  it('signs the person in even when the application follow-up fails', async () => {
    fetcher.mockResolvedValueOnce(signedInAnswer())
    const { GET } = createLedverySignInRoutes(config({ onSignedIn: () => { throw new Error('follow-up broke') } }))
    const response = await GET(
      request('callback', { query: { code: 'c', state: 'state-1.signature' }, cookies: flow }),
      params('callback')
    )
    expect(location(response).pathname).toBe('/creator/ana')
    expect(cookieNamed(response, 'sm_session')).toContain(TOKEN)
  })

  it('sends the cookies the application follow-up returns, never a session of its own', async () => {
    fetcher.mockResolvedValueOnce(signedInAnswer({ is_new_user: true }))
    const { GET } = createLedverySignInRoutes(
      config({
        onSignedIn: async result => ({
          cookies: [
            `signup_method=${result.provider}; Path=/; Max-Age=600; SameSite=Lax`,
            'sm_session=forged; Path=/',
            'sm_user_id=forged; Path=/',
            '__Host-sm-ledvery-link=forged; Path=/; Secure',
            'bad name=1',
            'split=1\r\nSet-Cookie: sm_session=forged',
            7 as unknown as string,
          ],
        }),
      })
    )
    const response = await GET(
      request('callback', { query: { code: 'c', state: 'state-1.signature' }, cookies: flow }),
      params('callback')
    )
    expect(cookieNamed(response, 'signup_method')).toBe('signup_method=google; Path=/; Max-Age=600; SameSite=Lax')
    expect(cookieNamed(response, 'sm_session')).toContain(`sm_session=${TOKEN}`)
    expect(setCookies(response).filter(c => c.includes('forged'))).toEqual([])
    expect(cookieNamed(response, '__Host-sm-ledvery-link')).toContain('Max-Age=0')
    expect(setCookies(response).some(c => c.startsWith('bad name') || c.startsWith('split'))).toBe(false)
  })

  it('applies the session cookie options the application uses elsewhere', async () => {
    fetcher.mockResolvedValueOnce(signedInAnswer())
    const { GET } = createLedverySignInRoutes(config({ cookies: { domain: '.example.com', maxAge: 60 } }))
    const response = await GET(
      request('callback', { query: { code: 'c', state: 'state-1.signature' }, cookies: flow }),
      params('callback')
    )
    const session = cookieNamed(response, 'sm_session')
    expect(session).toContain('Domain=.example.com')
    expect(session).toContain('Max-Age=60')
  })

  it('refuses a return that this browser did not begin', async () => {
    const { GET } = createLedverySignInRoutes(config())
    const cases: Array<{ query: Record<string, string>; cookies: Record<string, string> }> = [
      { query: { code: 'c', state: 'state-1.signature' }, cookies: {} },
      { query: { code: 'c', state: 'another-state' }, cookies: flow },
      { query: { code: 'c', state: 'state-1.signaturE' }, cookies: flow },
      { query: { code: 'c' }, cookies: flow },
      { query: { state: 'state-1.signature' }, cookies: flow },
      { query: { code: 'x'.repeat(4097), state: 'state-1.signature' }, cookies: flow },
    ]
    for (const { query, cookies } of cases) {
      const response = await GET(request('callback', { query, cookies }), params('callback'))
      expect(location(response).searchParams.get('error'), JSON.stringify(query)).toBe('expired')
      expect(cookieNamed(response, 'sm_session')).toBeUndefined()
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('reports a sign-in the person cancelled at Ledvery', async () => {
    const { GET } = createLedverySignInRoutes(config())
    const response = await GET(
      request('callback', { query: { error: 'access_denied', state: 'state-1.signature' }, cookies: flow }),
      params('callback')
    )
    expect(location(response).searchParams.get('error')).toBe('cancelled')
    expect(location(response).searchParams.get('next')).toBe('/creator/ana')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('opens the connect step when the address already has an account here', async () => {
    fetcher.mockResolvedValueOnce(
      Response.json(
        { success: false, data: { challenge_id: CHALLENGE, email_hint: 'a***@example.com', methods: ['password'] }, error: { code: 'LINK_REQUIRED' } },
        { status: 409 }
      )
    )
    const { GET } = createLedverySignInRoutes(config({ signInPath: '/auth' }))
    const response = await GET(
      request('callback', { query: { code: 'c', state: 'state-1.signature' }, cookies: flow }),
      params('callback')
    )
    expect(location(response).pathname + location(response).search).toBe('/auth?link=1')
    expect(cookieNamed(response, '__Host-sm-ledvery-link')).toContain(`=${CHALLENGE};`)
    expect(cookieNamed(response, '__Host-sm-ledvery-return')).toContain('=%2Fcreator%2Fana;')
    expect(cookieNamed(response, '__Host-sm-ledvery-state')).toContain('Max-Age=0')
    expect(cookieNamed(response, 'sm_session')).toBeUndefined()
  })

  it('asks for a fresh sign-in once when that connects the account without a password', async () => {
    const offered = () =>
      Response.json(
        { success: false, data: { challenge_id: CHALLENGE, methods: ['password', 'sign_in_again'] }, error: { code: 'LINK_REQUIRED' } },
        { status: 409 }
      )
    const { GET } = createLedverySignInRoutes(config())
    fetcher.mockResolvedValueOnce(offered())
    const first = await GET(
      request('callback', { query: { code: 'c', state: 'state-1.signature' }, cookies: flow }),
      params('callback')
    )
    expect(location(first).pathname).toBe('/api/auth/ledvery/start')
    expect(Object.fromEntries(location(first).searchParams)).toEqual({
      provider: 'google',
      next: '/creator/ana',
      fresh: '1',
    })
    // The visitor travels in its cookie, never in an address.
    expect(cookieNamed(first, '__Host-sm-ledvery-visitor')).toContain(`=${VISITOR};`)
    expect(cookieNamed(first, '__Host-sm-ledvery-link')).toContain('Max-Age=0')
    expect(cookieNamed(first, 'sm_session')).toBeUndefined()

    // That start asks Ledvery to sign the person in again and remembers it did.
    fetcher.mockResolvedValueOnce(authorizeAnswer({ prompt: 'login' }))
    // The browser arrives there by redirect from Ledvery's site.
    const again = await GET(
      request('start', {
        query: Object.fromEntries(location(first).searchParams),
        init: { headers: { 'sec-fetch-site': 'cross-site' } },
        cookies: { '__Host-sm-ledvery-visitor': VISITOR },
      }),
      params('start')
    )
    expect(new URL(fetcher.mock.calls[1][0]).searchParams.get('prompt')).toBe('login')
    expect(cookieNamed(again, '__Host-sm-ledvery-fresh')).toContain('=1;')
    expect(cookieNamed(again, '__Host-sm-ledvery-visitor')).toContain(VISITOR)

    // Still not connected after the fresh sign-in: the connect step, no loop.
    fetcher.mockResolvedValueOnce(offered())
    const second = await GET(
      request('callback', {
        query: { code: 'c2', state: 'state-1.signature' },
        cookies: { ...flow, '__Host-sm-ledvery-fresh': '1' },
      }),
      params('callback')
    )
    expect(location(second).pathname + location(second).search).toBe('/sign-in?link=1')
    expect(cookieNamed(second, '__Host-sm-ledvery-link')).toContain(`=${CHALLENGE};`)
    expect(cookieNamed(second, '__Host-sm-ledvery-fresh')).toContain('Max-Age=0')

    // An ordinary start never asks for it, and password-only offers go to the connect step.
    fetcher.mockResolvedValueOnce(authorizeAnswer())
    await GET(request('start', { query: { provider: 'google', fresh: 'yes' } }), params('start'))
    expect(new URL(fetcher.mock.calls[3][0]).searchParams.has('prompt')).toBe(false)
    for (const methods of [['password'], 'sign_in_again', undefined, [{ sign_in_again: true }]]) {
      fetcher.mockResolvedValueOnce(
        Response.json({ success: false, data: { challenge_id: CHALLENGE, methods }, error: { code: 'LINK_REQUIRED' } }, { status: 409 })
      )
      const response = await GET(
        request('callback', { query: { code: 'c', state: 'state-1.signature' }, cookies: flow }),
        params('callback')
      )
      expect(location(response).pathname, JSON.stringify(methods)).toBe('/sign-in')
    }
  })

  it('never signs in on an answer that is not a session', async () => {
    const { GET } = createLedverySignInRoutes(config())
    const cases: Array<[Response, string]> = [
      [Response.json({ success: false, error: { code: 'MFA_REQUIRED' }, data: { pending_token: 'p' } }, { status: 202 }), 'mfa_required'],
      [Response.json({ success: false, error: { code: 'MFA_SETUP_REQUIRED' } }, { status: 403 }), 'mfa_required'],
      [Response.json({ success: false, error: { code: 'FORBIDDEN', message: 'Account is suspended.' } }, { status: 403 }), 'denied'],
      [Response.json({ success: false, error: { code: 'LINK_REQUIRED' }, data: { challenge_id: 'not-a-uuid' } }, { status: 409 }), 'denied'],
      [Response.json({ success: true, data: { user: { id: USER } } }), 'unavailable'],
      [Response.json({ success: true, data: { session_token: TOKEN, user: { id: '../../admin' } } }), 'unavailable'],
      [new Response('<html>bad gateway</html>', { status: 502 }), 'denied'],
    ]
    for (const [answer, code] of cases) {
      fetcher.mockResolvedValueOnce(answer)
      const response = await GET(
        request('callback', { query: { code: 'c', state: 'state-1.signature' }, cookies: flow }),
        params('callback')
      )
      expect(location(response).searchParams.get('error'), code).toBe(code)
      expect(cookieNamed(response, 'sm_session')).toBeUndefined()
      expect(await leaksToken(response)).toBe(false)
    }
  })

  it('reports an outage instead of failing the page', async () => {
    fetcher.mockRejectedValueOnce(new Error('network down'))
    const { GET } = createLedverySignInRoutes(config())
    const response = await GET(
      request('callback', { query: { code: 'c', state: 'state-1.signature' }, cookies: flow }),
      params('callback')
    )
    expect(location(response).searchParams.get('error')).toBe('unavailable')
  })

  it('answers 404 for any other action', async () => {
    const { GET, POST } = createLedverySignInRoutes(config())
    expect((await GET(request('link'), params('link'))).status).toBe(404)
    expect((await GET(request('session'), params('session'))).status).toBe(404)
    expect((await POST(request('start', { init: { method: 'POST' } }), params('start'))).status).toBe(404)
  })
})

describe('link', () => {
  const cookies = { '__Host-sm-ledvery-link': CHALLENGE, '__Host-sm-ledvery-return': '/creator/ana' }
  function post(body: unknown, options: { headers?: Record<string, string>; cookies?: Record<string, string> } = {}) {
    return request('link', {
      cookies: options.cookies ?? cookies,
      init: {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': 'application/json', ...options.headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      },
    })
  }

  it('connects the account after its password and signs in', async () => {
    fetcher.mockResolvedValueOnce(signedInAnswer({ is_new_link: true }))
    const onSignedIn = vi.fn()
    const { POST } = createLedverySignInRoutes(config({ onSignedIn }))
    const response = await POST(post({ password: 'пароль-密码-😀', mfa_code: '123456' }), params('link'))
    expect(response.status).toBe(200)
    expect(await response.clone().json()).toEqual({ success: true, data: { next: '/creator/ana' } })

    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(url).pathname).toBe('/v1/auth/oauth/ledvery/link')
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({ challenge_id: CHALLENGE, password: 'пароль-密码-😀', mfa_code: '123456' })
    expect(cookieNamed(response, 'sm_session')).toContain(TOKEN)
    expect(cookieNamed(response, '__Host-sm-ledvery-link')).toContain('Max-Age=0')
    expect(await leaksToken(response)).toBe(false)
    expect(onSignedIn).toHaveBeenCalledWith(
      { userId: USER, isNewUser: false, isNewLink: true, provider: undefined },
      expect.any(Request)
    )
  })

  it('accepts only a JSON request from the application itself', async () => {
    const { POST } = createLedverySignInRoutes(config())
    const refused: Record<string, string>[] = [
      { origin: 'https://evil.example' },
      { origin: 'https://www.example.com.evil.example' },
      { origin: 'null' },
      { 'content-type': 'application/x-www-form-urlencoded' },
      { 'content-type': 'text/plain' },
    ]
    for (const headers of refused) {
      const response = await POST(post({ password: 'p' }, { headers }), params('link'))
      expect(response.status, JSON.stringify(headers)).toBe(403)
    }
    const noOrigin = request('link', { cookies, init: { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"password":"p"}' } })
    expect((await POST(noOrigin, params('link'))).status).toBe(403)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('needs the connect step this browser was given and a password', async () => {
    const { POST } = createLedverySignInRoutes(config())
    const expired = await POST(post({ password: 'p' }, { cookies: {} }), params('link'))
    expect([expired.status, (await expired.json()).error.code]).toEqual([400, 'LINK_EXPIRED'])
    const forged = await POST(post({ password: 'p' }, { cookies: { '__Host-sm-ledvery-link': '../other' } }), params('link'))
    expect((await forged.json()).error.code).toBe('LINK_EXPIRED')
    for (const body of [{}, { password: '' }, { password: 7 }, { password: 'x'.repeat(1025) }, 'not json', '[]', 'null']) {
      const response = await POST(post(body), params('link'))
      expect([response.status, (await response.json()).error.code], JSON.stringify(body)).toEqual([400, 'INVALID_CREDENTIALS'])
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('passes on why Auth refused, and the emailed-code step', async () => {
    const { POST } = createLedverySignInRoutes(config())
    fetcher.mockResolvedValueOnce(Response.json({ success: false, error: { code: 'LINK_FAILED' } }, { status: 401 }))
    const wrong = await POST(post({ password: 'wrong' }), params('link'))
    expect([wrong.status, (await wrong.json()).error.code]).toEqual([401, 'LINK_FAILED'])
    expect(cookieNamed(wrong, 'sm_session')).toBeUndefined()

    fetcher.mockResolvedValueOnce(
      Response.json(
        { success: false, error: { code: 'LOGIN_CHALLENGE_REQUIRED', message: JSON.stringify({ challenge_token: 'challenge-abc' }) } },
        { status: 403 }
      )
    )
    const challenged = await POST(post({ password: 'right' }), params('link'))
    expect(challenged.status).toBe(409)
    expect(await challenged.json()).toEqual({ success: false, code: 'LOGIN_CHALLENGE_REQUIRED', challenge_token: 'challenge-abc' })

    fetcher.mockResolvedValueOnce(
      Response.json({ success: false, error: { code: 'LOGIN_CHALLENGE_REQUIRED', message: 'not json' } }, { status: 403 })
    )
    const unreadable = await POST(post({ password: 'right' }), params('link'))
    expect([unreadable.status, (await unreadable.json()).error.code]).toEqual([403, 'LOGIN_CHALLENGE_REQUIRED'])

    fetcher.mockRejectedValueOnce(new Error('network down'))
    const outage = await POST(post({ password: 'right' }), params('link'))
    expect([outage.status, (await outage.json()).error.code]).toEqual([503, 'UNAVAILABLE'])
  })

  it('does not connect over an account that signed in meanwhile', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { id: USER } }))
    const { POST } = createLedverySignInRoutes(config())
    const response = await POST(post({ password: 'p' }, { cookies: { ...cookies, sm_session: 'live' } }), params('link'))
    expect([response.status, (await response.json()).error.code]).toEqual([409, 'ACCOUNT_CHANGED'])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

describe('sign-in inside the card', () => {
  const ATTEMPT = '01a26d10-1e8f-7c55-9a5e-3f2a8f9d0c11'
  function post(action: string, body: unknown, options: { headers?: Record<string, string>; cookies?: Record<string, string> } = {}) {
    return request(action, {
      cookies: options.cookies,
      init: {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': 'application/json', 'x-anonymous-id': VISITOR, ...options.headers },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      },
    })
  }
  const codeSent = (field: string, value: string) =>
    Response.json({ success: true, data: { [field]: value, attempt_id: ATTEMPT, resend_after_seconds: 30, expires_in_seconds: 600 } })

  it('asks Auth to email a code and answers only what the card needs', async () => {
    fetcher.mockResolvedValueOnce(codeSent('email', 'ana@example.com'))
    const { POST } = createLedverySignInRoutes(config())
    const response = await POST(post('email-start', { email: '  Ana@Example.com ' }), params('email-start'))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      success: true,
      data: { email: 'ana@example.com', attempt_id: ATTEMPT, resend_after_seconds: 30, expires_in_seconds: 600 },
    })
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(url).pathname).toBe('/v1/auth/oauth/ledvery/email-native/start')
    expect(JSON.parse(init.body)).toEqual({ email: 'Ana@Example.com' })
    expect(init.headers['x-api-key']).toBe('sm_sk_test')
    expect(response.headers.get('cache-control')).toContain('no-store')
  })

  it('texts a code through the phone route and passes on why Auth refused, with its sentence', async () => {
    fetcher.mockResolvedValueOnce(
      Response.json(
        { success: false, error: { code: 'PHONE_NOT_SUPPORTED', message: "We can't text numbers in that country yet. Sign in another way." } },
        { status: 400 }
      )
    )
    const { POST } = createLedverySignInRoutes(config())
    const response = await POST(post('phone-start', { phone: '+919876543210' }), params('phone-start'))
    expect(new URL(fetcher.mock.calls[0][0]).pathname).toBe('/v1/auth/oauth/ledvery/phone-native/start')
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      success: false,
      error: { code: 'PHONE_NOT_SUPPORTED', message: "We can't text numbers in that country yet. Sign in another way." },
    })
  })

  it('accepts only a JSON request from the application itself, with the address or number', async () => {
    const { POST } = createLedverySignInRoutes(config())
    const wrong: Record<string, string>[] = [{ origin: 'https://evil.example' }, { 'content-type': 'text/plain' }]
    for (const headers of wrong) {
      const response = await POST(post('email-start', { email: 'ana@example.com' }, { headers }), params('email-start'))
      expect(response.status).toBe(403)
    }
    for (const body of [{}, { email: '' }, { email: 7 }, { email: 'x'.repeat(321) }, 'not json']) {
      const response = await POST(post('email-start', body), params('email-start'))
      expect(response.status).toBe(400)
      expect((await response.json()).error.code).toBe('EMAIL_INVALID')
    }
    const missingCode = await POST(post('phone-finish', { phone: '+15555550123' }), params('phone-finish'))
    expect((await missingCode.json()).error.code).toBe('PHONE_CODE_INVALID')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('keeps enrolled phone sign-in and pending MFA distinct from creating a phone account', async () => {
    const message = JSON.stringify({ pending_token: 'pending-test', mfa_method: 'totp' })
    fetcher.mockResolvedValueOnce(Response.json({ success: false, error: { code: 'MFA_REQUIRED', message } }, { status: 202 }))
    const onMfaRequired = vi.fn(() => Response.json({ success: false, error: { code: 'MFA_REQUIRED' } }, { status: 409 }))
    const { POST } = createLedverySignInRoutes(config({ enrolledPhoneOnly: true, onMfaRequired }))
    const response = await POST(post('phone-finish', { phone: '+15555550123', code: '654321', attempt_id: ATTEMPT }), params('phone-finish'))
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(url).pathname).toBe('/v1/auth/oauth/ledvery/reader-methods')
    expect(JSON.parse(init.body).action).toBe('phone_login')
    expect(onMfaRequired).toHaveBeenCalledWith(message, 'phone')
    expect(response.headers.get('set-cookie')).toBeNull()
    expect(await response.text()).not.toContain('pending-test')
  })

  it('signs in with the code, in cookies only, credits the visit and tells the application how', async () => {
    fetcher.mockResolvedValueOnce(signedInAnswer({ is_new_user: true }))
    const onSignedIn = vi.fn()
    const { POST } = createLedverySignInRoutes(config({ onSignedIn }))
    const response = await POST(
      post('email-finish', { email: 'ana@example.com', code: '123 456', attempt_id: ATTEMPT, next: '/creator/ana?tab=posts' }),
      params('email-finish')
    )
    expect(response.status).toBe(200)
    expect(await response.clone().json()).toEqual({ success: true, data: { next: '/creator/ana?tab=posts', is_new_user: true } })
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(url).pathname).toBe('/v1/auth/oauth/ledvery/email-native/finish')
    expect(JSON.parse(init.body)).toEqual({ email: 'ana@example.com', code: '123 456', attempt_id: ATTEMPT })
    expect(init.headers['x-anonymous-id']).toBe(VISITOR)
    expect(cookieNamed(response, 'sm_session')).toContain(TOKEN)
    expect(await leaksToken(response)).toBe(false)
    expect(onSignedIn).toHaveBeenCalledWith({ userId: USER, isNewUser: true, isNewLink: false, provider: 'email' }, expect.any(Request))
  })

  it('finishes a phone sign-in through the phone route and keeps the person on the site', async () => {
    fetcher.mockResolvedValueOnce(signedInAnswer())
    const onSignedIn = vi.fn()
    const { POST } = createLedverySignInRoutes(config({ onSignedIn }))
    const response = await POST(
      post('phone-finish', { phone: '+15555550123', code: '654321', attempt_id: ATTEMPT, next: 'https://evil.example/' }),
      params('phone-finish')
    )
    expect(new URL(fetcher.mock.calls[0][0]).pathname).toBe('/v1/auth/oauth/ledvery/phone-native/verify')
    expect(await response.json()).toEqual({ success: true, data: { next: '/', is_new_user: false } })
    expect(onSignedIn.mock.calls[0][0].provider).toBe('phone')
  })

  it('opens the connect step when the address already has an account here', async () => {
    fetcher.mockResolvedValueOnce(
      Response.json({ success: false, error: { code: 'LINK_REQUIRED' }, data: { challenge_id: CHALLENGE, methods: ['password'] } }, { status: 409 })
    )
    const { POST } = createLedverySignInRoutes(config({ signInPath: '/auth' }))
    const response = await POST(
      post('email-finish', { email: 'ana@example.com', code: '123456', attempt_id: ATTEMPT, next: '/creator/ana' }),
      params('email-finish')
    )
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ success: false, error: { code: 'LINK_REQUIRED' }, data: { redirect: '/auth?link=1' } })
    expect(cookieNamed(response, '__Host-sm-ledvery-link')).toContain(CHALLENGE)
    expect(cookieNamed(response, '__Host-sm-ledvery-return')).toContain(encodeURIComponent('/creator/ana'))
    expect(cookieNamed(response, 'sm_session')).toBeUndefined()
  })

  it('never sends the person to another site after signing in', async () => {
    const { POST } = createLedverySignInRoutes(config())
    for (const next of ['/.//evil.example/x', '//evil.example', '/\\evil.example', '/%2F/evil.example', 'https://evil.example/']) {
      fetcher.mockResolvedValueOnce(signedInAnswer())
      const response = await POST(post('email-finish', { email: 'a@example.com', code: '123456', attempt_id: ATTEMPT, next }), params('email-finish'))
      const target = (await response.json()).data.next as string
      expect(new URL(target, ORIGIN).origin, next).toBe(ORIGIN)
      expect(target.startsWith('//'), next).toBe(false)
    }
  })

  it('passes on the sentence of a refusal, never the text of a server failure', async () => {
    const { POST } = createLedverySignInRoutes(config())
    fetcher.mockResolvedValueOnce(
      Response.json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'A database error occurred' } }, { status: 500 })
    )
    const response = await POST(post('email-finish', { email: 'a@example.com', code: '123456', attempt_id: ATTEMPT }), params('email-finish'))
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ success: false, error: { code: 'INTERNAL_ERROR' } })
  })

  it('never signs in on an answer that is not a session, and reports an outage', async () => {
    const { POST } = createLedverySignInRoutes(config())
    fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { user: { id: USER } } }))
    let response = await POST(post('email-finish', { email: 'a@example.com', code: '123456', attempt_id: ATTEMPT }), params('email-finish'))
    expect(response.status).toBe(503)
    expect(cookieNamed(response, 'sm_session')).toBeUndefined()
    fetcher.mockRejectedValueOnce(new TypeError('network'))
    response = await POST(post('email-start', { email: 'a@example.com' }), params('email-start'))
    expect(response.status).toBe(503)
    expect((await response.json()).error.code).toBe('UNAVAILABLE')
  })

  it('saves only a trimmed name in the authenticated profile from the same site', async () => {
    const { POST } = createLedverySignInRoutes(config())
    const payload = { full_name: '  Ана 李 🌱  ', phone: 'ignored' }
    const cookies = { sm_session: TOKEN }
    const save = (request: Request) => POST(request, params('profile-name'))
    expect((await save(post('profile-name', payload))).status).toBe(401)
    expect((await save(post('profile-name', payload, { cookies, headers: { origin: 'https://evil.example' } }))).status).toBe(403)
    expect((await save(post('profile-name', { full_name: ' ' }, { cookies }))).status).toBe(400)
    fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { id: USER } }))
    expect((await save(post('profile-name', payload, { cookies }))).status).toBe(200)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(url).pathname).toBe('/v1/auth/profile')
    expect(init.method).toBe('PATCH')
    expect(init.headers.authorization).toBe('Bearer ' + TOKEN)
    expect(JSON.parse(init.body)).toEqual({ full_name: 'Ана 李 🌱' })
  })

  it('keeps a phone number with the signed-in account through Auth, with the session', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { id: USER, phone: '+919876543210', phone_verified: false } }))
    const { POST } = createLedverySignInRoutes(config())
    const response = await POST(
      post('phone-number', { phone: '+919876543210' }, { cookies: { sm_session: TOKEN } }),
      params('phone-number')
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ success: true, data: { phone: '+919876543210' } })
    const [url, init] = fetcher.mock.calls[0]
    expect(new URL(url).pathname).toBe('/v1/auth/profile')
    expect(init.method).toBe('PATCH')
    expect(init.headers.authorization).toBe('Bearer ' + TOKEN)
    expect(JSON.parse(init.body)).toEqual({ phone: '+919876543210' })

    const signedOut = await POST(post('phone-number', { phone: '+919876543210' }), params('phone-number'))
    expect(signedOut.status).toBe(401)
    const elsewhere = await POST(
      post('phone-number', { phone: '+919876543210' }, { cookies: { sm_session: TOKEN }, headers: { origin: 'https://evil.example' } }),
      params('phone-number')
    )
    expect(elsewhere.status).toBe(403)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })
})

describe('the sign-in page', () => {
  it('knows the connect step from the cookie the callback set, on https and on http', async () => {
    const store = (names: string[]) => ({ has: (name: string) => names.includes(name) })
    expect(ledveryLinkPending(store(['__Host-sm-ledvery-link']))).toBe(true)
    expect(ledveryLinkPending(store(['sm-ledvery-link']))).toBe(true)
    // On a live site only the cookie another subdomain cannot set counts.
    vi.stubEnv('NODE_ENV', 'production')
    expect(ledveryLinkPending(store(['sm-ledvery-link']))).toBe(false)
    expect(ledveryLinkPending(store(['__Host-sm-ledvery-link']))).toBe(true)
    vi.unstubAllEnvs()
    expect(ledveryLinkPending(store(['sm_session', '__Host-sm-ledvery-state', 'sm-ledvery-return']))).toBe(false)
    expect(ledveryLinkPending(store([]))).toBe(false)
  })
})

describe('configuration', () => {
  it('trusts another Ledvery origin only when the server is told to', async () => {
    const elsewhere = 'https://ledvery.staging.test/authorize'
    fetcher.mockResolvedValueOnce(authorizeAnswer({}, elsewhere))
    const byConfig = createLedverySignInRoutes(config({ issuer: 'https://ledvery.staging.test' }))
    expect(location(await byConfig.GET(request('start', { query: { provider: 'google' } }), params('start'))).origin).toBe('https://ledvery.staging.test')

    process.env.SCALEMULE_LEDVERY_ISSUER = 'https://ledvery.staging.test'
    try {
      fetcher.mockResolvedValueOnce(authorizeAnswer({}, elsewhere))
      const byEnv = createLedverySignInRoutes(config())
      expect(location(await byEnv.GET(request('start', { query: { provider: 'google' } }), params('start'))).origin).toBe('https://ledvery.staging.test')
      // And then the usual Ledvery address is the foreign one.
      fetcher.mockResolvedValueOnce(authorizeAnswer())
      expect(location(await byEnv.GET(request('start', { query: { provider: 'google' } }), params('start'))).searchParams.get('error')).toBe('unavailable')
    } finally {
      delete process.env.SCALEMULE_LEDVERY_ISSUER
    }
  })

  it('refuses an upstream Ledvery does not have', () => {
    expect(() =>
      createLedverySignInRoutes(config({ providers: { github: 'github' as never } }))
    ).toThrow(/Unknown Ledvery upstream/)
  })

  it('reports a missing key as an outage, never as a sign-in', async () => {
    const saved = process.env.SCALEMULE_API_KEY
    delete process.env.SCALEMULE_API_KEY
    try {
      const { GET } = createLedverySignInRoutes({ origin: ORIGIN, clientId: 'example-web', client: { gatewayUrl: GATEWAY } })
      const response = await GET(request('start', { query: { provider: 'google' } }), params('start'))
      expect(location(response).searchParams.get('error')).toBe('unavailable')
      expect(fetcher).not.toHaveBeenCalled()
    } finally {
      if (saved !== undefined) process.env.SCALEMULE_API_KEY = saved
    }
  })
})

describe('same-site discovery', () => {
  it('returns the intersection of offered and connected routes without credentials', async () => {
    fetcher.mockResolvedValueOnce(Response.json({ client_id: 'example-web', methods: ['apple','email','facebook','google'] }))
      .mockResolvedValueOnce(Response.json({ email: true, phone: false }))
    const { GET } = createLedverySignInRoutes(config({ discoverMethods: true, providers: { email: 'scalemule_consumer', facebook: 'facebook' } }))
    const result = await GET(request('methods'), params('methods'))
    expect(result.headers.get('cache-control')).toContain('no-store')
    expect(await result.json()).toEqual({ methods: ['email', 'facebook'], inCard: { email: true, phone: false, phoneCountryCodes: [] } })
    const disabled = createLedverySignInRoutes(config())
    expect((await disabled.GET(request('methods'), params('methods'))).status).toBe(404)
  })
})
