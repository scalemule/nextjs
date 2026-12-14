'use client'

import { withAdaptiveChallenge } from '../security-challenge'

import { useCallback, useMemo, useState, useEffect } from 'react'
import { ensureAnonymousId } from '@scalemule/sdk'
import type { StorageAdapter } from '@scalemule/sdk'
import { useScaleMule } from '../provider'
import { ScaleMuleApiError } from '../types'
import { reportSdkError } from '../sdk-telemetry'
import { isSessionEndedError } from '../session-errors'
import type {
  User,
  UseAuthReturn,
  RegisterRequest,
  LoginRequest,
  LoginResponse,
  AuthLoginResponse,
  CookieLoginResponse,
  CookieOAuthCallbackResponse,
  LoginResponseWithMFA,
  ApiError,
  OAuthConfig,
  OAuthStartResponse,
  OAuthCallbackRequest,
  OAuthCallbackResponse,
  LinkedAccount,
  OAuthProvider,
  MFAStatus,
  MFASetupRequest,
  MFATOTPSetupResponse,
  MFASMSSetupResponse,
  MFAVerifyRequest,
  MFAMethod,
  PhoneSendCodeRequest,
  PhoneVerifyRequest,
  PhoneLoginRequest,
  KnownAccountInfo,
} from '../types'

// Legacy custom proxies may still supply a token; shared cookie routes do not.
interface ProxyLoginData extends Partial<LoginResponse> { user: User; userId?: string; sessionToken?: string }
function cookieLoginResult(user: User): CookieLoginResponse {
  return { authenticated: true, userId: user.id, user }
}

/**
 * Authentication hook for ScaleMule
 *
 * Provides login, register, logout, OAuth, MFA, and phone authentication.
 * Automatically manages session tokens and user context.
 *
 * @example
 * ```tsx
 * function LoginPage() {
 *   const { login, startOAuth, loading, error } = useAuth()
 *
 *   // Email/password login
 *   const handleSubmit = async (e) => {
 *     e.preventDefault()
 *     const result = await login({ email, password })
 *
 *     if ('requires_mfa' in result && result.requires_mfa) {
 *       // Redirect to MFA page
 *       setMfaChallenge(result.mfa_challenge)
 *     } else {
 *       // User is logged in
 *       router.push('/dashboard')
 *     }
 *   }
 *
 *   // OAuth login
 *   const handleGoogleLogin = async () => {
 *     const { authorization_url } = await startOAuth({ provider: 'google' })
 *     window.location.href = authorization_url
 *   }
 * }
 * ```
 */
// ============================================================================
// Client-Side Privacy Helpers
// ============================================================================

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***@***.***';
  const tldDot = domain.lastIndexOf('.');
  const tld = tldDot > 0 ? domain.slice(tldDot) : '';
  const domainBase = tldDot > 0 ? domain.slice(0, tldDot) : domain;
  return `${local[0] || '*'}***@${domainBase[0] || '*'}***${tld}`;
}

function stableColorIndex(userId: string): number {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 8;
}

function applyClientPrivacy(
  entry: KnownAccountInfo,
  privacy: string | undefined
): KnownAccountInfo {
  if (!privacy || privacy === 'full') return entry;
  if (privacy === 'masked') {
    return {
      userId: entry.userId,
      email: entry.email ? maskEmail(entry.email) : undefined,
      fullName: entry.fullName ? `${entry.fullName[0].toUpperCase()}.` : undefined,
      provider: entry.provider,
      lastActiveAt: entry.lastActiveAt,
      colorIndex: stableColorIndex(entry.userId),
    };
  }
  // minimal
  return {
    userId: entry.userId,
    provider: entry.provider,
    lastActiveAt: entry.lastActiveAt,
    displayLabel: 'Account',
    colorIndex: stableColorIndex(entry.userId),
  };
}

/**
 * Read a cookie value by name from document.cookie
 */
function getCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : undefined
}

/**
 * Module-singleton localStorage adapter used to resolve the visitor's
 * anonymous ID inside `proxyFetch`. Held as a module constant so the
 * shared `ensureAnonymousId()` helper can single-flight concurrent
 * callers via its internal WeakMap (keyed on adapter identity).
 *
 * Returns `null` during SSR — proxy auth only runs in the browser, but
 * being defensive avoids surprises in server tests / hybrid frameworks.
 */
const browserStorage: StorageAdapter | null =
  typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
    ? {
        getItem: (key: string) => window.localStorage.getItem(key),
        setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
        removeItem: (key: string) => window.localStorage.removeItem(key),
      }
    : null

/**
 * The provider's client, once `useAuth` has rendered. `proxyFetch` is a
 * module function with no access to React context, so the hook leaves the
 * client here for it.
 */
let pageClient: { ensureAnonymousId?: () => Promise<string> } | null = null

/**
 * Resolve the visitor's anonymous ID for proxy-auth requests.
 *
 * Reads the canonical `scalemule_anonymous_id` (with legacy-key migration),
 * minting and dual-writing if missing. Safe to call on every proxy call:
 * the shared helper single-flights concurrent first-use against the same
 * storage adapter, and once a value is present subsequent calls just hit
 * the canonical-read path.
 */
