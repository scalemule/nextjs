'use client'

/**
 * The "Secured by Ledvery" sign-in card: the application's sign-in buttons in
 * one tray, with Ledvery's name on its top edge.
 *
 * ```tsx
 * // a client component on the sign-in page
 * import { LedverySignInCard } from '@scalemule/nextjs'
 *
 * <LedverySignInCard methods={methods} inCard={inCard} appName="Example" next="/dashboard" />
 * ```
 *
 * `methods` usually comes from `getLedverySignInMethods({ clientId })` and
 * `inCard` from `getLedveryNativeSignIn()` (`@scalemule/nextjs/server`), both
 * in the page's server component, so a change ScaleMule staff make shows
 * within a minute.
 *
 * - With `inCard` on, the first button is "Use phone or email" (or "Use
 *   email"): the person types an address or a number, gets a six-digit code
 *   and is signed in without leaving the site, through the routes of
 *   `createLedverySignInRoutes`. The Phone tab offers only the countries the
 *   application texts; Email is shown first unless the browser's time zone is
 *   in the United States or Canada. A new email account may then add a phone
 *   number, kept unconfirmed.
 * - Facebook, Google and Apple are links to the start route; the card adds
 *   the visitor id when the person picks one, as `startLedverySignIn` does.
 *
 * The card styles itself (inline variables and a scoped style element) and
 * does not depend on the application's CSS. It takes the page's font.
 */

