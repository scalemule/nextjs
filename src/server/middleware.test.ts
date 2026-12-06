/**
 * createAuthMiddleware — only a session the backend rejected is cleared.
 *
 * With validation on, the middleware used to delete the session cookies on
 * any failed check, so an auth outage or a network blip signed people out of
 * sessions that were still valid.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { ScaleMuleApiError } from '../types'
import { SESSION_COOKIE_NAME, USER_ID_COOKIE_NAME } from './cookies'

const mockMe = vi.fn()

vi.mock('./client', () => ({
  createServerClient: () => ({ auth: { me: mockMe } }),
}))

import { createAuthMiddleware } from './middleware'

const middleware = createAuthMiddleware({ protectedRoutes: ['/dashboard', '/api/user'], redirectTo: '/login' })

const signedIn = (path: string) =>
  new NextRequest(`https://example.com${path}`, {
    headers: { cookie: `${SESSION_COOKIE_NAME}=token-1; ${USER_ID_COOKIE_NAME}=user-1` },
  })

const clearsSession = (response: Response) =>
  response.headers
    .getSetCookie()
    .some((c) => c.startsWith(`${SESSION_COOKIE_NAME}=;`) || (c.startsWith(`${SESSION_COOKIE_NAME}=`) && /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c)))

describe('createAuthMiddleware session validation', () => {
  beforeEach(() => {
    mockMe.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it('lets a valid session through', async () => {
    mockMe.mockResolvedValue({ id: 'user-1' })
    const response = await middleware(signedIn('/dashboard'))
    expect(response.status).toBe(200)
    expect(response.headers.get('x-middleware-next')).toBe('1')
    expect(clearsSession(response)).toBe(false)
  })

  it.each([
    ['a 401', new ScaleMuleApiError({ code: 'INVALID_USER_SESSION', message: 'Invalid session' }, 401)],
    ['a session-ended code', new ScaleMuleApiError({ code: 'SESSION_EXPIRED', message: 'Expired' })],
  ])('clears the session and sends to sign-in on %s', async (_label, error) => {
    mockMe.mockRejectedValue(error)
    const response = await middleware(signedIn('/dashboard'))
    expect([302, 307]).toContain(response.status)
    expect(response.headers.get('location')).toBe('https://example.com/login')
    expect(clearsSession(response)).toBe(true)
  })

  it.each([
    ['an auth outage', new ScaleMuleApiError({ code: 'AUTH_SERVICE_UNAVAILABLE', message: 'try again' }, 503)],
    ['a rate limit', new ScaleMuleApiError({ code: 'RATE_LIMITED', message: 'slow down' }, 429)],
    ['a network failure', new TypeError('fetch failed')],
  ])('keeps the session but still blocks the page on %s', async (_label, error) => {
    mockMe.mockRejectedValue(error)
    const response = await middleware(signedIn('/dashboard'))
    expect(response.status).toBe(503)
    expect(response.headers.get('retry-after')).toBe('2')
    expect(response.headers.get('location')).toBeNull()
    expect(clearsSession(response)).toBe(false)
    expect(await response.text()).toContain('could not be checked')
  })

  it('answers JSON for a protected API route it could not check', async () => {
    mockMe.mockRejectedValue(new TypeError('fetch failed'))
    const response = await middleware(signedIn('/api/user'))
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      success: false,
      error: { code: 'AUTH_SERVICE_UNAVAILABLE', message: 'Sign-in could not be checked right now. Try again in a moment.' },
    })
    expect(clearsSession(response)).toBe(false)
  })
})