export async function getProxyAnonymousId(): Promise<string | undefined> {
  // The provider's client holds the id the page's analytics events carry.
  // Ask it first, so the auth proxy names the same visitor whatever store
  // the app gave the provider.
  const held = pageClient
  if (held && typeof held.ensureAnonymousId === 'function') {
    try {
      return await held.ensureAnonymousId()
    } catch {
      // Fall through to the browser store.
    }
  }
  if (!browserStorage) return undefined
  try {
    return await ensureAnonymousId(browserStorage)
  } catch {
    // Storage unavailable (private mode, quota, disabled cookies). Better
    // to send the request without the header than to fail it — backend
    // tolerates missing `x-anonymous-id`, the link pipeline just can't
    // run for that single event.
    return undefined
  }
}

export interface LedverySignInStartOptions {
  /** Where the person lands after signing in (a path on this site). */
  next?: string
  /** Where `createLedverySignInRoutes` is mounted. Default `/api/auth/ledvery`. */
  basePath?: string
}

/**
 * The address that begins a Ledvery sign-in with one of the application's
 * buttons (`provider` is a key of `providers` in `createLedverySignInRoutes`).
 * It carries the visitor id, so an account made by this sign-in is credited to
 * the visit that led to it.
 */
export async function ledverySignInUrl(provider: string, options: LedverySignInStartOptions = {}): Promise<string> {
  const query = new URLSearchParams({ provider })
  if (options.next) query.set('next', options.next)
  const visitor = await getProxyAnonymousId()
  if (visitor) query.set('visitor', visitor)
  return `${(options.basePath ?? '/api/auth/ledvery').replace(/\/+$/, '')}/start?${query}`
}

/** Send the browser to Ledvery to sign in with one of the application's buttons. */
export async function startLedverySignIn(provider: string, options: LedverySignInStartOptions = {}): Promise<void> {
  window.location.assign(await ledverySignInUrl(provider, options))
}

/** What the person typed on the connect step (`?link=1` on the sign-in page). */
export interface LedveryLinkInput {
  /** The password of the account they already have in this application. */
  password: string
  /** The 6-digit code ScaleMule emailed, after a `code_required` answer. */
  emailCode?: string
  /** The `emailCodeToken` of that `code_required` answer. */
  emailCodeToken?: string
  /** An authenticator or backup code, after an `mfa_required` answer. */
  mfaCode?: string
}

export type LedveryLinkOutcome =
  /** Connected and signed in: load `next` in full. */
  | { status: 'signed_in'; next: string }
  /** ScaleMule emailed a code: ask for it and send again with `emailCodeToken`. */
  | { status: 'code_required'; emailCodeToken: string }
  /** The account has a second step: ask for its code and send again. */
  | { status: 'mfa_required' }
  /** Wrong password or code. */
  | { status: 'refused' }
  /** The connect step ended: start the sign-in again. */
  | { status: 'expired' }
  /** Someone signed in here in another tab: load the page again. */
  | { status: 'account_changed' }
  /** Too many tries: wait before trying again. */
  | { status: 'rate_limited' }
  /** ScaleMule or the network could not be reached. */
  | { status: 'unavailable' }

/**
 * Finish the connect step of a Ledvery sign-in: the person proves the account
 * they already have here is theirs, and from then on signs in through Ledvery.
 * Never throws; the answer says what to show.
 */
export async function connectLedveryAccount(
  input: LedveryLinkInput,
  options: Pick<LedverySignInStartOptions, 'basePath'> = {}
): Promise<LedveryLinkOutcome> {
  const basePath = (options.basePath ?? '/api/auth/ledvery').replace(/\/+$/, '')
  let response: Response
  try {
    response = await fetch(basePath + '/link', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        password: input.password,
        mfa_code: input.mfaCode || undefined,
        challenge_code: input.emailCode || undefined,
        challenge_token: input.emailCodeToken || undefined,
      }),
    })
  } catch {
    return { status: 'unavailable' }
  }
  const answer = (await response.json().catch(() => ({}))) as {
    success?: boolean
    code?: string
    challenge_token?: string
    data?: { next?: string }
    error?: { code?: string }
  }
  if (response.ok && answer.success !== false && typeof answer.data?.next === 'string') {
    return { status: 'signed_in', next: answer.data.next }
  }
  const code = answer.code ?? answer.error?.code
  if (code === 'LOGIN_CHALLENGE_REQUIRED' && typeof answer.challenge_token === 'string') {
    return { status: 'code_required', emailCodeToken: answer.challenge_token }
  }
  if (code === 'MFA_REQUIRED') return { status: 'mfa_required' }
  if (code === 'LINK_EXPIRED') return { status: 'expired' }
  if (code === 'ACCOUNT_CHANGED') return { status: 'account_changed' }
  if (response.status === 429) return { status: 'rate_limited' }
  if (code === 'UNAVAILABLE' || response.status >= 500) return { status: 'unavailable' }
  return { status: 'refused' }
}