import React, {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { SignalForm, SignalInput } from '@scalemule/signals/react'
import { getProxyAnonymousId } from '../hooks/useAuth'
import { orderLedverySignInMethods, type LedverySignInMethod } from '../ledvery-methods'
import { captureLedveryArrival, ledveryPresentation, type LedveryPresentation } from '../ledvery-preferences'
import { LOCKUP_DOTS, LOCKUP_LINES, LOCKUP_SHAPES, LOCKUP_VIEWBOX } from './ledvery-lockup'
import {
  PHONE_COUNTRY_OPTIONS,
  browserTimeZone,
  composePhoneNumber,
  countryOfTimeZone,
  displayPhoneNumber,
  inUsOrCanada,
  signInCountries,
  type PhoneCountryOption,
} from './ledvery-phone'

/** What the card may offer inside itself (`getLedveryNativeSignIn()`). */
export interface LedveryInCardSignIn {
  email: boolean
  phone: boolean
  /** Country calling codes the application texts; `['1']` is the United States and Canada. */
  phoneCountryCodes: readonly string[]
}

export interface LedverySignInCardProps {
  /** The methods to show. Campaigns can promote an enabled method. Unknown names are ignored. */
  methods: readonly LedverySignInMethod[]
  /**
   * Sign-in inside the card, from `getLedveryNativeSignIn()`. Needs `email`
   * among `methods` (the shared account Ledvery keeps). Default: none, and
   * the email button opens Ledvery's page.
   */
  inCard?: LedveryInCardSignIn
  /** Existing app credentials. Only the app handles the password. Share the email value when changing methods. */
  password?: {
    form: ReactNode
    email: string
    onEmailChange: (email: string) => void
    onOpen?: () => void
    registering?: boolean
  }
  /** Use fixed ordering without reading or writing presentation preferences. */
  adaptive?: boolean
  /**
   * Optional ordering hint from Auth for the current recovery challenge.
   * By default this controls order only. The badge uses browser history.
   */
  recoveryMethod?: LedverySignInMethod
  /**
   * Opt in when Auth derived recoveryMethod from the account’s most recent
   * successful sign-in. Never use for an ad source or a sign-in attempt.
   * Overrides the browser badge for this challenge only, without saving it.
   */
  recoveryMethodIsLastUsed?: boolean
  /** Opt in only after the server confirms WebAuthn for the current origin. */
  onPasskey?: () => void | Promise<void>
  /** Displayed on the phone tab for applications using enrolled numbers only. */
  phoneHint?: string
  /** The application's name, for the line under the buttons. */
  appName?: string
  /** Which tab "Use phone or email" opens on. Default: Phone in the United States and Canada (by time zone), else Email. */
  defaultContact?: 'phone' | 'email'
  /** After a new account is made with an email address, offer to add a phone number (kept unconfirmed). Default `true`. */
  offerPhoneNumber?: boolean
  /** Ask for a display name after the first code sign-in, in place of the optional phone prompt. */
  offerName?: boolean
  /** Default `light`. */
  theme?: 'light' | 'dark'
  /** The colour behind the card. Ledvery's name sits on the card's top edge over this colour. Default: the plain colour found behind the card; the card's own colour, as a tab, where the theme's text would not read on it; else white (light) or `#14161B` (dark). */
  surface?: string
  /** Where the person lands after signing in (a path on this site). Default: the current page. */
  next?: string
  /** Where `createLedverySignInRoutes` is mounted. Default `/api/auth/ledvery`. */
  basePath?: string
  /**
   * The address each link button opens. Default
   * `<basePath>/start?provider=<method>&next=<next>`. The card adds the
   * visitor id to a same-site address when the person picks a button.
   */
  startHref?: (method: LedverySignInMethod) => string
  /**
   * Runs when the person picks a method, before the browser leaves or the
   * card asks for an address or number (`email` for "Use phone or email"):
   * for analytics or saving what the page knows. Return `false` (or throw) to
   * stay; the buttons then work again.
   */
  onSelect?: (method: LedverySignInMethod) => void | boolean | Promise<void | boolean>
  /** Let the host show recovery choices only on the method picker. No contact or credential data. */
  onStepChange?: (step: Step) => void
  /** Turns every button off, for example while another form on the page is sending. */
  disabled?: boolean
  /**
   * The line under the buttons. Default: that the application uses Ledvery to
   * keep sign-in secure, and which of Facebook, Google and Apple will ask the
   * person to continue to Ledvery. Pass `null` for none.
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
    primary: '#0B3477',
    onPrimary: '#FFFFFF',
    link: '#0B3477',
    segment: '#E6EBF3',
    error: '#B42318',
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
    primary: '#F3F5FA',
    onPrimary: '#14203A',
    link: '#9DB8FF',
    segment: '#12141A',
    error: '#FDA29B',
  },
} as const

/** Raise it with every change to how the card looks: ScaleMule's check of the live sites reads it to find an old card. */
const LEDVERY_CARD_LOOK = 2

const RULES = `
.sm-ledvery-card{container:sm-ledvery / inline-size;box-sizing:border-box;width:100%;min-width:0;padding-top:18px}
.sm-ledvery-card__tray{position:relative;margin:0;border:1px solid var(--sm-lc-border);border-radius:22px;background:var(--sm-lc-tray);padding:30px 16px 16px;box-shadow:inset 0 0 0 4px var(--sm-lc-ring)}
.sm-ledvery-card__notch{position:absolute;top:-18px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:7px;margin:0;padding:0 13px;background:linear-gradient(to bottom,var(--sm-lc-surface) 0 18px,var(--sm-lc-tray) 18px 100%);border-radius:var(--sm-lc-tab);white-space:nowrap}
.sm-ledvery-card__lock{display:block;flex:none}
.sm-ledvery-card__secured{font-size:13px;font-weight:500;line-height:normal;color:var(--sm-lc-muted)}
.sm-ledvery-card__lockup{display:block;flex:none;width:91px;height:36px;margin-left:-5px;color:var(--sm-lc-lockup)}
.sm-ledvery-card__list{display:flex;flex-direction:column;gap:10px;margin:0;padding:0}
.sm-ledvery-card__button{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:48px;height:auto;margin:0;padding:7px 12px;border:1px solid var(--sm-lc-btn-border);border-radius:12px;background:var(--sm-lc-btn-bg);font-family:inherit;font-size:15px;font-weight:600;line-height:normal;letter-spacing:normal;color:var(--sm-lc-text);text-decoration:none;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background-color .15s ease,border-color .15s ease}
.sm-ledvery-card__button:hover{color:var(--sm-lc-text);text-decoration:none}
.sm-ledvery-card__button:not([aria-disabled="true"]):not(:disabled):hover{background:var(--sm-lc-btn-hover);border-color:var(--sm-lc-border)}
.sm-ledvery-card__button:focus{outline:none}
.sm-ledvery-card__button:focus-visible,.sm-ledvery-card__primary:focus-visible,.sm-ledvery-card__link:focus-visible,.sm-ledvery-card__back:focus-visible,.sm-ledvery-card__segment button:focus-visible{outline:2px solid var(--sm-lc-text);outline-offset:2px}
.sm-ledvery-card__button[aria-disabled="true"],.sm-ledvery-card__button:disabled{cursor:not-allowed;opacity:.55}
.sm-ledvery-card__button[aria-busy="true"]{cursor:progress;opacity:1}
.sm-ledvery-card__mark{display:block;flex:none}
.sm-ledvery-card__last{display:block;flex:none;font-size:11px;font-weight:600;color:var(--sm-lc-link);padding:2px 7px;border-radius:20px;background:var(--sm-lc-segment);line-height:16px}
.sm-ledvery-card__button:has(.sm-ledvery-card__last){height:auto;min-height:48px;flex-wrap:wrap;row-gap:2px;padding:6px 8px}
.sm-ledvery-card__label{min-width:0;white-space:normal;overflow-wrap:anywhere;text-align:center;text-wrap:balance}
@container sm-ledvery (max-width:275px){
  .sm-ledvery-card__tray{padding-inline:10px}
  .sm-ledvery-card__button{gap:6px;padding-inline:6px;font-size:14px}
  .sm-ledvery-card__notch{gap:4px;padding-inline:6px}
  .sm-ledvery-card__lockup{width:78px}
}
.sm-ledvery-card__spinner{display:block;flex:none;width:18px;height:18px;border:2px solid var(--sm-lc-btn-border);border-top-color:var(--sm-lc-text);border-radius:50%;animation:sm-ledvery-card-spin .8s linear infinite}
.sm-ledvery-card__note{margin:14px 4px 0;padding:0;font-size:12px;font-weight:400;line-height:1.5;text-align:center;color:var(--sm-lc-muted)}
.sm-ledvery-card__head{display:flex;align-items:center;gap:4px;margin:-6px 0 12px -10px}
.sm-ledvery-card__back{display:flex;align-items:center;justify-content:center;flex:none;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:12px;background:transparent;color:var(--sm-lc-text);cursor:pointer}
.sm-ledvery-card__title{margin:0;font-size:17px;font-weight:650;line-height:1.3;color:var(--sm-lc-text)}
.sm-ledvery-card__text{margin:0 0 14px;font-size:14px;line-height:1.5;color:var(--sm-lc-muted)}
.sm-ledvery-card__text strong{font-weight:600;color:var(--sm-lc-text);overflow-wrap:anywhere}
.sm-ledvery-card__text strong.sm-ledvery-card__number{white-space:nowrap}
.sm-ledvery-card__segment{display:flex;gap:4px;margin:0 0 14px;padding:4px;border-radius:12px;background:var(--sm-lc-segment)}
.sm-ledvery-card__segment button{flex:1;height:36px;margin:0;padding:0;border:0;border-radius:9px;background:transparent;font-family:inherit;font-size:14px;font-weight:600;color:var(--sm-lc-muted);cursor:pointer}
.sm-ledvery-card__segment button[aria-pressed="true"]{background:var(--sm-lc-btn-bg);color:var(--sm-lc-text);box-shadow:0 1px 2px rgba(20,32,58,.12)}
.sm-ledvery-card__form{display:flex;flex-direction:column;gap:10px;margin:0}
.sm-ledvery-card__row{display:flex;gap:8px}
.sm-ledvery-card__field{display:block;width:100%;min-width:0;height:48px;margin:0;padding:0 14px;border:1px solid var(--sm-lc-btn-border);border-radius:12px;background:var(--sm-lc-btn-bg);font-family:inherit;font-size:16px;line-height:normal;color:var(--sm-lc-text)}
.sm-ledvery-card__field:focus{outline:2px solid #4C7DFF;outline-offset:0;border-color:transparent}
.sm-ledvery-card__field[aria-invalid="true"]{border-color:var(--sm-lc-error)}
select.sm-ledvery-card__field{flex:none;width:auto;max-width:46%;padding:0 10px}
.sm-ledvery-card__code{text-align:center;font-size:24px;font-weight:600;letter-spacing:.35em;font-variant-numeric:tabular-nums}
.sm-ledvery-card__primary{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:48px;height:auto;margin:0;padding:7px 12px;border:0;border-radius:12px;background:var(--sm-lc-primary);font-family:inherit;font-size:15px;font-weight:600;color:var(--sm-lc-on-primary);cursor:pointer}
.sm-ledvery-card__primary:disabled{cursor:progress;opacity:.7}
.sm-ledvery-card__primary .sm-ledvery-card__spinner{border-color:rgba(127,127,127,.45);border-top-color:var(--sm-lc-on-primary)}
.sm-ledvery-card__link{display:inline;margin:0;padding:0;border:0;background:none;font-family:inherit;font-size:13px;font-weight:600;color:var(--sm-lc-link);text-decoration:underline;text-underline-offset:2px;cursor:pointer}
.sm-ledvery-card__link:disabled{color:var(--sm-lc-muted);text-decoration:none;cursor:default}
.sm-ledvery-card__hint{margin:2px 2px 0;font-size:12px;line-height:1.5;color:var(--sm-lc-muted)}
.sm-ledvery-card__error{margin:0 2px;font-size:13px;line-height:1.45;color:var(--sm-lc-error)}
.sm-ledvery-card__password{display:flex;align-items:center;gap:8px;margin:14px 0 0;width:100%;min-height:44px;padding:10px 12px;background:var(--sm-lc-tray);border:1px solid var(--sm-lc-btn-border);border-radius:12px;font:inherit;font-weight:500;font-size:13px;line-height:1.45;text-align:left;color:var(--sm-lc-text);cursor:pointer}
.sm-ledvery-card__password:hover{background:var(--sm-lc-btn-hover)}
.sm-ledvery-card__password:focus-visible{outline:2px solid var(--sm-lc-primary);outline-offset:2px}
.sm-ledvery-card__alternate{text-align:center;margin:12px 0 0;line-height:1.4}
.sm-ledvery-card__links{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin:4px 2px 0}
@keyframes sm-ledvery-card-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.sm-ledvery-card__spinner{animation-duration:2.4s}}
`

/** Matches everything, and outranks any selector a page writes for its own buttons, titles and fields. */
const OVER_THE_PAGE = ':not(#sm-lc):not(#sm-lc)'

/**
 * The card looks the same on every site. A page often styles every button, link, title or field
 * inside a wrapper (`.page button { … }`), and such a rule would outrank one class of the card's.
 * So the page's rules for elements are taken back inside the card, and the card's own rules rank
 * above them. The application's own password form (`__host`) keeps the page's rules, and a field's
 * error (`sm-signal-field`) keeps the look Signals gives it. The host's class on the card itself
 * still sets its margin, width and display.
 * A page that restyles the card on purpose names its class and says `!important`.
 */
const CSS = `
:where(.sm-ledvery-card) :where(div,p,h1,h2,h3,span,strong,a,button,form,fieldset,label,input,select):where(:not(.sm-ledvery-card__host *,.sm-ledvery-card__note *,.sm-signal-field,.sm-signal-field *))${OVER_THE_PAGE}{all:revert;box-sizing:border-box}
.sm-ledvery-card${OVER_THE_PAGE}{padding:18px 0 0;border:0;font-size:16px;font-style:normal;font-weight:400;line-height:1.5;letter-spacing:normal;word-spacing:normal;text-align:start;text-indent:0;text-transform:none;white-space:normal;color:var(--sm-lc-text)}
.sm-ledvery-card__host *{box-sizing:border-box}
${RULES.replace(/(^|\n\s*|[,{])((?:select)?\.sm-ledvery-card__[a-z-]+)/g, `$1$2${OVER_THE_PAGE}`)}`

/** A colour the theme's text reads on: near white for the light card, near black for the dark one. */
function suits(colour: string, theme: 'light' | 'dark'): boolean {
  const channels = /^rgb\((\d+)[, ]+(\d+)[, ]+(\d+)\)$/.exec(colour)?.slice(1).map((value) => {
    const part = Number(value) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  if (!channels) return false
  const light = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  return theme === 'light' ? light >= 0.6 : light <= 0.06
}

/** The plain colour the card sits on, or undefined when it is a picture, see-through or not set. */
function colourBehind(card: HTMLElement | null): string | undefined {
  for (let node = card?.parentElement; node; node = node.parentElement) {
    const { backgroundColor: colour, backgroundImage: image } = getComputedStyle(node)
    if (image && image !== 'none') return undefined
    if (!colour || colour === 'transparent' || /^rgba\(.*,\s*0\)$/.test(colour)) continue
    // A panel at 90% or more reads as solid.
    const [red, green, blue, alpha = '1'] = colour.match(/^rgba?\([^)]*\)$/) ? colour.match(/[\d.]+/g) ?? [] : []
    return blue !== undefined && Number(alpha) >= 0.9 ? `rgb(${red}, ${green}, ${blue})` : undefined
  }
  return undefined
}

/** An icon's size and lines, set on the element so a page's `svg { … }` rule cannot change them. */
const icon = (size: number, stroke = 'none', strokeWidth = 1): CSSProperties =>
  ({ width: size, height: size, fill: stroke === 'none' ? '#000000' : 'none', stroke, strokeWidth })

/** "A", "A and B", "A, B and C". */
function joinNames(names: readonly string[]): string {
  if (names.length < 2) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** The line under the buttons when the application gives none. */
export function defaultLedveryFootnote(methods: readonly LedverySignInMethod[], appName?: string): string {
  const asking = (['facebook', 'google', 'apple'] as const).filter((method) => methods.includes(method)).map((method) => LABELS[method])
  const who = appName?.trim() || 'This site'
  return asking.length
    ? `${who} uses Ledvery to keep your sign-in secure, so ${joinNames(asking)} will ask you to continue to Ledvery.`
    : `${who} uses Ledvery to keep your sign-in secure.`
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

/** What a route of `createLedverySignInRoutes` answered. */
interface RouteAnswer {
  ok: boolean
  status: number
  code?: string
  message?: string
  data: Record<string, unknown>
}

/** Sends JSON to a route of `createLedverySignInRoutes`, with the visitor id. */
async function postRoute(basePath: string, action: string, body: Record<string, unknown>): Promise<RouteAnswer> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  try {
    const visitor = await getProxyAnonymousId()
    if (visitor) headers['x-anonymous-id'] = visitor
  } catch {
    // The sign-in works without the visit.
  }
  try {
    const response = await fetch(`${basePath.replace(/\/+$/, '')}/${action}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify(body),
    })
    const answer = (await response.json().catch(() => ({}))) as {
      success?: boolean
      data?: Record<string, unknown>
      error?: { code?: unknown; message?: unknown }
    }
    return {
      ok: response.ok && answer.success !== false,
      status: response.status,
      code: typeof answer.error?.code === 'string' ? answer.error.code : undefined,
      message: typeof answer.error?.message === 'string' ? answer.error.message : undefined,
      data: answer.data && typeof answer.data === 'object' ? answer.data : {},
    }
  } catch {
    return { ok: false, status: 0, code: 'NETWORK', data: {} }
  }
}

/** A sentence for a refusal: Auth's own when it gave one. */
function sentenceFor(answer: RouteAnswer, via: 'email' | 'phone'): string {
  if (answer.message && answer.status >= 400 && answer.status < 500) return answer.message
  switch (answer.code) {
    case 'EMAIL_INVALID':
      return 'Enter your email address, like name@example.com.'
    case 'PHONE_NUMBER_INVALID':
      return 'Enter your phone number with its area code.'
    case 'EMAIL_CODE_INVALID':
    case 'PHONE_CODE_INVALID':
      return 'That code is not right or has expired. Check the newest one, or ask for a new code.'
    case 'NETWORK':
      return 'We could not reach the server. Check your connection and try again.'
    default:
      if (answer.status === 429) return 'Too many tries. Wait a minute and try again.'
      return via === 'phone'
        ? 'Something went wrong on our side. Try again in a moment, or use your email.'
        : 'Something went wrong on our side. Try again in a moment.'
  }
}

function LockIcon({ color }: { color: string }) {
  return (
    <svg
      className="sm-ledvery-card__lock"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2.2"
      style={icon(14, color, 2.2)}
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
    <svg className="sm-ledvery-card__lockup" style={{ fill: 'none', stroke: 'none', strokeWidth: 1 }} viewBox={LOCKUP_VIEWBOX} role="img" aria-label="Ledvery" focusable="false">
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
          <path key={index} d={d} fillRule="evenodd" />
        ))}
      </g>
    </svg>
  )
}

function PersonIcon({ color }: { color: string }) {
  return (
    <svg
      className="sm-ledvery-card__mark"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.8"
      style={icon(19, color, 1.8)}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5" />
    </svg>
  )
}

function BackIcon() {
  return (
    <svg style={icon(22, 'currentColor', 2)} width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

function MethodMark({ method, text, apple }: { method: LedverySignInMethod; text: string; apple: string }) {
  const common = { className: 'sm-ledvery-card__mark', 'aria-hidden': true, focusable: false } as const
  switch (method) {
    case 'google':
      return (
        <svg {...common} style={icon(19)} width="19" height="19" viewBox="0 0 48 48">
          <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
          <path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
          <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
          <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
        </svg>
      )
    case 'apple':
      return (
        <svg {...common} style={icon(18)} width="18" height="18" viewBox="0 0 24 24">
          <path fill={apple} d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
        </svg>
      )
    case 'facebook':
      return (
        <svg {...common} style={icon(19)} width="19" height="19" viewBox="0 0 24 24">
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
          style={icon(19, text, 1.8)}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="M3.5 7l8.5 6 8.5-6" />
        </svg>
      )
  }
}

type Step = 'name' | 'password' | 'start' | 'contact' | 'code' | 'phone-number'
type Via = 'email' | 'phone'

/** A code that was sent: where, for which ask, and when another may be asked for. */
interface Sent {
  via: Via
  to: string
  attempt: string
  resendAt: number
}

const CODE_DIGITS = 6

/** Mount once in the app layout so a campaign survives the trip to sign-in. */
export function LedveryArrival() {
  useEffect(() => { captureLedveryArrival() }, [])
  return null
}

export function LedverySignInCard({
  methods,
  inCard,
  password,
  appName,
  defaultContact,
  adaptive = true,
  recoveryMethod,
  recoveryMethodIsLastUsed = false,
  onPasskey,
  phoneHint,
  offerPhoneNumber = true,
  offerName = false,
  theme = 'light',
  surface,
  next,
  basePath = '/api/auth/ledvery',
  startHref,
  onSelect,
  onStepChange,
  disabled = false,
  footnote,
  className,
}: LedverySignInCardProps) {
  const [presentation, setPresentation] = useState<LedveryPresentation>({})
  useEffect(() => {
    setPresentation(adaptive ? ledveryPresentation() : {})
  }, [adaptive])
  const notchId = useId()
  const errorId = useId()
  const [pending, setPending] = useState<LedverySignInMethod | 'contact' | null>(null)
  // Set at once, so a double click cannot start two sign-ins before a render.
  const going = useRef(false)
  // The page address is known only in the browser; the first render (on the
  // server and in the browser alike) leaves it to the route's default.
  const [here, setHere] = useState<string | undefined>(undefined)

  const [step, setStep] = useState<Step>('start')
  useEffect(() => { onStepChange?.(step) }, [step, onStepChange])
  const [via, setVia] = useState<Via>('email')
  const [name, setName] = useState('')
  const [typedEmail, setTypedEmail] = useState('')
  const email = password?.email ?? typedEmail
  const setEmail = password?.onEmailChange ?? setTypedEmail
  const passwordPanel = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const [behind, setBehind] = useState<string>()
  const passwordEntry = useRef<HTMLButtonElement>(null)
  const fromContact = useRef(false)
  function openPassword(fromEmail: boolean) {
    if (!password || disabled || going.current || busy) return
    password.onOpen?.()
    fromContact.current = fromEmail
    setError(null)
    setStep('password')
  }
  const [country, setCountry] = useState('US')
  const [phone, setPhone] = useState('')
  const [sent, setSent] = useState<Sent | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [afterNext, setAfterNext] = useState('/')
  const [extraCountry, setExtraCountry] = useState('US')
  const [extraPhone, setExtraPhone] = useState('')
  const field = useRef<HTMLInputElement | null>(null)
  const tried = useRef('')
  // Set at once, so a paste and Enter in the same moment send one code.
  const finishing = useRef(false)

  useEffect(() => {
    setHere(window.location.pathname + window.location.search)
    // Back from Ledvery through the browser's page cache: the buttons work again.
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      going.current = false
      finishing.current = false
      setPending(null)
      setBusy(false)
    }
    window.addEventListener('pageshow', restored)
    return () => window.removeEventListener('pageshow', restored)
  }, [])

  useEffect(() => {
    if (step === 'password') {
      passwordPanel.current?.querySelector<HTMLInputElement>('input[type=email]')?.focus()
      return
    }
    if (step === 'start') return
    field.current?.focus()
  }, [step, via])

  useEffect(() => {
    setBehind(surface ? undefined : colourBehind(root.current))
  }, [surface, theme, methods.length])

  useEffect(() => {
    if (step !== 'code') return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [step])

  const shown = orderLedverySignInMethods(methods)
  if (!shown.length && !password) return null

  // Inside the card only with the shared account Ledvery keeps (`email`).
  const emailInCard = Boolean(inCard?.email) && shown.includes('email')
  const phoneCountries = inCard?.phone && shown.includes('email') ? signInCountries(inCard.phoneCountryCodes ?? []) : []
  const phoneInCard = phoneCountries.length > 0
  const contactInCard = emailInCard || phoneInCard
  const linked = shown.filter((method) => method !== 'email' || !emailInCard)
  const buttons: (LedverySignInMethod | 'contact' | 'passkey')[] = contactInCard ? ['contact', ...linked] : linked
  const recovery = recoveryMethod && shown.includes(recoveryMethod) ? recoveryMethod : undefined
  const last = recoveryMethodIsLastUsed ? recovery : presentation.last
  if (onPasskey) buttons.push('passkey')
  const first = recovery === 'email' && emailInCard ? 'contact' : recovery ?? presentation.first ?? (last === 'passkey' ? last : undefined)
  if (first && buttons.includes(first)) buttons.unshift(...buttons.splice(buttons.indexOf(first), 1))
  const remembered = (last === 'phone' && phoneInCard) || (last === 'email' && emailInCard) ? 'contact' : last
  const badge = (
    <span className="sm-ledvery-card__last"
      title={recoveryMethodIsLastUsed ? 'Last used for this account' : 'Last used in this browser'}>
      Last used
    </span>
  )
  const contactLabel = emailInCard && phoneInCard ? 'Use phone or email' : emailInCard ? 'Use email' : 'Use phone'
  const onlyUsAndCanada = phoneCountries.every((option) => option.iso === 'US' || option.iso === 'CA')

  const scheme = theme === 'dark' ? 'dark' : 'light'
  const colors = THEMES[scheme]
  // A light card on a dark page, or the other way round: "Secured by" sits on a tab of the card's own colour.
  const tab = !surface && behind !== undefined && !suits(behind, scheme)
  const variables = {
    '--sm-lc-surface': surface ?? (tab ? colors.tray : behind ?? colors.surface),
    '--sm-lc-tab': tab ? '12px 12px 0 0' : '0',
    '--sm-lc-tray': colors.tray,
    '--sm-lc-ring': colors.ring,
    '--sm-lc-border': colors.border,
    '--sm-lc-btn-bg': colors.btnBg,
    '--sm-lc-btn-hover': colors.btnHover,
    '--sm-lc-btn-border': colors.btnBorder,
    '--sm-lc-text': colors.text,
    '--sm-lc-muted': colors.muted,
    '--sm-lc-lockup': colors.lockup,
    '--sm-lc-primary': colors.primary,
    '--sm-lc-on-primary': colors.onPrimary,
    '--sm-lc-link': colors.link,
    '--sm-lc-segment': colors.segment,
    '--sm-lc-error': colors.error,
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
    setError(null)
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

  async function openContact() {
    if (disabled || going.current) return
    going.current = true
    setPending('contact')
    let stayHere = false
    try {
      stayHere = Boolean(onSelect) && (await onSelect?.('email')) === false
    } catch {
      stayHere = true
    }
    going.current = false
    setPending(null)
    if (stayHere) return
    const zone = browserTimeZone()
    const preferred = defaultContact ?? (last === 'phone' || last === 'email' ? last : undefined)
    const preferPhone = preferred ? preferred === 'phone' : inUsOrCanada(zone)
    setVia(phoneInCard && (preferPhone || !emailInCard) ? 'phone' : 'email')
    const guess = countryOfTimeZone(zone)
    setCountry(phoneCountries.find((option) => option.iso === guess)?.iso ?? phoneCountries[0]?.iso ?? 'US')
    setError(null)
    setStep('contact')
  }

  const dialOf = (options: readonly PhoneCountryOption[], iso: string) =>
    options.find((option) => option.iso === iso)?.dial ?? options[0]?.dial ?? '1'

  /** Asks for a code to `contact`; on success the code step shows. */
  async function requestCode(channel: Via, contact: string): Promise<void> {
    setBusy(true)
    setError(null)
    const answer = await postRoute(basePath, `${channel}-start`, { [channel]: contact })
    setBusy(false)
    const attempt = typeof answer.data.attempt_id === 'string' ? answer.data.attempt_id : ''
    if (!answer.ok || !attempt) {
      // A gateway refusal is not an invalid address. Stop the attempt. Offer
      // the existing choices without retrying, claiming success or loosening
      // any checks. Preserve the contact field if the reader comes back.
      if (!answer.ok && answer.status === 403 && answer.code === 'TRUST_SCORE_TOO_LOW') {
        const alternatives = linked.length > 0 || Boolean(onPasskey || password)
        setError(alternatives
          ? 'For your security, we couldn’t send a code. Choose another sign-in method or try again later.'
          : 'For your security, we couldn’t send a code. Please try again later.')
        if (alternatives && step === 'contact') setStep('start')
        else field.current?.focus()
        return
      }
      setError(sentenceFor(answer.ok ? { ...answer, ok: false, code: 'UNAVAILABLE' } : answer, channel))
      field.current?.focus()
      return
    }
    const wait = typeof answer.data.resend_after_seconds === 'number' ? answer.data.resend_after_seconds : 30
    const to = typeof answer.data[channel] === 'string' ? (answer.data[channel] as string) : contact
    setSent({ via: channel, to, attempt, resendAt: Date.now() + wait * 1000 })
    setNow(Date.now())
    setCode('')
    tried.current = ''
    setStep('code')
  }

  function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (via === 'email') {
      const typed = email.trim()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed) || typed.length > 320) {
        setError('Enter your email address, like name@example.com.')
        field.current?.focus()
        return
      }
      void requestCode('email', typed)
      return
    }
    const number = composePhoneNumber(dialOf(phoneCountries, country), phone)
    if (number.replace(/\D/g, '').length < 8) {
      setError('Enter your phone number with its area code.')
      field.current?.focus()
      return
    }
    void requestCode('phone', number)
  }

  async function finish(value: string) {
    if (!sent || finishing.current) return
    finishing.current = true
    setBusy(true)
    setError(null)
    const answer = await postRoute(basePath, `${sent.via}-finish`, {
      [sent.via]: sent.to,
      code: value,
      attempt_id: sent.attempt,
      next: next ?? here,
    })
    if (answer.ok) {
      const next = answer.data.next
      const target = typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/'
      if (answer.data.is_new_user === true && offerName) {
        setAfterNext(target)
        finishing.current = false
        setBusy(false)
        setStep('name')
        return
      }
      if (answer.data.is_new_user === true && sent.via === 'email' && offerPhoneNumber) {
        const guess = countryOfTimeZone(browserTimeZone())
        setExtraCountry(PHONE_COUNTRY_OPTIONS.some((option) => option.iso === guess) && guess ? guess : 'US')
        setAfterNext(target)
        finishing.current = false
        setBusy(false)
        setStep('phone-number')
        return
      }
      // The spinner stays while the browser leaves.
      window.location.assign(target)
      return
    }
    const redirect = answer.data.redirect
    if (answer.code === 'READER_EMAIL_REQUIRED' && emailInCard && sent.via === 'phone') {
      finishing.current = false
      tried.current = ''
      setBusy(false)
      setCode('')
      setVia('email')
      setStep('contact')
      setError('Use your membership email first. You can add this number after checkout.')
      return
    }
    if ((answer.code === 'LINK_REQUIRED' || answer.code === 'MFA_REQUIRED') &&
        typeof redirect === 'string' && /^\/(?![\\/])/.test(redirect) &&
        new URL(redirect, window.location.origin).origin === window.location.origin) {
      window.location.assign(redirect)
      return
    }
    // A code alone does not pass two-step verification: the password page does.
    if (
      (answer.code === 'PASSWORD_SIGN_IN_REQUIRED' || answer.code === 'MFA_REQUIRED' || answer.code === 'MFA_SETUP_REQUIRED') &&
      shown.includes('email')
    ) {
      window.location.assign(await withVisitor(hrefFor('email', window.location.pathname + window.location.search)))
      return
    }
    finishing.current = false
    tried.current = ''
    setBusy(false)
    setError(sentenceFor(answer, sent.via))
    setCode('')
    field.current?.focus()
  }

  function typeCode(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, CODE_DIGITS)
    setCode(digits)
    if (digits.length === CODE_DIGITS && digits !== tried.current) {
      tried.current = digits
      void finish(digits)
    }
  }

  function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (code.length !== CODE_DIGITS) {
      setError(`Enter the ${CODE_DIGITS}-digit code.`)
      field.current?.focus()
      return
    }
    tried.current = code
    void finish(code)
  }

  async function savePhoneNumber(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (!extraPhone.trim()) {
      window.location.assign(afterNext)
      return
    }
    const number = composePhoneNumber(dialOf(PHONE_COUNTRY_OPTIONS, extraCountry), extraPhone)
    if (number.replace(/\D/g, '').length < 8) {
      setError('Check the number, or skip this step.')
      field.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    const answer = await postRoute(basePath, 'phone-number', { phone: number })
    if (!answer.ok) {
      setBusy(false)
      setError(answer.status === 400 ? "That number doesn't look right. Check it, or skip this step." : sentenceFor(answer, 'email'))
      field.current?.focus()
      return
    }
    window.location.assign(afterNext)
  }

  function back(to: Step) {
    if (busy || disabled) return
    setError(null)
    if (step === 'password' && to === 'start') requestAnimationFrame(() => passwordEntry.current?.focus())
    setStep(to)
  }

  const note = footnote === undefined ? defaultLedveryFootnote(shown, appName) : footnote
  const errorLine = error ? (
    <p className="sm-ledvery-card__error" id={errorId} role="alert">
      {error}
    </p>
  ) : null
  const fieldProps = {
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby': error ? errorId : undefined,
  }
  const spinner = <span className="sm-ledvery-card__spinner" aria-hidden="true" />
  const head = (title: string, to: Step | null) => (
    <div className="sm-ledvery-card__head">
      {to ? (
        <button type="button" className="sm-ledvery-card__back" aria-label="Back" disabled={busy || disabled} onClick={() => back(to)}>
          <BackIcon />
        </button>
      ) : null}
      <h3 className="sm-ledvery-card__title" style={to ? undefined : { marginLeft: 10 }}>
        {title}
      </h3>
    </div>
  )

  let content: ReactNode
  if (password && (step === 'password' || !shown.length)) {
    content = (
      <>
        {head(password.registering ? 'Create an account with a password' : 'Sign in with a password',
          !shown.length ? null : fromContact.current && emailInCard ? 'contact' : 'start')}
        <div ref={passwordPanel} className="sm-ledvery-card__host">{password.form}</div>
        {emailInCard && (
          <div className="sm-ledvery-card__alternate">
            <button type="button" className="sm-ledvery-card__link" disabled={disabled}
              onClick={() => { setVia('email'); back('contact') }}>Email me a code instead</button>
          </div>
        )}
      </>
    )
  } else if (step === 'contact' && contactInCard) {
    content = (
      <>
        {head(contactLabel, 'start')}
        {emailInCard && phoneInCard ? (
          <div className="sm-ledvery-card__segment" role="group" aria-label="Get a code by">
            {(['phone', 'email'] as const).map((option) => (
              <button
                key={option}
                type="button"
                disabled={busy || disabled}
                aria-pressed={via === option}
                onClick={() => {
                  setVia(option)
                  setError(null)
                }}
              >
                {option === 'phone' ? 'Phone' : 'Email'}
              </button>
            ))}
          </div>
        ) : null}
        {via === 'phone' && phoneHint && <p className="sm-ledvery-card__note">{phoneHint}</p>}
        <form className="sm-ledvery-card__form" noValidate onSubmit={sendCode}>
          {via === 'phone' ? (
            <div className="sm-ledvery-card__row">
              <select
                className="sm-ledvery-card__field"
                aria-label="Country"
                disabled={busy || disabled}
                value={country}
                onChange={(event) => setCountry(event.target.value)}
              >
                {phoneCountries.map((option) => (
                  <option key={option.iso} value={option.iso}>
                    {option.iso.startsWith('+') ? option.name : `${option.iso} +${option.dial}`}
                  </option>
                ))}
              </select>
              <input
                ref={field}
                className="sm-ledvery-card__field"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                readOnly={busy || disabled}
                placeholder="Phone number"
                aria-label="Phone number"
                maxLength={32}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                {...fieldProps}
              />
            </div>
          ) : (
            <input
              ref={field}
              className="sm-ledvery-card__field"
              type="email"
              inputMode="email"
              autoComplete="email"
              readOnly={busy || disabled}
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Email address"
              aria-label="Email address"
              maxLength={320}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              {...fieldProps}
            />
          )}
          {errorLine}
          <button type="submit" className="sm-ledvery-card__primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? spinner : null}
            Send code
          </button>
          <p className="sm-ledvery-card__hint">
            {via === 'phone'
              ? onlyUsAndCanada
                ? 'We text a 6-digit code to US and Canadian numbers. Message and data rates may apply.'
                : 'We text you a 6-digit code. Message and data rates may apply.'
              : 'We email you a 6-digit code. No password needed.'}
            {via === 'email' && password && (
              <><br /><button className="sm-ledvery-card__link" type="button" disabled={busy || disabled}
                onClick={() => openPassword(true)}>Use a password instead</button></>
            )}
          </p>
        </form>
      </>
    )
  } else if (step === 'code' && sent) {
    const wait = Math.max(0, Math.ceil((sent.resendAt - now) / 1000))
    content = (
      <>
        {head(sent.via === 'email' ? 'Check your email' : 'Check your messages', 'contact')}
        <p className="sm-ledvery-card__text">
          Enter the 6-digit code we sent to{' '}
          <strong className={sent.via === 'phone' ? 'sm-ledvery-card__number' : undefined}>
            {sent.via === 'phone' ? displayPhoneNumber(sent.to) : sent.to}
          </strong>
          .
        </p>
        <form className="sm-ledvery-card__form" noValidate onSubmit={submitCode}>
          <input
            ref={field}
            className="sm-ledvery-card__field sm-ledvery-card__code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            aria-label="6-digit code"
            maxLength={CODE_DIGITS + 4}
            value={code}
            onChange={(event) => typeCode(event.target.value)}
            {...fieldProps}
          />
          {errorLine}
          <button type="submit" className="sm-ledvery-card__primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? spinner : null}
            Continue
          </button>
          <div className="sm-ledvery-card__links">
            <button
              type="button"
              className="sm-ledvery-card__link"
              disabled={busy || wait > 0}
              onClick={() => void requestCode(sent.via, sent.to)}
            >
              {wait > 0 ? `Send a new code in 0:${String(wait).padStart(2, '0')}` : 'Send a new code'}
            </button>
            <button type="button" className="sm-ledvery-card__link" disabled={busy} onClick={() => back('contact')}>
              {sent.via === 'email' ? 'Use another email' : 'Use another number'}
            </button>
          </div>
        </form>
      </>
    )
  } else if (step === 'name') {
    content = (
      <>
        {head(appName ? `Welcome to ${appName}` : 'Welcome', null)}
        <p className="sm-ledvery-card__text">You’re signed in. What should we call you?</p>
        <SignalForm id={notchId + '-name'} onSubmit={async event => {
          event.preventDefault()
          if (finishing.current) return
          if (!name.trim()) {
            setError('Enter your name or skip this step.')
            event.currentTarget.querySelector('input')?.focus()
            return
          }
          finishing.current = true
          setBusy(true)
          setError(null)
          const answer = await postRoute(basePath, 'profile-name', { full_name: name.trim() })
          if (answer.ok) return window.location.assign(afterNext)
          finishing.current = false
          setBusy(false)
          setError('We couldn’t save your name. Try again or skip this step.')
        }}>
          <div className="sm-ledvery-card__form">
            <SignalInput className="sm-ledvery-card__field" name="full_name" aria-label="Your name"
              autoFocus autoComplete="name" placeholder="Your name" maxLength={100} required
              value={name} onChange={event => setName(event.target.value)} {...fieldProps} />
            {errorLine}
            <button className="sm-ledvery-card__primary" type="submit" disabled={busy}>Save and continue</button>
            <button className="sm-ledvery-card__link" type="button" disabled={busy}
              onClick={() => window.location.assign(afterNext)}>Skip for now</button>
          </div>
        </SignalForm>
      </>
    )
  } else if (step === 'phone-number') {
    content = (
      <>
        {head('Add a phone number?', null)}
        <p className="sm-ledvery-card__text">Optional. It stays with your account, and we won't text it.</p>
        <form className="sm-ledvery-card__form" noValidate onSubmit={savePhoneNumber}>
          <div className="sm-ledvery-card__row">
            <select
              className="sm-ledvery-card__field"
              aria-label="Country"
              value={extraCountry}
              onChange={(event) => setExtraCountry(event.target.value)}
            >
              {PHONE_COUNTRY_OPTIONS.map((option) => (
                <option key={option.iso} value={option.iso}>
                  {`${option.name} +${option.dial}`}
                </option>
              ))}
            </select>
            <input
              ref={field}
              className="sm-ledvery-card__field"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="Phone number"
              aria-label="Phone number"
              maxLength={32}
              value={extraPhone}
              onChange={(event) => setExtraPhone(event.target.value)}
              {...fieldProps}
            />
          </div>
          {errorLine}
          <button type="submit" className="sm-ledvery-card__primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? spinner : null}
            Save and continue
          </button>
          <div className="sm-ledvery-card__links" style={{ justifyContent: 'center' }}>
            <button
              type="button"
              className="sm-ledvery-card__link"
              disabled={busy}
              onClick={() => {
                setBusy(true)
                window.location.assign(afterNext)
              }}
            >
              Skip for now
            </button>
          </div>
        </form>
      </>
    )
  } else {
    content = (
      <>
        {errorLine}
        <div className="sm-ledvery-card__list">
          {buttons.map((method) => {
            if (method === 'passkey') return (
              <button key={method} type="button" className="sm-ledvery-card__button"
                disabled={disabled || pending !== null} data-method="passkey" onClick={() => { setError(null); void onPasskey?.() }}>
                <svg style={icon(20, 'currentColor', 2)} width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none"
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="8" cy="8" r="4" /><path d="M1 21a7 7 0 0 1 12-5" />
                  <circle cx="18" cy="11" r="3" /><path d="M18 14v7m0-3h2m-2 3h2" />
                </svg>
                <span className="sm-ledvery-card__label">Use a passkey</span>
                {remembered === method && badge}
              </button>
            )
            if (method === 'contact') return (
              <button key={method}
                type="button"
                className="sm-ledvery-card__button"
                disabled={disabled}
                aria-disabled={disabled || (pending !== null && pending !== 'contact') || undefined}
                aria-busy={pending === 'contact' || undefined}
                data-method="contact"
                onClick={() => void openContact()}
              >
                {pending === 'contact' ? spinner : <PersonIcon color={colors.text} />}
                <span className="sm-ledvery-card__label">{contactLabel}</span>
                {remembered === method && badge}
              </button>
            )
            const working = pending === method
            const off = disabled || (pending !== null && !working)
            return (
              <a
                key={method}
                className="sm-ledvery-card__button"
                href={disabled ? undefined : hrefFor(method, here)}
                role={disabled ? 'link' : undefined}
                aria-disabled={off || undefined}
                aria-busy={working || undefined}
                data-method={method}
                onClick={(event) => void choose(event, method)}
              >
                {working ? spinner : <MethodMark method={method} text={colors.text} apple={colors.apple} />}
                <span className="sm-ledvery-card__label">Continue with {LABELS[method]}</span>
                {remembered === method && badge}
              </a>
            )
          })}
        </div>
        {note !== null && note !== false && note !== '' ? <p className="sm-ledvery-card__note">{note}</p> : null}
      </>
    )
  }

  return (
    <div className={className ? `sm-ledvery-card ${className}` : 'sm-ledvery-card'} style={variables} ref={root} data-look={LEDVERY_CARD_LOOK}>
      <style>{CSS}</style>
      <div className="sm-ledvery-card__tray" role="group" aria-labelledby={notchId}>
        <div className="sm-ledvery-card__notch" id={notchId}>
          <LockIcon color={colors.muted} />
          <span className="sm-ledvery-card__secured">Secured by</span>
          <LedveryLockup />
        </div>
        {content}
      </div>
      {step === 'start' && password && shown.length > 0 && (
        <button type="button" className="sm-ledvery-card__password" ref={passwordEntry}
          disabled={disabled || pending !== null} onClick={() => openPassword(false)}>
          <span aria-hidden="true">▸</span>
          <span>Sign in with {appName ? `your ${appName}` : 'your'} password</span>
        </button>
      )}
    </div>
  )
}
