import type { LedverySignInMethod } from './ledvery-methods'

type Social = Exclude<LedverySignInMethod, 'email'>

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
