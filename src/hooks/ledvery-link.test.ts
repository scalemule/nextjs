import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { connectLedveryAccount } from './useAuth'

const fetcher = vi.fn()
beforeEach(() => {
  fetcher.mockReset()
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => vi.unstubAllGlobals())

it('posts what the person typed to the connect route and says they are signed in', async () => {
  fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { next: '/creator/ana' } }))
  const outcome = await connectLedveryAccount({
    password: 'пароль-密码-😀',
    emailCode: '123456',
    emailCodeToken: 'token-1',
    mfaCode: '654321',
  })
  expect(outcome).toEqual({ status: 'signed_in', next: '/creator/ana' })
  const [url, init] = fetcher.mock.calls[0]
  expect(url).toBe('/api/auth/ledvery/link')
  expect(init.method).toBe('POST')
  expect(init.headers['content-type']).toBe('application/json')
  expect(JSON.parse(init.body)).toEqual({
    password: 'пароль-密码-😀',
    mfa_code: '654321',
    challenge_code: '123456',
    challenge_token: 'token-1',
  })
})

it('uses the path the routes are mounted at', async () => {
  fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { next: '/' } }))
  await connectLedveryAccount({ password: 'p' }, { basePath: '/auth/api/ledvery/' })
  expect(fetcher.mock.calls[0][0]).toBe('/auth/api/ledvery/link')
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ password: 'p' })
})

it('names each answer so the page knows what to show', async () => {
  const cases: Array<[Response, unknown]> = [
    [
      Response.json({ success: false, code: 'LOGIN_CHALLENGE_REQUIRED', challenge_token: 'token-2' }, { status: 409 }),
      { status: 'code_required', emailCodeToken: 'token-2' },
    ],
    [Response.json({ success: false, error: { code: 'LOGIN_CHALLENGE_REQUIRED' } }, { status: 403 }), { status: 'refused' }],
    [Response.json({ success: false, error: { code: 'MFA_REQUIRED' } }, { status: 401 }), { status: 'mfa_required' }],
    [Response.json({ success: false, error: { code: 'LINK_EXPIRED' } }, { status: 400 }), { status: 'expired' }],
    [Response.json({ success: false, error: { code: 'ACCOUNT_CHANGED' } }, { status: 409 }), { status: 'account_changed' }],
    [Response.json({ success: false, error: { code: 'LINK_FAILED' } }, { status: 401 }), { status: 'refused' }],
    [Response.json({ success: false, error: { code: 'INVALID_CREDENTIALS' } }, { status: 400 }), { status: 'refused' }],
    [Response.json({ success: false, error: { code: 'FORBIDDEN' } }, { status: 403 }), { status: 'refused' }],
    [Response.json({ success: false, error: { code: 'RATE_LIMITED' } }, { status: 429 }), { status: 'rate_limited' }],
    [Response.json({ success: false, error: { code: 'UNAVAILABLE' } }, { status: 503 }), { status: 'unavailable' }],
    [new Response('<html>bad gateway</html>', { status: 502 }), { status: 'unavailable' }],
    // A 200 that is not a sign-in is never treated as one.
    [Response.json({ success: true, data: {} }), { status: 'refused' }],
    [Response.json({ success: false, data: { next: '/x' } }), { status: 'refused' }],
  ]
  for (const [answer, expected] of cases) {
    fetcher.mockResolvedValueOnce(answer)
    expect(await connectLedveryAccount({ password: 'p' })).toEqual(expected)
  }
  fetcher.mockRejectedValueOnce(new Error('offline'))
  expect(await connectLedveryAccount({ password: 'p' })).toEqual({ status: 'unavailable' })
})
