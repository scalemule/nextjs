import { ledveryArrival } from './ledvery-arrival'
export { ledveryArrival }
import { LEDVERY_SIGN_IN_METHODS, type LedverySignInMethod } from './ledvery-methods'

type Social = Exclude<LedverySignInMethod, 'email'>
export type LedveryLastMethod = LedverySignInMethod | 'phone' | 'passkey'
export interface LedveryPresentation {
  first?: Social
  last?: LedveryLastMethod
}

const FIRST = 'sm.ledvery.first.v1'
const LAST = '__Host-sm-ledvery-last'
const MONTH = 30 * 86400

function social(value: unknown): value is Social {
  return value === 'facebook' || value === 'google' || value === 'apple'
}

/** Only a completed interactive flow may issue this presentation hint. Never used by Auth. */
export function lastMethodCookie(value: unknown): string | undefined {
  if (value !== 'phone' && value !== 'passkey' && !LEDVERY_SIGN_IN_METHODS.some(method => method === value)) return
  return LAST + '=' + value + '; Path=/; Secure; SameSite=Lax; Max-Age=' + MONTH
}

/** Call once on landing, before client-side navigation can remove acquisition tags. */
export function captureLedveryArrival(): Social | undefined {
  if (typeof window === 'undefined') return
  const first = ledveryArrival(window.location.search, document.referrer)
  try {
    if (first) {
      window.localStorage.setItem(FIRST, JSON.stringify({ first, until: Date.now() + MONTH * 1000 }))
    } else {
      const raw = window.localStorage.getItem(FIRST)
      if (raw && raw.length < 100) {
        const saved = JSON.parse(raw)
        if (social(saved?.first) && Number.isSafeInteger(saved.until) && saved.until > Date.now() && saved.until <= Date.now() + MONTH * 1000) return saved.first
      }
      if (raw) window.localStorage.removeItem(FIRST)
    }
  } catch { /* Private browsing may block or evict storage. */ }
  return first
}

export function ledveryPresentation(): LedveryPresentation {
  const first = captureLedveryArrival()
  try {
    const last = document.cookie.split(';').map(c => c.trim()).find(c => c.startsWith(LAST + '='))?.split('=')[1]
    if (social(last) || last === 'email' || last === 'phone' || last === 'passkey') return { first, last }
  } catch { /* Storage is optional. */ }
  return { first }
}

/** Forget only this site's presentation choices, for example on a shared device. */
export function forgetLedveryPreferences(): void {
  try { window.localStorage.removeItem(FIRST) } catch { /* unavailable */ }
  try { document.cookie = LAST + '=; Path=/; Secure; SameSite=Lax; Max-Age=0' } catch { /* unavailable */ }
}
