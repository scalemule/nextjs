// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { ScaleMuleClient } from '../client'

const held = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('../provider', () => ({
  useScaleMule: () => ({ client: held.client, setUser: vi.fn(), setError: vi.fn(), authProxyUrl: '/api/auth', requestSecurityCode: vi.fn() }),
}))
import { useAuth } from './useAuth'

function sentAnonymousId(fetchMock: ReturnType<typeof vi.fn>): string | undefined {
  const init = fetchMock.mock.calls[0]?.[1] as { headers?: Record<string, string> } | undefined
  return init?.headers?.['x-anonymous-id']
}

/** A working localStorage for the page: the test environment's is partial. */
function freshLocalStorage(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  } as Storage
}

beforeEach(() => {
  vi.unstubAllGlobals()
  const store = freshLocalStorage()
  Object.defineProperty(window, 'localStorage', { configurable: true, value: store })
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
})

it('a first-time visitor: the auth proxy and the page client name the same visitor', async () => {
  // Both ask at the same moment on a first page load, each through its own
  // storage adapter over localStorage.
  const client = new ScaleMuleClient({ apiKey: 'pk_test' })
  held.client = client
  const fetchMock = vi.fn().mockResolvedValue({ status: 200, json: async () => ({ success: true, data: {} }) })
  vi.stubGlobal('fetch', fetchMock)
  const { result, unmount } = renderHook(() => useAuth())
  let fromClient = ''
  await act(async () => {
    const [id] = await Promise.all([client.ensureAnonymousId(), result.current.forgotPassword('reader@example.invalid')])
    fromClient = id
  })
  expect(fromClient).toMatch(/^[0-9a-f-]{36}$/i)
  expect(sentAnonymousId(fetchMock)).toBe(fromClient)
  expect(window.localStorage.getItem('scalemule_anonymous_id')).toBe(fromClient)
  unmount()
})

it('uses the page client id when the app gave the provider its own store', async () => {
  const data = new Map<string, string>()
  const client = new ScaleMuleClient({
    apiKey: 'pk_test',
    storage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  })
  held.client = client
  const fetchMock = vi.fn().mockResolvedValue({ status: 200, json: async () => ({ success: true, data: {} }) })
  vi.stubGlobal('fetch', fetchMock)
  const { result, unmount } = renderHook(() => useAuth())
  await act(async () => {
    await result.current.forgotPassword('reader@example.invalid')
  })
  expect(sentAnonymousId(fetchMock)).toBe(await client.ensureAnonymousId())
  expect(sentAnonymousId(fetchMock)).toBe(data.get('scalemule_anonymous_id'))
  expect(window.localStorage.getItem('scalemule_anonymous_id')).toBeNull()
  unmount()
})

it('still sends an id when the provider client cannot give one', async () => {
  held.client = { ensureAnonymousId: () => Promise.reject(new Error('no store')) }
  const fetchMock = vi.fn().mockResolvedValue({ status: 200, json: async () => ({ success: true, data: {} }) })
  vi.stubGlobal('fetch', fetchMock)
  const { result, unmount } = renderHook(() => useAuth())
  await act(async () => {
    await result.current.forgotPassword('reader@example.invalid')
  })
  expect(sentAnonymousId(fetchMock)).toBe(window.localStorage.getItem('scalemule_anonymous_id'))
  expect(sentAnonymousId(fetchMock)).toMatch(/^[0-9a-f-]{36}$/i)
  unmount()
})