/**
 * Helper to make a fetch call to the auth proxy and parse the response.
 * Returns the parsed response in { success, data, error } format.
 *
 * Automatically includes CSRF token (double-submit cookie pattern):
 * reads the sm_csrf cookie and sends it as the x-csrf-token header.
 */
export async function proxyFetch<T>(
  proxyUrl: string,
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<{ success: boolean; data?: T; error?: ScaleMuleApiError }> {
  const method = options.method || 'POST'
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }

  if (options.body) {
    headers['Content-Type'] = 'application/json'
  }

  // Include CSRF token on state-changing requests (double-submit cookie pattern)
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrfToken = getCookie('sm_csrf')
    if (csrfToken) {
      headers['x-csrf-token'] = csrfToken
    }
  }

  // Forward the visitor's anonymous-ID to the Next.js auth-proxy route. The
  // server side (`server/context.ts::extractClientContext`) reads this header
  // from the incoming request and re-emits it on the server-to-gateway call
  // via `buildClientContextHeaders`, so the backend sees the same visitor
  // identity for both direct-mode and proxy-mode customer apps.
  const anonymousId = await getProxyAnonymousId()
  if (anonymousId) {
    headers['x-anonymous-id'] = anonymousId
  }

  const response = await fetch(`${proxyUrl}/${path}`, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    credentials: 'include', // Include cookies for session management
  })

  const data = await response.json()

  // Coerce the server's plain `{code, message}` error object into a
  // real Error subclass so callers' `throw err` always throws an
  // `instanceof Error` value with a usable stack trace. This is what
  // makes `err instanceof Error` checks in client apps work — without
  // it the original message gets dropped behind a fallback string
  // ("Could not resend code", "Something went wrong", etc.).
  if (data && data.error && !(data.error instanceof ScaleMuleApiError)) {
    data.error = new ScaleMuleApiError(data.error as ApiError, response.status)
  }

  // Ship every auth-proxy failure to the host app's telemetry endpoint
  // so caught-and-displayed errors show up alongside uncaught crashes.
  // No-op when telemetryEndpoint isn't configured.
  if (data && data.success === false && data.error) {
    reportSdkError({
      code: data.error.code,
      message: data.error.message,
      status: response.status,
      op: path,
      path: `${proxyUrl}/${path}`,
      field: data.error.field,
    })
  }

  return data
}

