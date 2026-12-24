import { LEDVERY_SIGN_IN_METHODS, type LedverySignInMethod } from './ledvery-methods'

type Social = Exclude<LedverySignInMethod, 'email'>
export type LedveryLastMethod = LedverySignInMethod | 'phone'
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
  if (value !== 'phone' && !LEDVERY_SIGN_IN_METHODS.some(method => method === value)) return
  return LAST + '=' + value + '; Path=/; Secure; SameSite=Lax; Max-Age=' + MONTH
}

/** Collapse acquisition signals immediately. No click IDs, URL, user agent or account identifiers in storage. */
export function ledveryArrival(search: string, referrer = ''): Social | undefined {
  const params = new URLSearchParams(search)
  const signals = new Set<Social>()
  for (const raw of params.getAll('utm_source')) {
    const source = raw.trim().toLowerCase()
    if (['fb', 'facebook', 'meta', 'instagram', 'ig', 'facebook_ads'].includes(source)) signals.add('facebook')
    if (['google', 'googleads', 'google_ads', 'adwords', 'pmax', 'youtube'].includes(source)) signals.add('google')
    if (['apple', 'apple_ads', 'apple_search_ads', 'apple_news'].includes(source)) signals.add('apple')
  }
  if (params.get('fbclid')) signals.add('facebook')
  if (['gclid', 'gbraid', 'wbraid', 'gad_source'].some(name => params.get(name))) signals.add('google')
  if (signals.size) return signals.size === 1 ? [...signals][0] : undefined
  try {
    const from = new URL(referrer)
    if (from.protocol !== 'https:') return
    // Exclude sign-in and callback hosts. OAuth returns must not reorder a future visit.
    const host = from.hostname
    if (['facebook.com', 'www.facebook.com', 'm.facebook.com', 'l.facebook.com', 'lm.facebook.com', 'l.instagram.com', 'www.instagram.com'].includes(host)) return 'facebook'
    if (['google.com', 'www.google.com', 'www.googleadservices.com', 'googleads.g.doubleclick.net', 'www.youtube.com'].includes(host)) return 'google'
    if (['news.apple.com', 'apple.news', 'apps.apple.com', 'www.apple.com'].includes(host)) return 'apple'
  } catch { /* Missing or withheld referrer. */ }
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
    if (social(last) || last === 'email' || last === 'phone') return { first, last }
  } catch { /* Storage is optional. */ }
  return { first }
}

/** Forget only this site's presentation choices, for example on a shared device. */
export function forgetLedveryPreferences(): void {
  try { window.localStorage.removeItem(FIRST) } catch { /* unavailable */ }
  try { document.cookie = LAST + '=; Path=/; Secure; SameSite=Lax; Max-Age=0' } catch { /* unavailable */ }
}
