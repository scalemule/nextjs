import { beforeEach, describe, expect, it, vi } from 'vitest'
const session = vi.hoisted(() => vi.fn())
vi.mock('./cookies', async importOriginal => ({ ...await importOriginal<typeof import('./cookies')>(), getSession: session }))
import { browserProxy, resolveBrowserServices, REFUSED_BROWSER_SERVICES } from './browser-proxy'
const config = { publishableKey: 'sm_pb_test_app', client: { gatewayUrl: 'https://api.example.com' }, cookies: { secure: true } }
const fetcher = vi.fn()
function request(path = 'v1/storage/files', extra: RequestInit = {}) {
  return new Request(`https://app.example.com/api/auth/client/${path}`, {
    headers: { 'x-api-key': config.publishableKey, 'sec-fetch-site': 'same-origin', ...Object.fromEntries(new Headers(extra.headers)) },
    ...Object.fromEntries(Object.entries(extra).filter(([key]) => key !== 'headers')),
  })
}
beforeEach(() => {
  session.mockResolvedValue({ sessionToken: 'cookie-secret', userId: 'user-one' })
  fetcher.mockReset().mockResolvedValue(Response.json({ success: true, data: { files: [] } }))
  vi.stubGlobal('fetch', fetcher)
})
describe('cookie-authenticated browser proxy', () => {
  it('forwards only the configured publishable key and cookie session', async () => {
    const response = await browserProxy(request(undefined, { headers: { Authorization: 'Bearer injected', 'x-app-id': 'other-tenant', 'x-sm-internal-token': 'forged', 'x-sm-forwarded-client-ip': 'fake' } }), ['v1', 'storage', 'files'], config)
    expect(response.status).toBe(200)
    const [url, init] = fetcher.mock.calls[0]
    expect(url.toString()).toBe('https://api.example.com/v1/storage/files')
    expect(init.headers.get('authorization')).toBe('Bearer cookie-secret')
    expect(session).toHaveBeenCalledWith({ allowBearer: false })
    expect(init.headers.get('x-api-key')).toBe(config.publishableKey)
    for (const name of ['cookie', 'x-app-id', 'x-sm-internal-token', 'x-sm-forwarded-client-ip']) expect(init.headers.has(name)).toBe(false)
    expect(init.redirect).toBe('error')
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
  it('mints tickets on the configured public gateway, preserving the browser routing path', async () => {
    await browserProxy(request('v1/realtime/ws/ticket', { method: 'POST', headers: { origin: 'https://app.example.com' } }), ['v1', 'realtime', 'ws', 'ticket'], { ...config, browserGatewayUrl: 'https://public.example.com' })
    expect(fetcher.mock.calls[0][0].origin).toBe('https://public.example.com')
    expect(fetcher.mock.calls[0][1].headers.get('origin')).toBe('https://app.example.com')
  })
  it('rejects cross-origin requests and other tenant keys before sending credentials', async () => {
    for (const headers of [{ 'sec-fetch-site': 'cross-site', origin: 'https://attacker.example' }, { 'x-api-key': 'sm_pb_other_app' }, { 'x-api-key': '' }] as Record<string, string>[]) {
      expect((await browserProxy(request(undefined, { headers }), ['v1', 'storage', 'files'], config)).status).toBe(403)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('never uses secret keys or allows platform and session-issuing auth paths', async () => {
    expect((await browserProxy(request(), ['v1', 'storage', 'files'], { ...config, publishableKey: 'sm_sk_server' })).status).toBe(503)
    for (const path of [['v1', 'ops', 'deployments'], ['v1', 'auth', 'login'], ['v1', 'storage', '..', 'auth'], ['v1', 'storage', '%2e%2e'], ['v1', 'storage', 'a/b']]) {
      expect((await browserProxy(request(), path, config)).status).toBe(404)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('requires a live cookie session for data requests', async () => {
    session.mockResolvedValue(null)
    expect((await browserProxy(request(), ['v1', 'storage', 'files'], config)).status).toBe(401)
    expect(fetcher).not.toHaveBeenCalled()
  })
  it('consumes rotation into HTTP-only cookies without leaking headers', async () => {
    fetcher.mockResolvedValue(Response.json({ ticket: 'short-lived-ticket' }, { headers: { 'x-rotated-session-token': 'rotated-secret', 'set-cookie': 'upstream=secret' } }))
    const response = await browserProxy(request('v1/realtime/ws/ticket', { method: 'POST' }), ['v1', 'realtime', 'ws', 'ticket'], config)
    expect(response.headers.get('x-rotated-session-token')).toBeNull()
    expect(response.headers.getSetCookie().join(';')).toContain('sm_session=rotated-secret')
    expect(response.headers.getSetCookie().join(';')).toContain('HttpOnly')
    expect(response.headers.getSetCookie().join(';')).not.toContain('upstream=')
    expect(await response.json()).toEqual({ ticket: 'short-lived-ticket' })
  })
  it('consumes OAuth login credentials into a cookie and returns only identity', async () => {
    session.mockResolvedValue(null)
    fetcher.mockResolvedValue(Response.json({ success: true, data: { session_token: 'oauth-secret', refresh_token: 'refresh-secret', user: { id: 'oauth-user' } } }))
    const response = await browserProxy(request('v1/auth/oauth/callback', { method: 'POST' }), ['v1', 'auth', 'oauth', 'callback'], config)
    expect(await response.json()).toEqual({ success: true, data: { authenticated: true, user: { id: 'oauth-user' } } })
    expect(response.headers.getSetCookie().join(';')).toContain('sm_session=oauth-secret')
  })
})

it.each([['PATCH', 'profile'], ['POST', 'delete-account']])('preserves authenticated useUser operation %s %s', async (method, operation) => {
  const response = await browserProxy(request(`v1/auth/${operation}`, { method }), ['v1', 'auth', operation], config)
  expect(response.status).toBe(200)
  expect(fetcher.mock.calls[0][1].headers.get('authorization')).toBe('Bearer cookie-secret')
  if (operation === 'delete-account') {
    expect(response.headers.getSetCookie()).toHaveLength(2)
    expect(response.headers.getSetCookie().every(c => c.includes('Max-Age=0'))).toBe(true)
  }
})

it('preserves anonymous flag evaluation without adding an identity', async () => {
  session.mockResolvedValue(null)
  const response = await browserProxy(request('v1/flags/evaluate/all', { method: 'POST', headers: { 'x-anonymous-id': 'visitor-one' } }), ['v1', 'flags', 'evaluate', 'all'], config)
  expect(response.status).toBe(200)
  expect(fetcher.mock.calls[0][1].headers.has('authorization')).toBe(false)
  expect(fetcher.mock.calls[0][1].headers.get('x-anonymous-id')).toBe('visitor-one')
  expect(fetcher.mock.calls[0][1].headers.get('x-api-key')).toBe(config.publishableKey)
})


it.each([204, 205, 304])('preserves bodyless auth status %s and consumes rotation securely', async (status) => {
  fetcher.mockResolvedValueOnce(new Response(null, { status, headers: { 'x-rotated-session-token': 'replacement-secret' } }))
  const response = await browserProxy(request('v1/auth/me'), ['v1', 'auth', 'me'], config)
  expect(response.status).toBe(status)
  expect(await response.text()).toBe('')
  expect(response.headers.get('x-rotated-session-token')).toBeNull()
  expect(response.headers.getSetCookie().join(';')).toContain('sm_session=replacement-secret')
})

it('clears cookies when account deletion returns 204', async () => {
  fetcher.mockResolvedValueOnce(new Response(null, { status: 204 }))
  const response = await browserProxy(request('v1/auth/delete-account', { method: 'POST' }), ['v1', 'auth', 'delete-account'], config)
  expect(response.status).toBe(204)
  expect(response.headers.getSetCookie()).toHaveLength(2)
  expect(response.headers.getSetCookie().every(c => c.includes('Max-Age=0'))).toBe(true)
})


it('loads public feedback policy before sign-in while keeping user items private', async () => {
  session.mockResolvedValue(null)
  fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { enabled: false, allow_anonymous: false } }))
  const configResponse = await browserProxy(request('v1/feedback/widget-config'), ['v1', 'feedback', 'widget-config'], config)
  expect(configResponse.status).toBe(200)
  expect((await configResponse.json()).data).toEqual({ enabled: false, allow_anonymous: false })
  expect(fetcher.mock.calls[0][1].headers.has('authorization')).toBe(false)
  expect((await browserProxy(request('v1/feedback/items'), ['v1', 'feedback', 'items'], config)).status).toBe(401)
  expect(fetcher).toHaveBeenCalledOnce()
})

it('forwards the Photo and Video paths the SDK calls', async () => {
  for (const path of ['v1/photos/register', 'v1/photos/public/0190aaaa-0000-7000-8000-000000000001/manifest', 'v1/videos/register']) {
    fetcher.mockClear()
    const response = await browserProxy(request(path), path.split('/'), config)
    expect(response.status, path).toBe(200)
    expect(fetcher.mock.calls[0][0].toString()).toBe(`https://api.example.com/${path}`)
  }
  expect((await browserProxy(request('v1/vault/secrets'), ['v1', 'vault', 'secrets'], config)).status).toBe(404)
})

describe('per-application browser services', () => {
  const appServices = ['agent-projects', 'workspaces', 'agents'] as const
  const appConfig = { ...config, browserServices: appServices }

  it('keeps the extra services closed unless the application names them', async () => {
    for (const path of ['v1/agent-projects/projects', 'v1/workspaces/mine', 'v1/agents/agents']) {
      expect((await browserProxy(request(path), path.split('/'), config)).status, path).toBe(404)
      expect((await browserProxy(request(path), path.split('/'), { ...config, browserServices: [] })).status, path).toBe(404)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('forwards a named service with the publishable key and the cookie session only', async () => {
    const response = await browserProxy(
      request('v1/agent-projects/projects?container_id=c1', { headers: { Authorization: 'Bearer injected', 'x-app-id': 'other-tenant', 'x-sm-internal-token': 'forged', 'x-sm-workspace-id': 'ws-1' } }),
      ['v1', 'agent-projects', 'projects'], appConfig)
    expect(response.status).toBe(200)
    const [url, init] = fetcher.mock.calls[0]
    expect(url.toString()).toBe('https://api.example.com/v1/agent-projects/projects?container_id=c1')
    expect(init.headers.get('x-api-key')).toBe(config.publishableKey)
    expect(init.headers.get('authorization')).toBe('Bearer cookie-secret')
    expect(init.headers.get('x-sm-workspace-id')).toBe('ws-1')
    for (const name of ['cookie', 'x-app-id', 'x-sm-internal-token']) expect(init.headers.has(name)).toBe(false)
  })

  it('forwards every method the dashboard uses, PUT included', async () => {
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      fetcher.mockClear()
      const response = await browserProxy(request('v1/workspaces/w1', { method, body: '{}', headers: { 'content-type': 'application/json' } }), ['v1', 'workspaces', 'w1'], appConfig)
      expect(response.status, method).toBe(200)
      expect(fetcher.mock.calls[0][1].method).toBe(method)
    }
  })

  it('applies the same origin, key and session checks to a named service', async () => {
    for (const headers of [{ 'sec-fetch-site': 'cross-site', origin: 'https://attacker.example' }, { 'x-api-key': 'sm_pb_other_app' }, { 'x-api-key': '' }] as Record<string, string>[]) {
      expect((await browserProxy(request('v1/agents/agents', { headers }), ['v1', 'agents', 'agents'], appConfig)).status).toBe(403)
    }
    session.mockResolvedValue(null)
    expect((await browserProxy(request('v1/agents/agents'), ['v1', 'agents', 'agents'], appConfig)).status).toBe(401)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('refuses path traversal out of a named service', async () => {
    const attempts = [
      ['v1', 'agents', '..', 'auth', 'login'], ['v1', 'agents', '..', '..', 'internal', 'x'], ['v1', 'agents', '../auth/login'],
      ['v1', 'agents', '..%2Fauth%2Flogin'], ['v1', 'agents', '%2e%2e', 'vault'], ['v1', 'agents', '.', 'agents'], ['v1', 'agents', ''],
      ['v1', 'agents', 'a\\b'], ['v1', 'agents', 'a\u0000b'], ['v1', '..', 'agents'], ['v1', 'Agents', 'agents'], ['v1', 'agents-internal', 'x'],
      ['v2', 'agents', 'agents'], ['agents', 'agents'],
    ]
    for (const path of attempts) {
      expect((await browserProxy(request(), path, appConfig)).status, path.join('/')).toBe(404)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('does not open session-issuing auth routes or a service that was not named', async () => {
    for (const path of [['v1', 'auth', 'login'], ['v1', 'auth', 'register'], ['v1', 'agent-models', 'tenant-keys'], ['v1', 'vault', 'secrets'], ['v1', 'identity', 'api-keys']]) {
      expect((await browserProxy(request(undefined, { method: 'POST' }), path, appConfig)).status, path.join('/')).toBe(404)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('throws on a refused or malformed name', () => {
    for (const name of REFUSED_BROWSER_SERVICES) expect(() => resolveBrowserServices([name]), name).toThrow(/never available/)
    for (const name of ['auth', 'admin', 'internal']) expect(REFUSED_BROWSER_SERVICES.has(name)).toBe(true)
    for (const name of ['Agents', 'agents/..', '../auth', 'agents/agents', 'agents ', '', '-agents', 'agents-', 'a--b', 'agents%2f', 'агенты', 'a'.repeat(65), '*', 'v1/agents']) {
      expect(() => resolveBrowserServices([name]), JSON.stringify(name)).toThrow(TypeError)
    }
    expect(() => resolveBrowserServices([42 as unknown as string])).toThrow(TypeError)
    expect(() => resolveBrowserServices('agents' as unknown as string[])).toThrow(TypeError)
    expect(() => resolveBrowserServices(Array.from({ length: 17 }, (_, i) => `svc-${i}`))).toThrow(/at most/)
    expect([...resolveBrowserServices(appServices)]).toEqual([...appServices])
    expect(resolveBrowserServices(undefined).size).toBe(0)
  })

  it('answers 503 and forwards nothing when the list is invalid', async () => {
    const bad = { ...config, browserServices: ['agents', 'auth'] }
    for (const path of [['v1', 'agents', 'agents'], ['v1', 'auth', 'login'], ['v1', 'storage', 'files']]) {
      const response = await browserProxy(request(), path, bad)
      expect(response.status, path.join('/')).toBe(503)
      expect((await response.json()).error.code).toBe('BROWSER_SERVICES_INVALID')
    }
    expect(fetcher).not.toHaveBeenCalled()
  })
})

describe('storage policy and credential boundaries', () => {
  it.each([null, { sessionToken: 'account', userId: 'reader' }])('reads only the application policy without attaching a session (%o)', async value => {
    session.mockResolvedValue(value)
    fetcher.mockResolvedValue(Response.json({ success: true, data: { media_policy: 'moderated' } }))
    const response = await browserProxy(request('v1/storage/policy'), ['v1', 'storage', 'policy'], config)
    expect((await response.json()).data.media_policy).toBe('moderated')
    const [url, options] = fetcher.mock.calls[0]
    expect(url.href).toBe('https://api.example.com/v1/storage/policy')
    expect(options.headers.get('x-api-key')).toBe(config.publishableKey)
    expect(options.headers.has('authorization')).toBe(false)
    expect(options.method).toBe('GET')
  })

  it('refuses other storage requests and unauthenticated policy variants', async () => {
    session.mockResolvedValue(null)
    for (const [method, path] of [['POST', 'policy'], ['PUT', 'policy'], ['GET', 'policy/other'], ['GET', 'files'], ['GET', 'settings'], ['GET', 'policy?override=true']]) {
      const response = await browserProxy(request('v1/storage/' + path, { method }), ['v1', 'storage', ...path.split('?')[0].split('/')], config)
      expect(response.status).toBe(401)
    }
    const path = ['v1', 'storage', 'policy']
    for (const headers of [{ 'x-api-key': 'wrong' }, { 'sec-fetch-site': 'cross-site' }] as HeadersInit[]) {
      expect((await browserProxy(request(path.join('/'), { headers }), path, config)).status).toBe(403)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('does not expose export or the session list through the raw cookie proxy', async () => {
    for (const [method, action] of [['GET', 'me/export'], ['GET', 'sessions'], ['POST', 'export-data'], ['POST', 'email/change'], ['POST', 'password/change']]) {
      const path = ['v1', 'auth', ...action.split('/')]
      expect((await browserProxy(request(path.join('/'), { method }), path, config)).status).toBe(404)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })
})