export function useAuth(): UseAuthReturn {
  const { client, user, setUser, initializing, error, setError, authProxyUrl, enableAccountSwitcher, accountSwitcherPrivacy, requestSecurityCode } = useScaleMule()
  pageClient = client

  // ============================================================================
  // Basic Auth Methods
  // ============================================================================

  /**
   * Register a new user
   */
  const register = useCallback(
    async (data: RegisterRequest): Promise<User> => {
      setError(null)

      if (authProxyUrl) {
        const response = await proxyFetch<{ user: User; message: string; authenticated?: boolean; sessionToken?: string; userId?: string }>(
          authProxyUrl, 'register', { body: data }
        )

        if (!response.success || !response.data) {
          const err = response.error || {
            code: 'REGISTER_FAILED',
            message: 'Registration failed',
          }
          setError(err)
          throw err
        }

        // Set session token on client if auto-login succeeded
        if (response.data.sessionToken) {
          await client.setSession(response.data.sessionToken, response.data.userId || response.data.user?.id || '')
        }

        // Hydrate user in context so route guards see isAuthenticated immediately
        if (response.data.user && response.data.authenticated !== false) {
          setUser(response.data.user)
        }

        return response.data.user
      }

      try {
        return await client.post<User>('/v1/auth/register', data)
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }
    },
    [client, setUser, setError, authProxyUrl]
  )

  /**
   * Login with email and password
   * May return MFA challenge if user has MFA enabled
   */
  const login = useCallback(
    async (data: LoginRequest): Promise<AuthLoginResponse | LoginResponseWithMFA> => {
      setError(null)

      if (authProxyUrl) {
        // Proxy mode: session managed by httpOnly cookies
        const response = await withAdaptiveChallenge(async (proof) => {
          const result = await proxyFetch<ProxyLoginData | LoginResponseWithMFA>(
            authProxyUrl, 'login', { body: { ...data, ...proof } }
          )
          if (!result.success || !result.data) {
            throw result.error || { code: 'LOGIN_FAILED', message: 'Login failed' }
          }
          return { ...result, data: result.data }
        }, requestSecurityCode, {
          send: async (pending_token, method) => {
            const result = await proxyFetch(authProxyUrl, 'mfa/send-code', { body: { pending_token, method } })
            if (!result.success) throw result.error
            return result
          },
          verify: async (pending_token, code, method) => {
            const result = await proxyFetch<ProxyLoginData>(authProxyUrl, 'mfa/verify', { body: { pending_token, code, method } })
            if (!result.success || !result.data) throw result.error
            return { ...result, data: result.data }
          },
        }).catch((err) => {
          setError(err as ApiError)
          throw err
        })


        // Check if MFA is required
        if ('requires_mfa' in response.data && (response.data as LoginResponseWithMFA).requires_mfa) {
          return response.data as LoginResponseWithMFA
        }

        // Proxy sets cookies. Extract user and session token from response.
        const loginData = response.data as ProxyLoginData
        const responseUser = 'user' in loginData ? loginData.user : null

        if (!responseUser) throw new ScaleMuleApiError({ code: 'LOGIN_FAILED', message: 'Sign-in did not return a user' })
        setUser(responseUser)

        if (client.usesCookieSession()) {
          client.setCookieSession(responseUser.id)
          return cookieLoginResult(responseUser)
        }
        const sessionToken = loginData.sessionToken || loginData.session_token
        if (!sessionToken) throw new ScaleMuleApiError({ code: 'LOGIN_FAILED', message: 'Sign-in did not return a session' })
        await client.setSession(sessionToken, loginData.userId || responseUser.id)
        return { ...loginData, session_token: sessionToken }
      }

      let loginResult: LoginResponse | LoginResponseWithMFA
      try {
        loginResult = await withAdaptiveChallenge((proof) => client.post<LoginResponse | LoginResponseWithMFA>('/v1/auth/login', { ...data, ...proof }), requestSecurityCode, {
          send: (pending_token, method) => client.post('/v1/auth/mfa/send-code', { pending_token, method }),
          verify: (pending_token, code, method) => client.post<LoginResponse>('/v1/auth/mfa/verify', { pending_token, code, method }),
        })
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }

      // Check if MFA is required
      if ('requires_mfa' in loginResult && loginResult.requires_mfa) {
        // Return MFA challenge, don't set session yet
        return loginResult as LoginResponseWithMFA
      }

      // Normal login - set session
      const loginData = loginResult as LoginResponse
      await client.setSession(loginData.session_token, loginData.user.id)
      setUser(loginData.user)

      return loginData
    },
    [client, setUser, setError, authProxyUrl, requestSecurityCode]
  )

  /**
   * Logout current user
   */
  const logout = useCallback(async (): Promise<void> => {
    setError(null)

    if (authProxyUrl) {
      try {
        await proxyFetch(authProxyUrl, 'logout')
      } catch {
        // Ignore errors - we're logging out anyway
      }
      await client.clearSession()
      setUser(null)
      return
    }

    const sessionToken = client.getSessionToken()

    if (sessionToken) {
      try {
        await client.post('/v1/auth/logout', { session_token: sessionToken })
      } catch {
        // Ignore errors - we're logging out anyway
      }
    }

    await client.clearSession()
    setUser(null)
  }, [client, setUser, setError, authProxyUrl])

  /**
   * Request password reset email
   */
  const forgotPassword = useCallback(
    async (email: string): Promise<void> => {
      setError(null)

      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, 'forgot-password', { body: { email } })
        if (!response.success) {
          const err = response.error || {
            code: 'FORGOT_PASSWORD_FAILED',
            message: 'Failed to send password reset email',
          }
          setError(err)
          throw err
        }
      } else {
        try {
          await client.post('/v1/auth/forgot-password', { email })
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err)
          }
          throw err
        }
      }
    },
    [client, setError, authProxyUrl]
  )

  /**
   * Reset password with token from email
   */
  const resetPassword = useCallback(
    async (token: string, newPassword: string): Promise<void> => {
      setError(null)

      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, 'reset-password', { body: { token, new_password: newPassword } })
        if (!response.success) {
          const err = response.error || {
            code: 'RESET_PASSWORD_FAILED',
            message: 'Failed to reset password',
          }
          setError(err)
          throw err
        }
      } else {
        try {
          await client.post('/v1/auth/reset-password', { token, new_password: newPassword })
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err)
          }
          throw err
        }
      }
      await client.clearSession()
      setUser(null)
      // Remove the spent bearer token from the address bar and browser history.
      if (typeof window !== 'undefined') {
        const current = new URL(window.location.href)
        if (current.searchParams.get('token') === token) {
          current.searchParams.delete('token')
          window.history.replaceState(window.history.state, '', current.toString())
        }
      }
    },
    [client, setUser, setError, authProxyUrl]
  )

  /**
   * Verify email with a link token or a 6-digit code. Pass the address the
   * code was sent to: ScaleMule then matches the code only against that
   * account (code-only verification has a tight per-app attempt budget).
   */
  const verifyEmail = useCallback(
    async (token: string, email?: string): Promise<void> => {
      setError(null)
      const body = email ? { token, email } : { token }

      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, 'verify-email', { body })
        if (!response.success) {
          const err = response.error || {
            code: 'VERIFY_EMAIL_FAILED',
            message: 'Failed to verify email',
          }
          setError(err)
          throw err
        }
      } else {
        try {
          const result = await client.post<{
            verified?: boolean;
            session_token?: string;
            user?: User;
          }>('/v1/auth/verify-email', body)
          if (result?.session_token && result?.user) {
            await client.setSession(result.session_token, result.user.id)
            setUser(result.user)
          }
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err)
          }
          throw err
        }
      }

      // Always hydrate user after successful verification (regardless of prior auth state).
      // This ensures isAuthenticated becomes true for both:
      // - Logged-in users verifying from banner (user was already set)
      // - Logged-out users recovering via EMAIL_NOT_VERIFIED (user was null)
      if (authProxyUrl) {
        const userResponse = await proxyFetch<{ user: User; sessionToken?: string; userId?: string }>(
          authProxyUrl, 'me', { method: 'GET' }
        )
        if (userResponse.success && userResponse.data?.user) {
          setUser(userResponse.data.user)
          if (userResponse.data.sessionToken) {
            await client.setSession(userResponse.data.sessionToken, userResponse.data.userId || userResponse.data.user.id)
          }
        }
      } else {
        try {
          const userData = await client.get<User>('/v1/auth/me')
          setUser(userData)
        } catch {
          // Ignore refresh errors
        }
      }
    },
    [client, setUser, setError, authProxyUrl]
  )

  /**
   * Resend email verification
   * @param email - Optional email address for unauthenticated resend (e.g., after EMAIL_NOT_VERIFIED login error)
   */
  const resendVerification = useCallback(async (email?: string): Promise<void> => {
    setError(null)

    if (authProxyUrl) {
      const body = email ? { email } : user ? {} : undefined
      const response = await proxyFetch(authProxyUrl, 'resend-verification', { body })
      if (!response.success) {
        const err = response.error || {
          code: 'RESEND_FAILED',
          message: 'Failed to resend verification email',
        }
        setError(err)
        throw err
      }
    } else {
      if (!user && !email) {
        const err: ApiError = {
          code: 'NOT_AUTHENTICATED',
          message: 'Must be logged in or provide email to resend verification',
        }
        throw err
      }
      try {
        if (email && !user) {
          await client.post('/v1/auth/resend-verification', { email })
        } else {
          await client.post('/v1/auth/resend-verification')
        }
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }
    }
  }, [client, user, setError, authProxyUrl])

  /**
   * Refresh session token
   */
  const refreshSession = useCallback(async (): Promise<void> => {
    setError(null)

    if (authProxyUrl) {
      // Cookie mode keeps rotation server-side; explicit bearer mode adopts it.
      const response = await proxyFetch<{ user?: User | null; message: string; sessionToken?: string; userId?: string }>(
        authProxyUrl, 'refresh'
      )

      if (!response.success) {
        const err = response.error || {
          code: 'REFRESH_FAILED',
          message: 'Session refresh failed',
        }
        // Sign out only when the session itself is gone; a transient failure
        // keeps the user signed in.
        if (isSessionEndedError(err)) {
          setUser(null)
        }
        setError(err)
        throw err
      }

      if (!client.usesCookieSession() && response.data?.sessionToken && response.data.userId) {
        await client.setSession(response.data.sessionToken, response.data.userId)
      }
      if (response.data?.user) {
        setUser(response.data.user)
      }
      return
    }

    const sessionToken = client.getSessionToken()

    if (!sessionToken) {
      const err: ApiError = {
        code: 'NO_SESSION',
        message: 'No active session to refresh',
      }
      setError(err)
      throw err
    }

    try {
      const refreshData = await client.post<{ session_token: string; expires_at: string }>(
        '/v1/auth/refresh',
        { session_token: sessionToken }
      )

      const userId = client.getUserId()
      if (userId) {
        await client.setSession(refreshData.session_token, userId)
      }
    } catch (err) {
      if (isSessionEndedError(err)) {
        await client.clearSession()
        setUser(null)
      }

      if (err instanceof ScaleMuleApiError) {
        setError(err)
      }
      throw err
    }
  }, [client, setUser, setError, authProxyUrl])

  // ============================================================================
  // OAuth Methods
  // ============================================================================

  /**
   * Start OAuth flow for a provider
   * Returns URL to redirect user to
   *
   * SECURITY NOTE: For production apps, use server-side OAuth routes with
   * setOAuthState/validateOAuthState from '@scalemule/nextjs/server' instead.
   * This ensures OAuth state is stored in httpOnly cookies, preventing XSS attacks.
   *
   * @example Server-side approach (recommended):
   * ```typescript
   * // app/api/auth/oauth/start/route.ts
   * import { setOAuthState } from '@scalemule/nextjs/server'
   *
   * export async function POST(request: NextRequest) {
   *   const result = await sm.auth.startOAuth({ provider: 'google', ... })
   *   return setOAuthState(NextResponse.json(result), result.state)
   * }
   * ```
   */
  const startOAuth = useCallback(
    async (config: OAuthConfig): Promise<OAuthStartResponse> => {
      setError(null)

      let oauthData: OAuthStartResponse
      try {
        oauthData = await client.post<OAuthStartResponse>('/v1/auth/oauth/start', {
          provider: config.provider,
          redirect_url: config.redirectUrl,
          scopes: config.scopes,
          state: config.state,
        })
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }

      // Store state for verification after redirect
      // NOTE: For better security, use server-side routes with httpOnly cookies
      // See setOAuthState/validateOAuthState from '@scalemule/nextjs/server'
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('scalemule_oauth_state', oauthData.state)
      }

      return oauthData
    },
    [client, setError]
  )

  /**
   * Complete OAuth flow after redirect
   *
   * SECURITY NOTE: For production apps, use server-side OAuth callback routes with
   * validateOAuthState/clearOAuthState from '@scalemule/nextjs/server' instead.
   *
   * @example Server-side approach (recommended):
   * ```typescript
   * // app/api/auth/oauth/callback/route.ts
   * import { validateOAuthState, clearOAuthState } from '@scalemule/nextjs/server'
   *
   * export async function GET(request: NextRequest) {
   *   const state = request.nextUrl.searchParams.get('state')
   *   const error = validateOAuthState(request, state)
   *   if (error) return NextResponse.json({ error }, { status: 403 })
   *   // ... complete OAuth flow
   *   return clearOAuthState(response)
   * }
   * ```
   */
  const completeOAuth = useCallback(
    async (request: OAuthCallbackRequest): Promise<OAuthCallbackResponse | CookieOAuthCallbackResponse> => {
      setError(null)

      // Verify state matches what we stored
      // NOTE: For better security, use server-side routes with httpOnly cookies
      if (typeof sessionStorage !== 'undefined') {
        const storedState = sessionStorage.getItem('scalemule_oauth_state')
        if (storedState && storedState !== request.state) {
          const err: ApiError = {
            code: 'OAUTH_STATE_MISMATCH',
            message: 'OAuth state mismatch - possible CSRF attack',
          }
          setError(err)
          throw err
        }
        sessionStorage.removeItem('scalemule_oauth_state')
      }

      let callbackData: OAuthCallbackResponse | CookieOAuthCallbackResponse
      try {
        callbackData = await client.post<OAuthCallbackResponse | CookieOAuthCallbackResponse>('/v1/auth/oauth/callback', request)
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }

      // Set session
      if (client.usesCookieSession()) client.setCookieSession(callbackData.user.id)
      else if ('session_token' in callbackData) await client.setSession(callbackData.session_token, callbackData.user.id)
      setUser(callbackData.user)

      return callbackData
    },
    [client, setUser, setError]
  )

  /**
   * Get list of linked OAuth accounts
   */
  const getLinkedAccounts = useCallback(async (): Promise<LinkedAccount[]> => {
    setError(null)

    try {
      const data = await client.get<{ providers: LinkedAccount[] }>('/v1/auth/oauth/providers')
      return data.providers
    } catch (err) {
      if (err instanceof ScaleMuleApiError) {
        setError(err)
      }
      throw err
    }
  }, [client, setError])

  /**
   * Link a new OAuth account (user must be logged in).
   *
   * **Currently non-functional.** The upstream platform endpoint
   * `POST /oauth/{provider}/link` is a stub
   * (ms/scalemule-auth/src/handlers/oauth.rs::link) that returns an
   * error regardless of payload, AND its expected request shape
   * (`{ session_token }`) does not match the OAuthConfig shape this
   * hook is built around. Fixing both ends is its own track. Until
   * then this method throws a clear NOT_IMPLEMENTED error so consumer
   * apps surface an actionable message instead of a confusing
   * 404 / 422 / stub error.
   */
  const linkAccount = useCallback(
    async (_config: OAuthConfig): Promise<OAuthStartResponse> => {
      setError(null)

      if (!user) {
        const err: ApiError = {
          code: 'NOT_AUTHENTICATED',
          message: 'Must be logged in to link accounts',
        }
        setError(err)
        throw err
      }

      const err: ApiError = {
        code: 'NOT_IMPLEMENTED',
        message:
          'OAuth account linking from a logged-in session is not yet supported. ' +
          'Use the standard OAuth sign-in flow instead.',
      }
      setError(err)
      throw err
    },
    [user, setError]
  )

  /**
   * Unlink an OAuth account
   */
  const unlinkAccount = useCallback(
    async (provider: OAuthProvider): Promise<void> => {
      setError(null)

      try {
        await client.delete(`/v1/auth/oauth/providers/${encodeURIComponent(provider)}`)
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }
    },
    [client, setError]
  )

  // ============================================================================
  // MFA Methods
  // ============================================================================

  /**
   * Get current MFA status
   */
  const getMFAStatus = useCallback(async (): Promise<MFAStatus> => {
    setError(null)

    try {
      return await client.get<MFAStatus>('/v1/auth/mfa/status')
    } catch (err) {
      if (err instanceof ScaleMuleApiError) {
        setError(err)
      }
      throw err
    }
  }, [client, setError])

  /**
   * Start MFA setup for a method
   */
  const setupMFA = useCallback(
    async (request: MFASetupRequest): Promise<MFATOTPSetupResponse | MFASMSSetupResponse> => {
      setError(null)

      try {
        return await client.post<MFATOTPSetupResponse | MFASMSSetupResponse>(
          '/v1/auth/mfa/setup',
          request
        )
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }
    },
    [client, setError]
  )

  /**
   * Verify and enable MFA
   */
  const verifyMFA = useCallback(
    async (request: MFAVerifyRequest): Promise<void> => {
      setError(null)

      try {
        await client.post('/v1/auth/mfa/verify', request)
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }
    },
    [client, setError]
  )

  /**
   * Complete MFA challenge during login
   */
  const completeMFAChallenge = useCallback(
    async (challengeToken: string, code: string, method: MFAMethod): Promise<AuthLoginResponse> => {
      setError(null)

      let mfaResult: LoginResponse
      try {
        if (authProxyUrl) {
          const result = await proxyFetch<ProxyLoginData>(authProxyUrl, 'mfa/verify', { body: { pending_token: challengeToken, code, method } })
          if (!result.success || !result.data) throw result.error
          const sessionToken = result.data.sessionToken || result.data.session_token
          if (client.usesCookieSession() && result.data.user) {
            client.setCookieSession(result.data.user.id)
            setUser(result.data.user)
            return cookieLoginResult(result.data.user)
          }
          if (!sessionToken) throw new ScaleMuleApiError({ code: 'MFA_FAILED', message: 'Sign-in did not return a session' })
          await client.setSession(sessionToken, result.data.user.id)
          setUser(result.data.user)
          return { ...result.data, session_token: sessionToken }
        } else {
          mfaResult = await client.post<LoginResponse>('/v1/auth/mfa/verify', { pending_token: challengeToken, code, method })
        }
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }

      // Set session after successful MFA
      await client.setSession(mfaResult.session_token, mfaResult.user.id)
      setUser(mfaResult.user)

      return mfaResult
    },
    [client, setUser, setError, authProxyUrl]
  )

  /**
   * Disable MFA (requires password)
   */
  const disableMFA = useCallback(
    async (password: string): Promise<void> => {
      setError(null)

      try {
        await client.post('/v1/auth/mfa/disable', { password })
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }
    },
    [client, setError]
  )

  /**
   * Regenerate backup codes
   */
  const regenerateBackupCodes = useCallback(
    async (password: string): Promise<string[]> => {
      setError(null)

      try {
        const data = await client.post<{ backup_codes: string[] }>('/v1/auth/mfa/backup-codes', {
          password,
        })
        return data.backup_codes
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }
    },
    [client, setError]
  )

  // ============================================================================
  // Phone Auth Methods
  // ============================================================================

  /**
   * Send verification code to phone
   */
  const sendPhoneCode = useCallback(
    async (request: PhoneSendCodeRequest): Promise<void> => {
      setError(null)

      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, 'phone/send-code', { body: request })
        if (!response.success) {
          const err = response.error || {
            code: 'SEND_CODE_FAILED',
            message: 'Failed to send verification code',
          }
          setError(err)
          throw err
        }
      } else {
        try {
          await client.post('/v1/auth/phone/send-code', request)
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err)
          }
          throw err
        }
      }
    },
    [client, setError, authProxyUrl]
  )

  /**
   * Verify phone number
   */
  const verifyPhone = useCallback(
    async (request: PhoneVerifyRequest): Promise<void> => {
      setError(null)

      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, 'phone/verify', { body: request })
        if (!response.success) {
          const err = response.error || {
            code: 'VERIFY_PHONE_FAILED',
            message: 'Failed to verify phone number',
          }
          setError(err)
          throw err
        }
      } else {
        try {
          await client.post('/v1/auth/phone/verify', request)
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err)
          }
          throw err
        }
      }

      // Refresh user to get updated phone_verified status
      if (user) {
        if (authProxyUrl) {
          const userResponse = await proxyFetch<{ user: User }>(authProxyUrl, 'me', { method: 'GET' })
          if (userResponse.success && userResponse.data?.user) {
            setUser(userResponse.data.user)
          }
        } else {
          try {
            const userData = await client.get<User>('/v1/auth/me')
            setUser(userData)
          } catch {
            // Ignore refresh errors
          }
        }
      }
    },
    [client, user, setUser, setError, authProxyUrl]
  )

  /**
   * Login with phone number
   */
  const loginWithPhone = useCallback(
    async (request: PhoneLoginRequest): Promise<AuthLoginResponse> => {
      setError(null)

      if (authProxyUrl) {
        const response = await proxyFetch<ProxyLoginData>(
          authProxyUrl, 'phone/login', { body: request }
        )

        if (!response.success || !response.data) {
          const err = response.error || {
            code: 'PHONE_LOGIN_FAILED',
            message: 'Failed to login with phone',
          }
          setError(err)
          throw err
        }

        const loginData = response.data as ProxyLoginData
        const responseUser = 'user' in loginData ? loginData.user : null
        if (!responseUser) throw new ScaleMuleApiError({ code: 'LOGIN_FAILED', message: 'Sign-in did not return a user' })
        setUser(responseUser)

        if (client.usesCookieSession()) {
          client.setCookieSession(responseUser.id)
          return cookieLoginResult(responseUser)
        }
        const sessionToken = loginData.sessionToken || loginData.session_token
        if (!sessionToken) throw new ScaleMuleApiError({ code: 'LOGIN_FAILED', message: 'Sign-in did not return a session' })
        await client.setSession(sessionToken, loginData.userId || responseUser.id)
        return { ...loginData, session_token: sessionToken }
      }

      let phoneLoginData: LoginResponse
      try {
        phoneLoginData = await client.post<LoginResponse>('/v1/auth/phone/login', request)
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err)
        }
        throw err
      }

      await client.setSession(phoneLoginData.session_token, phoneLoginData.user.id)
      setUser(phoneLoginData.user)

      return phoneLoginData
    },
    [client, setUser, setError, authProxyUrl]
  )

  // ============================================================================
  // Account Switcher
  // ============================================================================

  /**
   * Read known accounts from the sm_known_accounts cookie.
   * This cookie is NOT httpOnly, so it's readable from client JS.
   */
  const readKnownAccountsCookie = useCallback((): KnownAccountInfo[] => {
    if (!enableAccountSwitcher) return []
    if (typeof document === 'undefined') return []
    const match = document.cookie.match(/(?:^|; )sm_known_accounts=([^;]*)/)
    if (!match) return []
    try {
      const decoded = decodeURIComponent(match[1])
      const accounts = JSON.parse(decoded) as Record<string, KnownAccountInfo>
      let entries = Object.values(accounts)
      if (accountSwitcherPrivacy && accountSwitcherPrivacy !== 'full') {
        entries = entries.map(e => applyClientPrivacy(e, accountSwitcherPrivacy))
      }
      return entries
    } catch {
      return []
    }
  }, [enableAccountSwitcher, accountSwitcherPrivacy])

  const [knownAccounts, setKnownAccounts] = useState<KnownAccountInfo[]>([])

  // Load known accounts on mount and refresh after user changes (login adds new accounts)
  useEffect(() => {
    setKnownAccounts(readKnownAccountsCookie())
  }, [readKnownAccountsCookie, user])

  const switchAccount = useCallback(
    async (userId: string): Promise<KnownAccountInfo | null> => {
      const target = knownAccounts.find(a => a.userId === userId) || null
      if (!target) return null

      // Log out current session — session cookie cleared, known accounts cookie preserved
      if (authProxyUrl) {
        await proxyFetch(authProxyUrl, 'switch-account')
        await client.clearSession()
      } else {
        const sessionToken = client.getSessionToken()
        if (sessionToken) {
          try {
            await client.post('/v1/auth/logout', { session_token: sessionToken })
          } catch {
            // Ignore — clearing local state regardless
          }
        }
        await client.clearSession()
      }

      setUser(null)
      return target
    },
    [client, setUser, knownAccounts, authProxyUrl]
  )

  const removeKnownAccount = useCallback(
    async (userId: string) => {
      if (authProxyUrl) {
        await proxyFetch(authProxyUrl, 'forget-account', { body: { user_id: userId } })
      } else {
        // Direct mode: remove from localStorage cookie manually
        // (In direct mode the known accounts are in the core SDK storage)
        // The core SDK client handles this if enableAccountSwitcher is on
      }
      setKnownAccounts(prev => prev.filter(a => a.userId !== userId))
    },
    [authProxyUrl]
  )

  const clearKnownAccounts = useCallback(async () => {
    if (authProxyUrl) {
      await proxyFetch(authProxyUrl, 'forget-all-accounts')
    }
    setKnownAccounts([])
  }, [authProxyUrl])

  // ============================================================================
  // Return Hook Value
  // ============================================================================

  return useMemo(
    () => ({
      user,
      loading: initializing,
      isAuthenticated: !!user,
      error,
      // Basic auth
      register,
      login,
      logout,
      forgotPassword,
      resetPassword,
      verifyEmail,
      resendVerification,
      refreshSession,
      // OAuth
      startOAuth,
      completeOAuth,
      getLinkedAccounts,
      linkAccount,
      unlinkAccount,
      // MFA
      getMFAStatus,
      setupMFA,
      verifyMFA,
      completeMFAChallenge,
      disableMFA,
      regenerateBackupCodes,
      // Phone auth
      sendPhoneCode,
      verifyPhone,
      loginWithPhone,
      // Account switcher
      knownAccounts,
      switchAccount,
      removeKnownAccount,
      clearKnownAccounts,
    }),
    [
      user,
      initializing,
      error,
      register,
      login,
      logout,
      forgotPassword,
      resetPassword,
      verifyEmail,
      resendVerification,
      refreshSession,
      startOAuth,
      completeOAuth,
      getLinkedAccounts,
      linkAccount,
      unlinkAccount,
      getMFAStatus,
      setupMFA,
      verifyMFA,
      completeMFAChallenge,
      disableMFA,
      regenerateBackupCodes,
      sendPhoneCode,
      verifyPhone,
      loginWithPhone,
      knownAccounts,
      switchAccount,
      removeKnownAccount,
      clearKnownAccounts,
    ]
  )
}
