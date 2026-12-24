/** @vitest-environment jsdom */
import { afterEach, expect, it, vi } from 'vitest'
import { captureLedveryArrival, forgetLedveryPreferences, lastMethodCookie, ledveryArrival, ledveryPresentation } from './ledvery-preferences'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '/')
  forgetLedveryPreferences()
})

it('accepts unambiguous attribution and ignores lookalikes, OAuth returns and unknowns', () => {
  expect(ledveryArrival('?utm_source=Facebook')).toBe('facebook')
  expect(ledveryArrival('?gbraid=1')).toBe('google')
  expect(ledveryArrival('?wbraid=1')).toBe('google')
  expect(ledveryArrival('?utm_source=apple_search_ads')).toBe('apple')
  expect(ledveryArrival('', 'https://news.apple.com/item')).toBe('apple')
  expect(ledveryArrival('', 'https://www.google.com/search?q=x')).toBe('google')
  expect(ledveryArrival('', 'https://accounts.google.com/')).toBeUndefined()
  expect(ledveryArrival('', 'https://facebook.com.invalid/')).toBeUndefined()
  expect(ledveryArrival('?fbclid=x&gclid=y')).toBeUndefined()
  expect(ledveryArrival('?utm_source=谷歌😀&provider=google')).toBeUndefined()
})

it('keeps only the lead across visits, allows a new campaign and expires it', () => {
  // Node 25 can shadow jsdom's Storage with an empty object.
  const entries = new Map<string, string>()
  const storage = { getItem: (key: string) => entries.get(key), setItem: (key: string, v: string) => entries.set(key, v), removeItem: (key: string) => entries.delete(key) }
  vi.spyOn(window, 'localStorage', 'get').mockReturnValue(storage as unknown as Storage)
  vi.useFakeTimers()
  window.history.replaceState(null, '', '/landing?fbclid=private')
  expect(captureLedveryArrival()).toBe('facebook')
  window.history.replaceState(null, '', '/account')
  expect(JSON.stringify([...entries])).not.toContain('private')
  expect(ledveryPresentation()).toEqual({ first: 'facebook' })
  window.history.replaceState(null, '', '/account?utm_source=apple')
  expect(captureLedveryArrival()).toBe('apple')
  window.history.replaceState(null, '', '/account')
  expect(captureLedveryArrival()).toBe('apple')
  vi.advanceTimersByTime(31 * 86400 * 1000)
  expect(captureLedveryArrival()).toBeUndefined()
})

it('degrades to the default list without storage', () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('blocked') })
  expect(captureLedveryArrival()).toBeUndefined()
  expect(lastMethodCookie('phone')).toContain('=phone;')
  expect(lastMethodCookie('phone; Path=/')).toBeUndefined()
})
