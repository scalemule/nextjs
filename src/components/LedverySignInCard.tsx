'use client'

/**
 * The "Secured by Ledvery" sign-in card: the application's sign-in buttons in
 * one tray, with Ledvery's name on its top edge.
 *
 * ```tsx
 * // a client component on the sign-in page
 * import { LedverySignInCard } from '@scalemule/nextjs'
 *
 * <LedverySignInCard methods={methods} next="/dashboard" />
 * ```
 *
 * `methods` usually comes from `getLedverySignInMethods({ clientId })`
 * (`@scalemule/nextjs/server`) in the page's server component, so a change
 * ScaleMule staff make shows within a minute. Each button is a link to the
 * start route of `createLedverySignInRoutes`; the card adds the visitor id when
 * the person picks one, as `startLedverySignIn` does.
 *
 * The card styles itself (inline variables and a scoped style element) and
 * does not depend on the application's CSS. It takes the page's font.
 */

import React, { useEffect, useId, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { getProxyAnonymousId } from '../hooks/useAuth'
import { orderLedverySignInMethods, type LedverySignInMethod } from '../ledvery-methods'
import { LOCKUP_DOTS, LOCKUP_LINES, LOCKUP_SHAPES, LOCKUP_VIEWBOX } from './ledvery-lockup'

export interface LedverySignInCardProps {
  /** The methods to show. Always shown in the order Google, Apple, Facebook, email; unknown names are ignored. */
  methods: readonly LedverySignInMethod[]
  /** Default `light`. */
  theme?: 'light' | 'dark'
  /** The colour behind the card. Ledvery's name sits on the card's top edge over this colour. Default white (light) or `#14161B` (dark). */
  surface?: string
  /** Where the person lands after signing in (a path on this site). Default: the current page. */
  next?: string
  /** Where `createLedverySignInRoutes` is mounted. Default `/api/auth/ledvery`. */
  basePath?: string
  /**
   * The address each button opens. Default
   * `<basePath>/start?provider=<method>&next=<next>`. The card adds the
   * visitor id to a same-site address when the person picks a button.
   */
  startHref?: (method: LedverySignInMethod) => string
  /**
   * Runs when the person picks a method, before the browser leaves: for
   * analytics or saving what the page knows. Return `false` (or throw) to stay
   * on the page; the buttons then work again.
   */
  onSelect?: (method: LedverySignInMethod) => void | boolean | Promise<void | boolean>
  /** Turns every button off, for example while another form on the page is sending. */
  disabled?: boolean
  /**
   * The line under the buttons. Default: which of Google and Apple will ask
   * the person to continue to Ledvery; none when neither is shown. Pass
   * `null` for none.
   */
  footnote?: ReactNode
  className?: string
}

const LABELS: Record<LedverySignInMethod, string> = {
  google: 'Google',
  apple: 'Apple',
  facebook: 'Facebook',
  email: 'email',
}

const THEMES = {
  light: {
    surface: '#FFFFFF',
    tray: '#F4F6FB',
    ring: '#FFFFFF',
    border: '#C9D3E5',
    btnBg: '#FFFFFF',
    btnHover: '#F8FAFD',
    btnBorder: '#DCE2EC',
    text: '#14203A',
    muted: '#4F5A70',
    apple: '#000000',
    lockup: '#0B3477',
  },
  dark: {
    surface: '#14161B',
    tray: '#1B1E26',
    ring: 'rgba(255,255,255,0.02)',
    border: '#3B4457',
    btnBg: '#252935',
    btnHover: '#2C3140',
    btnBorder: '#3D4456',
    text: '#F3F5FA',
    muted: '#AEB6C6',
    apple: '#FFFFFF',
    lockup: '#FFFFFF',
  },
} as const

const CSS = `
.sm-ledvery-card{box-sizing:border-box;width:100%;min-width:0;padding-top:14px}
.sm-ledvery-card *,.sm-ledvery-card *::before,.sm-ledvery-card *::after{box-sizing:border-box}
.sm-ledvery-card__tray{position:relative;margin:0;border:1px solid var(--sm-lc-border);border-radius:22px;background:var(--sm-lc-tray);padding:26px 16px 16px;box-shadow:inset 0 0 0 4px var(--sm-lc-ring)}
.sm-ledvery-card__notch{position:absolute;top:-15px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:6px;margin:0;padding:0 12px;background:linear-gradient(to bottom,var(--sm-lc-surface) 0 15px,var(--sm-lc-tray) 15px 100%);white-space:nowrap}
.sm-ledvery-card__lock{display:block;flex:none}
.sm-ledvery-card__secured{font-size:12px;font-weight:500;line-height:normal;color:var(--sm-lc-muted)}
.sm-ledvery-card__lockup{display:block;flex:none;width:76px;height:30px;margin-left:-4px;color:var(--sm-lc-lockup)}
.sm-ledvery-card__list{display:flex;flex-direction:column;gap:10px;margin:0;padding:0}
.sm-ledvery-card__button{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;height:48px;margin:0;padding:0 14px;border:1px solid var(--sm-lc-btn-border);border-radius:12px;background:var(--sm-lc-btn-bg);font-family:inherit;font-size:15px;font-weight:600;line-height:normal;letter-spacing:normal;color:var(--sm-lc-text);text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s ease,border-color .15s ease}
.sm-ledvery-card__button:hover{color:var(--sm-lc-text);text-decoration:none}
.sm-ledvery-card__button:not([aria-disabled="true"]):hover{background:var(--sm-lc-btn-hover);border-color:var(--sm-lc-border)}
.sm-ledvery-card__button:focus{outline:none}
.sm-ledvery-card__button:focus-visible{outline:2px solid var(--sm-lc-text);outline-offset:2px}
.sm-ledvery-card__button[aria-disabled="true"]{cursor:not-allowed;opacity:.55}
.sm-ledvery-card__button[aria-busy="true"]{cursor:progress;opacity:1}
.sm-ledvery-card__mark{display:block;flex:none}
.sm-ledvery-card__label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-ledvery-card__spinner{display:block;flex:none;width:18px;height:18px;border:2px solid var(--sm-lc-btn-border);border-top-color:var(--sm-lc-text);border-radius:50%;animation:sm-ledvery-card-spin .8s linear infinite}
.sm-ledvery-card__note{margin:14px 4px 0;padding:0;font-size:12px;font-weight:400;line-height:1.5;text-align:center;color:var(--sm-lc-muted)}
@keyframes sm-ledvery-card-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.sm-ledvery-card__spinner{animation-duration:2.4s}}
`

/** The line under the buttons when the application gives none. */
export function defaultLedveryFootnote(methods: readonly LedverySignInMethod[]): string | null {
  const asking = (['google', 'apple'] as const).filter((method) => methods.includes(method)).map((method) => LABELS[method])
  if (!asking.length) return null
  return `${asking.join(' and ')} will ask you to continue to Ledvery, the account that keeps this sign-in secure.`
}

function startPath(method: LedverySignInMethod, basePath: string, next: string | undefined): string {
  const query = new URLSearchParams({ provider: method })
  if (next) query.set('next', next)
  return `${basePath.replace(/\/+$/, '')}/start?${query}`
}

/** Adds the visitor id to an address on this site, so a new account is credited to the visit. */
async function withVisitor(href: string): Promise<string> {
  try {
    const target = new URL(href, window.location.href)
    if (target.origin !== window.location.origin || target.searchParams.has('visitor')) return href
    const visitor = await getProxyAnonymousId()
    if (!visitor) return href
    target.searchParams.set('visitor', visitor)
    return target.pathname + target.search + target.hash
  } catch {
    return href
  }
}

function LockIcon({ color }: { color: string }) {
  return (
    <svg
      className="sm-ledvery-card__lock"
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  )
}

function LedveryLockup() {
  return (
    <svg className="sm-ledvery-card__lockup" viewBox={LOCKUP_VIEWBOX} role="img" aria-label="Ledvery" focusable="false">
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        {LOCKUP_LINES.map(([x1, y1, x2, y2, width], index) => (
          <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={width} />
        ))}
      </g>
      <g fill="currentColor">
        {LOCKUP_DOTS.map(([cx, cy, r], index) => (
          <circle key={index} cx={cx} cy={cy} r={r} />
        ))}
        {LOCKUP_SHAPES.map((d, index) => (
          <path key={index} d={d} />
        ))}
      </g>
    </svg>
  )
}

function MethodMark({ method, text, apple }: { method: LedverySignInMethod; text: string; apple: string }) {
  const common = { className: 'sm-ledvery-card__mark', 'aria-hidden': true, focusable: false } as const
  switch (method) {
    case 'google':
      return (
        <svg {...common} width="19" height="19" viewBox="0 0 48 48">
          <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
          <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
          <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
          <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
        </svg>
      )
    case 'apple':
      return (
        <svg {...common} width="18" height="18" viewBox="0 0 24 24">
          <path fill={apple} d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
        </svg>
      )
    case 'facebook':
      return (
        <svg {...common} width="19" height="19" viewBox="0 0 24 24">
          <path fill="#1877F2" d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z" />
          <path fill="#FFFFFF" d="M16.671 15.563l.532-3.49h-3.328V9.823c0-.949.465-1.874 1.956-1.874h1.513V4.996s-1.374-.235-2.686-.235c-2.741 0-4.533 1.662-4.533 4.669v2.642H7.078v3.49h3.047V24a12.1 12.1 0 0 0 3.75 0v-8.437h2.796z" />
        </svg>
      )
    case 'email':
      return (
        <svg
          {...common}
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke={text}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="M3.5 7l8.5 6 8.5-6" />
        </svg>
      )
  }
}

export function LedverySignInCard({
  methods,
  theme = 'light',
  surface,
  next,
  basePath = '/api/auth/ledvery',
  startHref,
  onSelect,
  disabled = false,
  footnote,
  className,
}: LedverySignInCardProps) {
  const notchId = useId()
  const [pending, setPending] = useState<LedverySignInMethod | null>(null)
  // Set at once, so a double click cannot start two sign-ins before a render.
  const going = useRef(false)
  // The page address is known only in the browser; the first render (on the
  // server and in the browser alike) leaves it to the route's default.
  const [here, setHere] = useState<string | undefined>(undefined)

  useEffect(() => {
    setHere(window.location.pathname + window.location.search)
    // Back from Ledvery through the browser's page cache: the buttons work again.
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      going.current = false
      setPending(null)
    }
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [])

  const shown = orderLedverySignInMethods(methods)
  if (!shown.length) return null

  const colors = THEMES[theme === 'dark' ? 'dark' : 'light']
  const variables = {
    '--sm-lc-surface': surface ?? colors.surface,
    '--sm-lc-tray': colors.tray,
    '--sm-lc-ring': colors.ring,
    '--sm-lc-border': colors.border,
    '--sm-lc-btn-bg': colors.btnBg,
    '--sm-lc-btn-hover': colors.btnHover,
    '--sm-lc-btn-border': colors.btnBorder,
    '--sm-lc-text': colors.text,
    '--sm-lc-muted': colors.muted,
    '--sm-lc-lockup': colors.lockup,
  } as CSSProperties

  const hrefFor = (method: LedverySignInMethod, current: string | undefined) =>
    startHref ? startHref(method) : startPath(method, basePath, next ?? current)

  async function choose(event: MouseEvent<HTMLAnchorElement>, method: LedverySignInMethod) {
    if (event.defaultPrevented) return
    // A new tab or window is the browser's to open.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (disabled || going.current) return
    going.current = true
    setPending(method)
    const stay = () => {
      going.current = false
      setPending(null)
    }
    try {
      if (onSelect && (await onSelect(method)) === false) return stay()
      window.location.assign(await withVisitor(hrefFor(method, window.location.pathname + window.location.search)))
    } catch {
      stay()
    }
  }

  const note = footnote === undefined ? defaultLedveryFootnote(shown) : footnote

  return (
    <div className={className ? `sm-ledvery-card ${className}` : 'sm-ledvery-card'} style={variables}>
      <style>{CSS}</style>
      <div className="sm-ledvery-card__tray" role="group" aria-labelledby={notchId}>
        <div className="sm-ledvery-card__notch" id={notchId}>
          <LockIcon color={colors.muted} />
          <span className="sm-ledvery-card__secured">Secured by</span>
          <LedveryLockup />
        </div>
        <div className="sm-ledvery-card__list">
          {shown.map((method) => {
            const busy = pending === method
            const off = disabled || (pending !== null && !busy)
            return (
              <a
                key={method}
                className="sm-ledvery-card__button"
                href={disabled ? undefined : hrefFor(method, here)}
                role={disabled ? 'link' : undefined}
                aria-disabled={off || undefined}
                aria-busy={busy || undefined}
                data-method={method}
                onClick={(event) => void choose(event, method)}
              >
                {busy ? (
                  <span className="sm-ledvery-card__spinner" aria-hidden="true" />
                ) : (
                  <MethodMark method={method} text={colors.text} apple={colors.apple} />
                )}
                <span className="sm-ledvery-card__label">Continue with {LABELS[method]}</span>
              </a>
            )
          })}
        </div>
        {note !== null && note !== false && note !== '' ? <p className="sm-ledvery-card__note">{note}</p> : null}
      </div>
    </div>
  )
}
