/** @vitest-environment jsdom */

/**
 * Auth proxy mode: only an answer that says the session is over signs the
 * person out. A failed check used to clear the signed-in user on the spot,
 * so one network blip or deploy showed the sign-in page.
 */

import React from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockClient, mockScaleMule } = vi.hoisted(() => {
  const mockClient = {
    initialize: vi.fn().mockResolvedValue(undefined),
    getSessionToken: vi.fn().mockReturnValue(null),
    isAuthenticated: vi.fn().mockReturnValue(false),
    clearSession: vi.fn().mockResolvedValue(undefined),
    resolveSessionPending: vi.fn(),
    setSession: vi.fn().mockResolvedValue(undefined),
    setSessionToken: vi.fn(),
    setCookieSession: vi.fn(),
    usesCookieSession: vi.fn().mockReturnValue(true),
    get: vi.fn(),
  }
  const mockBaseClient = {
    realtime: { connect: vi.fn() },
    setAccessToken: vi.fn(),
    clearAccessToken: vi.fn(),
    storage: { getPolicy: vi.fn().mockResolvedValue({ data: { media_policy: 'safe_visible' } }) },
  }
  return {
    mockClient,
    mockScaleMule: vi.fn(function ScaleMuleMock() {
      return mockBaseClient
    }),
  }
})

vi.mock('./client', () => ({
  createClient: vi.fn(() => mockClient),
  ScaleMuleClient: class {},
}))
vi.mock('@scalemule/money', () => ({
  createMoneyClient: vi.fn(() => ({ setAccessToken: vi.fn() })),
}))
vi.mock('@scalemule/sdk', () => ({ ScaleMule: mockScaleMule }))

import { ScaleMuleProvider, useScaleMule } from './provider'

const KNOWN = { id: 'user-1', email: 'person@example.com' }

const answer = (status: number, body: unknown) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => {
    if (typeof body === 'string') throw new SyntaxError('not JSON')
    return body
  },
})

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <ScaleMuleProvider apiKey="proxy-mode" authProxyUrl="/api/auth">
    {children}
  </ScaleMuleProvider>
)

const meCalls = () =>
  (global.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([url]) => String(url) === '/api/auth/me').length

function answerMeWith(...answers: Array<ReturnType<typeof answer> | Error>) {
  const queue = [...answers]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url) !== '/api/auth/me') return answer(404, {})
      const next = queue.length > 1 ? queue.shift() : queue[0]
      if (next instanceof Error) throw next
      return next
    })
  )
}

describe('ScaleMuleProvider auth proxy session check', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // An in-memory store: the runner's own localStorage global is not usable here.
    const store = new Map<string, string>()
    const memory = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, String(value)),
      removeItem: (key: string) => void store.delete(key),
      clear: () => store.clear(),
    }
    vi.stubGlobal('localStorage', memory)
    Object.defineProperty(window, 'localStorage', { value: memory, configurable: true })
  })

  it('keeps a known user signed in when every check fails', async () => {
    localStorage.setItem('scalemule_user', JSON.stringify(KNOWN))
    answerMeWith(answer(503, { success: false, error: { code: 'SERVER_ERROR', message: 'fetch failed' } }))

    const { result } = renderHook(() => useScaleMule(), { wrapper })

    await waitFor(() => expect(meCalls()).toBe(3), { timeout: 8_000 })
    await waitFor(() => expect(result.current.initializing).toBe(false))
    expect(result.current.user).toEqual(KNOWN)
    expect(localStorage.getItem('scalemule_user')).not.toBeNull()
    expect(mockClient.setCookieSession).toHaveBeenLastCalledWith('user-1')
  }, 10_000)

  it('keeps a known user signed in when the check answers a page that is not JSON', async () => {
    localStorage.setItem('scalemule_user', JSON.stringify(KNOWN))
    answerMeWith(answer(502, '<html>Bad Gateway</html>'), new TypeError('Failed to fetch'))

    const { result } = renderHook(() => useScaleMule(), { wrapper })

    await waitFor(() => expect(meCalls()).toBe(3), { timeout: 8_000 })
    await waitFor(() => expect(mockClient.resolveSessionPending).toHaveBeenCalled())
    expect(result.current.user).toEqual(KNOWN)
  }, 10_000)

  it('uses the answer of a retry after a failed check', async () => {
    answerMeWith(
      new TypeError('Failed to fetch'),
      answer(200, { success: true, data: { user: { id: 'user-2', email: 'other@example.com' } } })
    )

    const { result } = renderHook(() => useScaleMule(), { wrapper })

    await waitFor(() => expect(result.current.user?.id).toBe('user-2'), { timeout: 4_000 })
    expect(meCalls()).toBe(2)
  })

  it.each([
    ['a 401', answer(401, { success: false, error: { code: 'UNAUTHORIZED', message: 'Authentication required' } })],
    [
      'an ended session',
      answer(200, { success: true, data: { error: { code: 'SESSION_EXPIRED', message: 'Session expired' } } }),
    ],
  ])('signs out at once on %s', async (_label, ended) => {
    localStorage.setItem('scalemule_user', JSON.stringify(KNOWN))
    answerMeWith(ended)

    const { result } = renderHook(() => useScaleMule(), { wrapper })

    await waitFor(() => expect(result.current.user).toBeNull())
    expect(meCalls()).toBe(1)
    expect(localStorage.getItem('scalemule_user')).toBeNull()
    expect(mockClient.setCookieSession).toHaveBeenLastCalledWith(null)
  })

  it('shows the signed-out state when no user is known and the check keeps failing', async () => {
    answerMeWith(answer(503, { success: false, error: { code: 'HTTP_503', message: 'unavailable' } }))

    const { result } = renderHook(() => useScaleMule(), { wrapper })

    await waitFor(() => expect(meCalls()).toBe(3), { timeout: 8_000 })
    await waitFor(() => expect(result.current.initializing).toBe(false))
    expect(result.current.user).toBeNull()
  }, 10_000)
})
