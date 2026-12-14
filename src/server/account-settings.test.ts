import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAuthRoutes } from './routes'

const jar = vi.hoisted(() => new Map<string, string>())
vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: (key: string) => jar.has(key) ? { value: jar.get(key) } : undefined }),
}))

const origin = 'https://site.example'
const gatewayUrl = 'https://gateway.example'
const routes = (apiKey = 'sm_sk_test_fixture') => createAuthRoutes({
  csrf: true, cookies: { secure: true }, client: { apiKey, gatewayUrl }
})
function post(path: string, body = {}, config = routes(), proof = '', headers = {}) {
  const req = new Request(origin + '/api/auth/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', Origin: origin,
      Cookie: 'sm_csrf=match; ' + proof, 'x-csrf-token': 'match', ...headers,
    },
    body: JSON.stringify(body),
  })
  return config.POST(req, { params: Promise.resolve({ scalemule: path.split('/') }) })
}
const fetcher = vi.fn()
const ok = (data: unknown) => Response.json({ success: true, data })
beforeEach(() => {
  jar.clear()
  jar.set('sm_session', 'prior')
  jar.set('sm_user_id', 'owner')
  vi.stubGlobal('fetch', fetcher.mockReset())
  vi.useFakeTimers({ toFake: ['Date'] })
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('authenticated credential changes', () => {
  it.each([
    ['password', { current_password: 'before', new_password: 'after123' }],
    ['email', { new_email: 'owner@example.org', password: 'before' }],
  ] as const)('sends only documented %s fields with the cookie session and preserves rotation', async (kind, body) => {
    fetcher.mockResolvedValue(Response.json({ success: true, data: { message: 'accepted' } }, { headers: { 'x-rotated-session-token': 'renewed' } }))
    const res = await post('change-' + kind, { ...body, user_id: 'another', admin: true })
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe(gatewayUrl + '/v1/auth/' + kind + '/change')
    expect(init).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer prior' }, cache: 'no-store', redirect: 'error' })
    expect(JSON.parse(init.body)).toEqual(body)
    expect(res.headers.getSetCookie().join(';')).toContain('sm_session=renewed')
    expect(res.headers.get('cache-control')).toBe('no-store')
    const result = await res.json()
    expect(result.success).toBe(true)
    expect(JSON.stringify(result)).not.toMatch(/before|renewed|owner@/)
  })

  it('does not retry invalid credentials, echo account details, or treat an empty acknowledgement as success', async () => {
    const body = { current_password: 'before', new_password: 'after123' }
    fetcher.mockResolvedValueOnce(Response.json({ error: { code: 'INVALID_PASSWORD', message: 'private' } }, { status: 401 }))
    const denied = await post('change-password', body)
    expect(denied.ok).toBe(false)
    expect(await denied.text()).not.toContain('private')
    expect(fetcher).toHaveBeenCalledTimes(1)
    fetcher.mockResolvedValueOnce(new Response('<html>bad gateway</html>'))
    expect((await post('change-password', body)).ok).toBe(false)
  })

  it('requires same origin, CSRF, a session and nonempty credentials', async () => {
    expect((await post('change-email', {})).status).toBe(400)
    expect((await post('export-data/start', {}, routes(), '', { Origin: 'https://other.example' })).status).toBe(403)
    expect((await post('export-data/start', {}, routes(), '', { 'x-csrf-token': 'bad' })).status).toBe(403)
    jar.clear()
    for (const path of ['export-data/start', 'export-data', 'change-password', 'change-email']) {
      expect((await post(path, {}, routes(), '', { Authorization: 'Bearer browser-supplied' })).status).toBe(401)
    }
    expect(fetcher).not.toHaveBeenCalled()
  })
})

function identity(id = 'owner') {
  fetcher.mockResolvedValueOnce(ok({ id, status: 'active' }))
}
function sessions(id: string, createdAt: number) {
  fetcher.mockResolvedValueOnce(ok({ sessions: [{ id, is_current: true, created_at: new Date(createdAt).toISOString() }] }))
}
async function begin() {
  identity()
  sessions('original-session', Date.now() - 1000)
  const start = await post('export-data/start')
  expect(start.ok).toBe(true)
  expect(start.headers.get('cache-control')).toBe('no-store')
  const cookie = start.headers.getSetCookie()[0]
  expect(cookie).toContain('HttpOnly; SameSite=Strict; Max-Age=600; Secure')
  expect(cookie).not.toMatch(/owner|original-session|prior/)
  vi.setSystemTime(Date.now() + 2000)
  jar.set('sm_session', 'fresh')
  return cookie.split(';')[0]
}

describe('account export', () => {
  it('requires a later same-account sign-in, strips unrelated fields and invalidates the browser intent', async () => {
    const proof = await begin()
    identity()
    sessions('other-session', Date.now() - 200)
    const date = new Date().toISOString()
    fetcher.mockResolvedValueOnce(ok({
      exported_at: date,
      user: { id: 'owner', status: 'active', full_name: 'Анна 🐈', email: 'user@example.org', email_verified: true, username: null,
        phone: null, phone_verified: false, created_at: date, avatar_url: 'private', password_hash: 'secret' },
      sessions: [{ id: 'private', token: 'secret', ip_address: null, user_agent: 'Browser', created_at: date, expires_at: date }],
      oauth_providers: [{ provider: 'google', provider_email: null, linked_at: date, access_token: 'secret' }],
      private: 'secret',
    }))
    const result = await post('export-data', { user_id: 'other' }, routes(), proof)
    expect(result.ok).toBe(true)
    expect(result.headers.getSetCookie().join(';')).toContain('Max-Age=0')
    expect(result.headers.get('cache-control')).toBe('no-store')
    const text = await result.text()
    expect(text).not.toMatch(/private|secret|password_hash|session_token|access_token/)
    expect(JSON.parse(text).data.user.full_name).toBe('Анна 🐈')
    expect(fetcher.mock.calls.map(c => c[0].slice(gatewayUrl.length))).toEqual(['/v1/auth/me', '/v1/auth/sessions', '/v1/auth/me', '/v1/auth/sessions', '/v1/auth/me/export'])
    expect(fetcher.mock.calls[4][1]).toMatchObject({ method: 'GET', headers: { Authorization: 'Bearer fresh' }, cache: 'no-store', redirect: 'error' })
  })
  it.each(['missing', 'tampered', 'expired', 'wrong-account', 'wrong-tenant', 'rotated', 'older', 'ambiguous', 'wrong-data'])('rejects %s proof or subject', async scenario => {
    let proof = await begin()
    if (scenario === 'missing') proof = ''
    if (scenario === 'tampered') proof = proof.slice(0, -1) + (proof.endsWith('0') ? '1' : '0')
    if (scenario === 'expired') vi.setSystemTime(Date.now() + 600000)
    if (scenario === 'wrong-account') jar.set('sm_user_id', 'other')
    identity(scenario === 'wrong-account' ? 'other' : 'owner')
    if (scenario === 'ambiguous') fetcher.mockResolvedValueOnce(ok({ sessions: [] }))
    else sessions(scenario === 'rotated' ? 'original-session' : 'other-session', Date.now() - (scenario === 'older' ? 90000 : 100))
    if (scenario === 'wrong-data') fetcher.mockResolvedValueOnce(ok({ user: { id: 'different' }, sessions: [], oauth_providers: [] }))
    const config = scenario === 'wrong-tenant' ? routes('sm_sk_different_fixture') : routes()
    const res = await post('export-data', {}, config, proof)
    expect(res.status).toBe(403)
    expect(await res.text()).not.toContain('different')
    if (scenario !== 'wrong-data') expect(fetcher.mock.calls.some(c => c[0].endsWith('/me/export'))).toBe(false)
  })
})
