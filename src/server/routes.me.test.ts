/**
 * /me route — only a session the backend rejected is cleared.
 *
 * /me used to clear the session cookies whenever the session check failed,
 * for any reason. One failed check (a network blip between the app server and
 * the gateway, a rate limit, a deploy) signed the person out of that browser,
 * and apps that answer "session expired" with a sign-out then deleted a
 * session the backend still considered valid.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { ScaleMuleApiError } from '../types'
import { SESSION_COOKIE_NAME, USER_ID_COOKIE_NAME } from './cookies'

const mockMe = vi.fn()

vi.mock('./client', () => ({
  createServerClient: () => ({
    auth: {
      me: mockMe,
    },
  }),
}))

vi.mock('next/headers', () => ({
  cookies: vi.fn().mockResolvedValue({
    get: (name: string) =>
      name === 'sm_session'
        ? { value: 'current-token' }
        : name === 'sm_user_id'
          ? { value: 'user-1' }
          : undefined,
  }),
  headers: vi.fn().mockResolvedValue({ get: () => null }),
}))

import { createAuthRoutes } from './routes'

const context = { params: Promise.resolve({ scalemule: ['me'] }) }

async function me() {
  const response = await createAuthRoutes().GET(new Request('https://example.com/api/auth/me'), context)
  return { response, body: await response.json(), cookies: response.headers.getSetCookie() }
}

describe('me route', () => {
  beforeEach(() => {
    mockMe.mockReset()
  })

  it('returns the user while the session is valid', async () => {
    mockMe.mockResolvedValue({ id: 'user-1', email: 'person@example.com' })

    const { response, body, cookies } = await me()

    expect(mockMe).toHaveBeenCalledWith('current-token', expect.any(Object))
    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(body.data.user).toEqual({ id: 'user-1', email: 'person@example.com' })
    expect(cookies).toEqual([])
  })

  it.each([
    ['a 401', new ScaleMuleApiError({ code: 'INVALID_USER_SESSION', message: 'Invalid session' }, 401)],
    ['a session-ended code', new ScaleMuleApiError({ code: 'SESSION_REVOKED', message: 'Revoked' })],
  ])('clears the session when the backend rejects it with %s', async (_label, error) => {
    mockMe.mockRejectedValue(error)

    const { response, body, cookies } = await me()

    // Unchanged answer for an ended session, so existing callers keep working.
    expect(response.status).toBe(200)
    expect(body).toEqual({
      success: true,
      data: { error: { code: 'SESSION_EXPIRED', message: 'Session expired' } },
    })
    expect(cookies.some((c) => c.startsWith(`${SESSION_COOKIE_NAME}=;`) && c.includes('Max-Age=0'))).toBe(true)
    expect(cookies.some((c) => c.startsWith(`${USER_ID_COOKIE_NAME}=;`) && c.includes('Max-Age=0'))).toBe(true)
  })

  it.each([
    ['a rate limit', new ScaleMuleApiError({ code: 'RATE_LIMITED', message: 'slow down' }, 429), 429],
    ['a backend outage', new ScaleMuleApiError({ code: 'HTTP_502', message: 'bad gateway' }, 502), 502],
    ['a network failure', new ScaleMuleApiError({ code: 'SERVER_ERROR', message: 'fetch failed' }), 503],
    ['an unexpected error', new Error('socket hang up'), 503],
  ])('keeps the session on %s', async (_label, error, status) => {
    mockMe.mockRejectedValue(error)

    const { response, body, cookies } = await me()

    expect(response.status).toBe(status)
    expect(body.success).toBe(false)
    expect(body.error.code).toBe(error instanceof ScaleMuleApiError ? error.code : 'SESSION_CHECK_FAILED')
    expect(body.error.message).toBe('The session could not be checked')
    expect(body.data).toBeUndefined()
    expect(cookies).toEqual([])
  })

  it('keeps a session refreshed before the retried check failed', async () => {
    mockMe.mockImplementation(async (_token: string, options?: { onTokenRotated?: (token: string) => void }) => {
      options?.onTokenRotated?.('rotated-token')
      throw new ScaleMuleApiError({ code: 'SERVER_ERROR', message: 'fetch failed' })
    })

    const { response, body, cookies } = await me()

    expect(response.status).toBe(503)
    expect(body.success).toBe(false)
    expect(cookies.some((c) => c.startsWith(`${SESSION_COOKIE_NAME}=rotated-token`))).toBe(true)
    expect(cookies.some((c) => c.startsWith(`${USER_ID_COOKIE_NAME}=user-1`))).toBe(true)
    expect(cookies.some((c) => c.includes('Max-Age=0'))).toBe(false)
  })

  it('does not pass an upstream page on to the browser', async () => {
    mockMe.mockRejectedValue(
      new ScaleMuleApiError({ code: 'HTTP_502', message: '<html><body>502 Bad Gateway</body></html>' }, 502)
    )

    const { body } = await me()

    expect(JSON.stringify(body)).not.toContain('<html>')
  })
})
