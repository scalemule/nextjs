import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getLedveryNativeSignIn,
  LEDVERY_NATIVE_SIGN_IN_OFF,
  readLedveryNativeSignIn,
  resetLedveryNativeSignInCache,
} from './ledvery-native-sign-in'

const fetcher = vi.fn()
const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
const client = { apiKey: 'sm_sk_test', gatewayUrl: 'https://api.gateway.test' }

beforeEach(() => {
  fetcher.mockReset()
  warn.mockClear()
  resetLedveryNativeSignInCache()
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('getLedveryNativeSignIn', () => {
  it("reads Auth's settings with the application's key", async () => {
    fetcher.mockResolvedValueOnce(Response.json({ success: true, data: { email: true, phone: true, phone_country_codes: ['1'] } }))
    expect(await getLedveryNativeSignIn({ client })).toEqual({ email: true, phone: true, phoneCountryCodes: ['1'] })
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('https://api.gateway.test/v1/auth/oauth/ledvery/native-sign-in')
    expect(init.headers['x-api-key']).toBe('sm_sk_test')
    expect(init.redirect).toBe('error')
  })

  it('offers phone codes only with a country to text', () => {
    expect(readLedveryNativeSignIn({ email: false, phone: true, phone_country_codes: [] })).toEqual({
      email: false,
      phone: false,
      phoneCountryCodes: [],
    })
    expect(readLedveryNativeSignIn({ email: true, phone: true, phone_country_codes: ['1', '+44', '0', 'один', 7, '12345'] })).toEqual({
      email: true,
      phone: true,
      phoneCountryCodes: ['1'],
    })
    expect(readLedveryNativeSignIn({ email: 'yes', phone: false })).toBeNull()
    expect(readLedveryNativeSignIn(null)).toBeNull()
  })

  it('keeps an answer for 30 seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-13T12:00:00Z'))
    fetcher
      .mockResolvedValueOnce(Response.json({ data: { email: true, phone: false, phone_country_codes: [] } }))
      .mockResolvedValueOnce(Response.json({ data: { email: false, phone: false, phone_country_codes: [] } }))
    expect((await getLedveryNativeSignIn({ client })).email).toBe(true)
    vi.setSystemTime(new Date('2026-12-13T12:00:29Z'))
    expect((await getLedveryNativeSignIn({ client })).email).toBe(true)
    vi.setSystemTime(new Date('2026-12-13T12:00:31Z'))
    expect((await getLedveryNativeSignIn({ client })).email).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('never fails the page: an error, an unreadable answer or no key turns sign-in inside the card off', async () => {
    fetcher.mockResolvedValueOnce(new Response('nope', { status: 503 }))
    expect(await getLedveryNativeSignIn({ client })).toEqual(LEDVERY_NATIVE_SIGN_IN_OFF)
    resetLedveryNativeSignInCache()
    fetcher.mockResolvedValueOnce(Response.json({ data: { methods: [] } }))
    expect(await getLedveryNativeSignIn({ client })).toEqual(LEDVERY_NATIVE_SIGN_IN_OFF)
    resetLedveryNativeSignInCache()
    fetcher.mockRejectedValueOnce(new TypeError('network'))
    expect(await getLedveryNativeSignIn({ client })).toEqual(LEDVERY_NATIVE_SIGN_IN_OFF)
    const saved = process.env.SCALEMULE_API_KEY
    delete process.env.SCALEMULE_API_KEY
    expect(await getLedveryNativeSignIn({ client: { gatewayUrl: client.gatewayUrl } })).toEqual(LEDVERY_NATIVE_SIGN_IN_OFF)
    if (saved !== undefined) process.env.SCALEMULE_API_KEY = saved
    expect(warn).toHaveBeenCalled()
  })
})

it('isolates regional discovery from the application cache and other visitors', async () => {
  const capabilities = { email: true, phone: true, phone_country_codes: ['1'], phone_region: 'CA' }
  fetcher.mockImplementation(() => Promise.resolve(Response.json(capabilities)))
  const canada = await getLedveryNativeSignIn({ client, visitorIp: '203.0.113.33' })
  expect(canada.phoneRegion).toBe('CA')
  expect(readLedveryNativeSignIn({ ...capabilities, phone: 'true' })).toEqual({
    email: true, phone: false, phoneCountryCodes: [],
  })
  expect(fetcher.mock.calls[0][1].headers['x-sm-forwarded-client-ip']).toBe('203.0.113.33')
  for (const visitorIp of [null, undefined, 'invalid']) {
    expect((await getLedveryNativeSignIn({ client, visitorIp })).phone).toBe(false)
  }
  expect(fetcher).toHaveBeenCalledTimes(4)
  expect(readLedveryNativeSignIn({ ...capabilities, phone_region: 'IE' })?.phone).toBe(false)
  expect(readLedveryNativeSignIn({ ...capabilities, phone_country_codes: ['1', '0'] })?.phone).toBe(false)
})
