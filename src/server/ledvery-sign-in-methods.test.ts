import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getLedverySignInMethods, LEDVERY_FALLBACK_SIGN_IN_METHODS, resetLedverySignInMethodsCache } from './ledvery-sign-in-methods'

const fetcher = vi.fn()
const warn = vi.fn()

function answer(body: unknown, status = 200) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

beforeEach(() => {
  resetLedverySignInMethodsCache()
  fetcher.mockReset()
  warn.mockReset()
  vi.stubGlobal('fetch', fetcher)
  vi.spyOn(console, 'warn').mockImplementation(warn)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete process.env.SCALEMULE_LEDVERY_ISSUER
})

describe('getLedverySignInMethods', () => {
  it("asks Ledvery's public route for the client and answers the methods in the card's order", async () => {
    fetcher.mockResolvedValueOnce(answer({ client_id: 'yousnaps', methods: ['email', 'apple', 'google'] }))
    expect(await getLedverySignInMethods({ clientId: 'yousnaps' })).toEqual(['google', 'apple', 'email'])

    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('https://api.ledvery.com/clients/yousnaps/sign-in-methods')
    expect(init.method ?? 'GET').toBe('GET')
    expect(init.redirect).toBe('error')
    expect(init.cache).toBe('no-store')
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(init.headers).not.toHaveProperty('x-api-key')
    expect(warn).not.toHaveBeenCalled()
  })

  it('leaves out names the card does not know, and repeats', async () => {
    fetcher.mockResolvedValueOnce(
      answer({ client_id: 'a', methods: ['passkey', 'google', 'GOOGLE', 'google', 'facebook', 7, null, 'гугл'] })
    )
    expect(await getLedverySignInMethods({ clientId: 'a' })).toEqual(['google', 'facebook'])
  })

  it('accepts the answer inside a data envelope', async () => {
    fetcher.mockResolvedValueOnce(answer({ success: true, data: { client_id: 'b', methods: ['apple', 'email'] } }))
    expect(await getLedverySignInMethods({ clientId: 'b' })).toEqual(['apple', 'email'])
  })

  it('encodes the client id and uses the issuer it is given, else SCALEMULE_LEDVERY_ISSUER', async () => {
    fetcher.mockImplementation(async () => answer({ methods: ['google'] }))
    await getLedverySignInMethods({ clientId: 'a/b?c', issuer: 'https://ledvery.staging.test/ignored/path' })
    expect(fetcher.mock.calls[0][0]).toBe('https://ledvery.staging.test/clients/a%2Fb%3Fc/sign-in-methods')

    process.env.SCALEMULE_LEDVERY_ISSUER = 'http://localhost:4010'
    await getLedverySignInMethods({ clientId: 'yousnaps' })
    expect(fetcher.mock.calls[1][0]).toBe('http://localhost:4010/clients/yousnaps/sign-in-methods')
  })

  it('keeps an answer for 30 seconds per client', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
    fetcher
      .mockResolvedValueOnce(answer({ methods: ['google', 'email'] }))
      .mockResolvedValueOnce(answer({ methods: ['apple'] }))
      .mockResolvedValueOnce(answer({ methods: ['google', 'apple', 'email'] }))

    expect(await getLedverySignInMethods({ clientId: 'one' })).toEqual(['google', 'email'])
    expect(await getLedverySignInMethods({ clientId: 'two' })).toEqual(['apple'])
    vi.setSystemTime(new Date('2026-12-13T12:00:29Z'))
    expect(await getLedverySignInMethods({ clientId: 'one' })).toEqual(['google', 'email'])
    expect(fetcher).toHaveBeenCalledTimes(2)

    vi.setSystemTime(new Date('2026-12-13T12:00:31Z'))
    expect(await getLedverySignInMethods({ clientId: 'one' })).toEqual(['google', 'apple', 'email'])
    expect(fetcher).toHaveBeenCalledTimes(3)
  })

  it('makes one request for pages rendered at the same moment, and callers cannot change the kept answer', async () => {
    let release: (response: Response) => void = () => undefined
    fetcher.mockReturnValueOnce(new Promise<Response>((resolve) => (release = resolve)))
    const first = getLedverySignInMethods({ clientId: 'c' })
    const second = getLedverySignInMethods({ clientId: 'c' })
    release(answer({ methods: ['google', 'email'] }))
    const [a, b] = await Promise.all([first, second])
    expect(a).toEqual(['google', 'email'])
    expect(b).toEqual(['google', 'email'])
    expect(fetcher).toHaveBeenCalledTimes(1)
    a.push('apple')
    expect(await getLedverySignInMethods({ clientId: 'c' })).toEqual(['google', 'email'])
  })

  it('answers Google and email when Ledvery cannot say, and keeps that for 30 seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
    fetcher.mockResolvedValueOnce(answer({ error: 'not found' }, 404))
    expect(await getLedverySignInMethods({ clientId: 'yousnaps' })).toEqual(['google', 'email'])
    expect(await getLedverySignInMethods({ clientId: 'yousnaps' })).toEqual(['google', 'email'])
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(LEDVERY_FALLBACK_SIGN_IN_METHODS).toEqual(['google', 'email'])
  })

  it.each([
    ['HTTP 404', () => Promise.resolve(answer({ error: 'not found' }, 404))],
    ['HTTP 503', () => Promise.resolve(answer('<html>busy</html>', 503))],
    ['network error', () => Promise.reject(new TypeError('fetch failed'))],
    ['no answer in 1500 ms', () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'))],
    ['the answer is not JSON', () => Promise.resolve(answer('<html>login</html>'))],
    ['the answer has no method list', () => Promise.resolve(answer({ client_id: 'd', methods: 'google' }))],
    ['the answer is for another client', () => Promise.resolve(answer({ client_id: 'other', methods: ['apple'] }))],
    ['the answer names no method the card knows', () => Promise.resolve(answer({ methods: ['passkey'] }))],
  ])('falls back on %s', async (detail, failure) => {
    fetcher.mockImplementationOnce(failure)
    expect(await getLedverySignInMethods({ clientId: 'd' })).toEqual(['google', 'email'])
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain(`client "d"`)
    expect(warn.mock.calls[0][0]).toContain(`(${detail})`)
  })

  it('gives up after 1.5 seconds', async () => {
    fetcher.mockImplementationOnce(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason)))
    )
    const started = Date.now()
    expect(await getLedverySignInMethods({ clientId: 'slow' })).toEqual(['google', 'email'])
    const waited = Date.now() - started
    expect(waited).toBeGreaterThanOrEqual(1400)
    expect(waited).toBeLessThan(3000)
    expect(warn.mock.calls[0][0]).toContain('no answer in 1500 ms')
  })

  it('reports each kind of failure once until Ledvery answers again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    let now = Date.parse('2026-12-13T12:00:00Z')
    const later = async () => {
      now += 31_000
      vi.setSystemTime(now)
      return getLedverySignInMethods({ clientId: 'e' })
    }
    vi.setSystemTime(now)
    fetcher
      .mockResolvedValueOnce(answer({}, 404))
      .mockResolvedValueOnce(answer({}, 404))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(answer('nope'))
      .mockResolvedValueOnce(answer({}, 500))
      .mockResolvedValueOnce(answer({ methods: ['google'] }))
      .mockResolvedValueOnce(answer({}, 404))

    await getLedverySignInMethods({ clientId: 'e' })
    for (let i = 0; i < 4; i++) await later()
    // HTTP 404 once (the 500 is the same kind), the network once, the bad answer once.
    expect(warn).toHaveBeenCalledTimes(3)
    expect(await later()).toEqual(['google'])
    expect(await later()).toEqual(['google', 'email'])
    expect(warn).toHaveBeenCalledTimes(4)
  })

  it('never logs the answer or anything but the client and the failure', async () => {
    fetcher.mockResolvedValueOnce(answer('{"secret":"sm_sk_live_do_not_log"', 200))
    await getLedverySignInMethods({ clientId: 'f' })
    expect(warn.mock.calls[0].join(' ')).not.toContain('sm_sk_live_do_not_log')
  })
})
