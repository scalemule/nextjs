/**
 * Ready-Made API Route Handlers
 *
 * Drop-in route handlers for Next.js App Router.
 * Just import and re-export - no custom code needed.
 *
 * @example
 * ```ts
 * // app/api/auth/[...scalemule]/route.ts
 * import { createAuthRoutes } from '@scalemule/nextjs/server'
 *
 * const handlers = createAuthRoutes()
 * export const { GET, POST, DELETE } = handlers
 * ```
 */

import { type NextRequest } from 'next/server'
import { ScaleMuleApiError, type ClientContext } from '../types'
import { createServerClient, type ServerConfig } from './client'
import { extractClientContext, buildFlagContext, type ClientContextOptions } from './context'
import {
  withSession,
  withRefreshedSession,
  clearSession,
  clearSessionWithError,
  getSession,
  requireSession,
  appendKnownAccountCookie,
  removeKnownAccountFromCookie,
  clearKnownAccountsCookie,
  getKnownAccountsCookieRaw,
  getKnownAccountsFromRequest,
  normalizeKnownAccountsCookie,
  type SessionCookieOptions,
} from './cookies'
import { validateCSRFToken } from './csrf'
import { browserProxy, isSameOriginRequest, resolveBrowserServices } from './browser-proxy'
import { accountExport } from './account-export'
import { isSessionEndedError } from '../session-errors'

// ============================================================================
// Types
// ============================================================================

export interface AuthRoutesConfig {
  /** Fixed server-controlled audience used for OAuth-to-iframe session transfer. */
  handoffAudience?: string
  /** Network boundary used to attest the browser IP on server-side auth calls. */
  clientContext?: ClientContextOptions
  /** Publishable key for the cookie-authenticated browser data proxy. */
  publishableKey?: string
  /** Public gateway used by the browser SDK, including WebSocket tickets. */
  browserGatewayUrl?: string
  /**
   * Extra gateway services this application's own browser may reach through
   * `<authProxyUrl>/client`, by the name after `/v1/` (for example
   * `['agent-projects', 'workspaces', 'agents']`). Default: none. Name only
   * what your pages call. A refused name (`auth`, `admin`, `internal`, ...) or
   * a malformed one throws when the routes are created.
   */
  browserServices?: readonly string[]
  /** Explicit compatibility escape hatch. Cookie mode never returns session tokens. */
  sessionMode?: 'cookie' | 'bearer'
  /** Server client config (optional if using env vars) */
  client?: Partial<ServerConfig>
  /** Cookie options */
  cookies?: SessionCookieOptions
  /** Enable CSRF validation on state-changing requests (POST/DELETE/PATCH) */
  csrf?: boolean
  /**
   * Enable the account switcher — remembers which accounts have logged in on
   * this device (metadata only, no tokens). Switching requires re-authentication.
   * Adds routes: switch-account, forget-account, forget-all-accounts, known-accounts.
   */
  enableAccountSwitcher?: boolean
  /**
   * Privacy level for account switcher display metadata.
   * - 'full': Store email, name, avatar as-is (default)
   * - 'masked': Mask email, truncate name to initial
   * - 'minimal': No PII — just a colored "Account" label
   */
  accountSwitcherPrivacy?: 'full' | 'masked' | 'minimal'
  /** Callbacks */
  onLogin?: (user: { id: string; email: string }) => void | Promise<void>
  onLogout?: () => void | Promise<void>
  onRegister?: (user: { id: string; email: string }) => void | Promise<void>
}

type RouteHandler = (
  request: Request,
  context: { params: Promise<{ scalemule?: string[] }> }
) => Promise<Response>

// ============================================================================
// Error Response Helper
// ============================================================================

function errorResponse(code: string, message: string, status: number): Response {
  return new Response(
    JSON.stringify({ success: false, error: { code, message } }),
    { status, headers: { 'Content-Type': 'application/json' } }
  )
}

// Only propagate policy decisions made before any account lookup. Never
// return provider text, user details or internal trust information.
function recoveryPolicyError(error: unknown): Response | undefined {
  if (!(error instanceof ScaleMuleApiError)) return
  if (error.code === 'TRUST_SCORE_TOO_LOW') {
    return errorResponse('RECOVERY_RESTRICTED', 'Unable to verify this request. Please try again later.', 403)
  }
  if (error.status === 429 || error.code === 'RATE_LIMITED') {
    return errorResponse('RATE_LIMITED', 'Too many attempts. Please try again later.', 429)
  }
}

function successResponse<T>(data: T, status = 200): Response {
  return new Response(
    JSON.stringify({ success: true, data }),
    { status, headers: { 'Content-Type': 'application/json' } }
  )
}

// ============================================================================
// Route Factory
// ============================================================================

/**
 * Create authentication API route handlers
 *
 * Creates handlers for all auth operations that can be mounted at a catch-all route.
 *
 * @example
 * ```ts
 * // app/api/auth/[...scalemule]/route.ts
 * import { createAuthRoutes } from '@scalemule/nextjs/server'
 *
 * const handlers = createAuthRoutes({
 *   cookies: { domain: '.yourdomain.com' },
 *   onLogin: (user) => console.log('User logged in:', user.email),
 * })
 *
 * export const { GET, POST, DELETE } = handlers
 * ```
 *
 * This creates the following endpoints:
 * - POST /api/auth/register - Register new user
 * - POST /api/auth/login - Login
 * - POST /api/auth/logout - Logout
 * - GET  /api/auth/me - Get current user
 * - POST /api/auth/forgot-password - Request password reset
 * - POST /api/auth/reset-password - Reset password with token
 * - POST /api/auth/verify-email - Verify email
 */
export function createAuthRoutes(config: AuthRoutesConfig = {}): {
  GET: RouteHandler
  POST: RouteHandler
  DELETE: RouteHandler
  PATCH: RouteHandler
  PUT: RouteHandler
} {
  // Report a bad list when the route file loads (build or start-up), not on a
  // visitor's first request.
  resolveBrowserServices(config.browserServices)
  const sm = createServerClient(config.client)
  const cookieOptions = config.cookies || {}
  const sessionData = (user: { id: string }, token: string) => ({
    user, userId: user.id, authenticated: true,
    ...(config.sessionMode === 'bearer' ? { sessionToken: token } : {}),
  })

  // POST handler for most auth operations
  const POST: RouteHandler = async (request, context) => {
    // CSRF validation on state-changing requests
    if (config.csrf) {
      const csrfError = validateCSRFToken(request as NextRequest)
      if (csrfError) {
        return errorResponse('CSRF_ERROR', 'CSRF validation failed', 403)
      }
    }

    const params = await context?.params
    const path = params?.scalemule?.join('/') || ''

    try {
      const body = await request.json().catch(() => ({}))

      // Extract real client IP/UA for trust scoring — without this, the gateway
      // sees the server IP and failed logins from one user penalize all users.
      const clientContext = extractClientContext(request as unknown as { headers: { get(name: string): string | null } }, config.clientContext)

      switch (path) {
        // ==================== Register ====================
        case 'register': {
          const { email, password, full_name, username, phone, publication_code, website, company, hp_field, invitation_token } = body

          if (!email || !password) {
            return errorResponse('VALIDATION_ERROR', 'Email and password required', 400)
          }

          // Honeypot trap: bots auto-fill hidden input fields
          const honeypotVal = publication_code || website || company || hp_field
          if (typeof honeypotVal === 'string' && honeypotVal.trim().length > 0) {
            return successResponse(
              {
                user: {
                  id: '01000000-0000-7000-8000-000000000000',
                  email,
                  full_name: full_name ?? null,
                },
                message: 'Registration successful',
              },
              201
            )
          }

          let registeredUser
          try {
            registeredUser = await sm.auth.register(
              {
                email,
                password,
                full_name,
                username,
                phone,
                // Lets an invited person through a first-visit trust challenge.
                ...(typeof invitation_token === 'string' && invitation_token ? { invitation_token } : {}),
              },
              { clientContext }
            )
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            return errorResponse(
              apiErr?.code || 'REGISTER_FAILED',
              apiErr?.message || 'Registration failed',
              400
            )
          }

          if (config.onRegister) {
            await config.onRegister({ id: registeredUser.id, email: registeredUser.email })
          }

          // Auto-login after registration to establish session
          let loginData
          try {
            loginData = await sm.auth.login({ email, password }, { clientContext })
          } catch {
            // Registration succeeded but auto-login failed (e.g., email verification required)
            return successResponse({ user: registeredUser, authenticated: false, message: 'Registration successful' }, 201)
          }

          const registerResponse = withSession(loginData, sessionData(registeredUser, loginData.session_token), cookieOptions)

          if (config.enableAccountSwitcher) {
            const existingKnown = getKnownAccountsCookieRaw(request)
            appendKnownAccountCookie(
              registerResponse.headers,
              {
                userId: registeredUser.id,
                email: registeredUser.email,
                fullName: registeredUser.full_name ?? undefined,
                avatarUrl: registeredUser.avatar_url ?? undefined,
                provider: 'email',
                lastActiveAt: new Date().toISOString(),
              },
              existingKnown,
              cookieOptions,
              config.accountSwitcherPrivacy
            )
          }

          return registerResponse
        }

        case 'handoff/exchange': {
          if (!config.handoffAudience) return errorResponse('HANDOFF_DISABLED', 'Session transfer is not configured', 404)
          if (typeof body.code !== 'string' || !body.code || body.code.length > 256) return errorResponse('INVALID_HANDOFF', 'Invalid sign-in transfer', 400)
          const result = await sm.auth.exchangeSessionHandoff(body.code, config.handoffAudience)
          return withRefreshedSession(result.session_token, result.user_id, { authenticated: true, userId: result.user_id }, cookieOptions)
        }

        case 'mfa/send-code': {
          const { pending_token, method } = body
          if (!pending_token || !['email', 'sms'].includes(method)) return errorResponse('VALIDATION_ERROR', 'MFA token and method required', 400)
          return successResponse(await sm.auth.sendMfaCode(pending_token, method, { clientContext }))
        }
        case 'mfa/verify': {
          const { pending_token, code, method } = body
          if (!pending_token || !code || !['totp', 'email', 'sms', 'backup_code'].includes(method)) return errorResponse('VALIDATION_ERROR', 'MFA token, code, and valid method required', 400)
          const result = await sm.auth.completeMfa(pending_token, code, method, { clientContext })
          if (!result.session_token || !result.user) return errorResponse('MFA_FAILED', 'Unable to complete sign-in', 400)
          await config.onLogin?.({ id: result.user.id, email: result.user.email })
          const response = withSession(result, sessionData(result.user, result.session_token), cookieOptions)
          if (config.enableAccountSwitcher) {
            appendKnownAccountCookie(response.headers, {
              userId: result.user.id, email: result.user.email,
              fullName: result.user.full_name ?? undefined, avatarUrl: result.user.avatar_url ?? undefined,
              provider: 'email', lastActiveAt: new Date().toISOString(),
            }, getKnownAccountsCookieRaw(request), cookieOptions, config.accountSwitcherPrivacy)
          }
          return response
        }

        // ==================== Login ====================
        case 'login': {
          const { email, password, remember_me, device_fingerprint, challenge_token, challenge_code } = body

          if (!email || !password) {
            return errorResponse('VALIDATION_ERROR', 'Email and password required', 400)
          }

          let loginData
          try {
            loginData = await sm.auth.login({ email, password, remember_me, device_fingerprint, challenge_token, challenge_code }, { clientContext })
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            const errorCode = apiErr?.code || 'LOGIN_FAILED'
            let status = ['LOGIN_CHALLENGE_REQUIRED', 'MFA_REQUIRED'].includes(errorCode) ? 403 : 400
            if (errorCode === 'CHALLENGE_RATE_LIMITED') status = 429
            if (errorCode === 'INVALID_CREDENTIALS' || errorCode === 'UNAUTHORIZED') status = 401
            if (['EMAIL_NOT_VERIFIED', 'PHONE_NOT_VERIFIED', 'ACCOUNT_LOCKED', 'ACCOUNT_DISABLED'].includes(errorCode)) {
              status = 403
            }
            return errorResponse(
              errorCode,
              apiErr?.message || 'Login failed',
              status
            )
          }

          if (config.onLogin) {
            await config.onLogin({
              id: loginData.user.id,
              email: loginData.user.email,
            })
          }

          // Consume the credential into an HTTP-only cookie. Only explicit
          // bearer compatibility mode includes it in the identity response.
          const loginResponse = withSession(loginData, sessionData(loginData.user, loginData.session_token), cookieOptions)

          // Record this account in the known accounts cookie (account switcher)
          if (config.enableAccountSwitcher) {
            const existingKnown = getKnownAccountsCookieRaw(request)
            appendKnownAccountCookie(
              loginResponse.headers,
              {
                userId: loginData.user.id,
                email: loginData.user.email,
                fullName: loginData.user.full_name ?? undefined,
                avatarUrl: loginData.user.avatar_url ?? undefined,
                provider: 'email',
                lastActiveAt: new Date().toISOString(),
              },
              existingKnown,
              cookieOptions,
              config.accountSwitcherPrivacy
            )
          }

          return loginResponse
        }

        // ==================== Logout ====================
        case 'logout': {
          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })

          let rotated: string | null = null
          if (session) {
            try {
              await sm.auth.logout(session.sessionToken, {
                onTokenRotated: (newToken) => {
                  rotated = newToken
                }
              })
            } catch {
              // Ignore logout errors if session already gone
            }
          }

          if (config.onLogout) {
            await config.onLogout()
          }

          // If session was rotated during logout (unlikely but possible), update cookie
          // before clearing it? Actually clearSession clears it anyway.
          // But if we want to be super correct, we might want to pass the rotated token.
          // However, clearSession is usually sufficient.
          return clearSession({ message: 'Logged out successfully' }, cookieOptions)
        }

        // ==================== Forgot Password ====================
        case 'forgot-password': {
          const { email } = body

          if (!email) {
            return errorResponse('VALIDATION_ERROR', 'Email required', 400)
          }

          try {
            await sm.auth.forgotPassword(email, { clientContext })
          } catch (err) {
            return recoveryPolicyError(err) ??
              errorResponse('RECOVERY_UNAVAILABLE', 'Unable to request a reset. Please try again later.', 503)
          }

          // Always return success to prevent email enumeration
          return successResponse({ message: 'If an account exists, a reset email has been sent' })
        }

        // ==================== Reset Password ====================
        case 'reset-password': {
          const { token, new_password } = body

          if (!token || !new_password) {
            return errorResponse('VALIDATION_ERROR', 'Token and new password required', 400)
          }

          try {
            await sm.auth.resetPassword(token, new_password, { clientContext })
          } catch (err) {
            const policy = recoveryPolicyError(err)
            if (policy) return policy
            const code = err instanceof ScaleMuleApiError ? err.code : undefined
            if (code === 'INVALID_TOKEN' || code === 'TOKEN_EXPIRED') {
              return errorResponse(code, 'Invalid or expired reset link.', 400)
            }
            if (code === 'INVALID_INPUT' || code === 'VALIDATION_ERROR') {
              return errorResponse(code, 'Check the password requirements.', 400)
            }
            return errorResponse('RECOVERY_UNAVAILABLE', 'Unable to reset the password. Please try again later.', 503)
          }

          return clearSession({ message: 'Password reset successful' }, cookieOptions)
        }

        // ==================== Verify Email ====================
        case 'verify-email': {
          const { token, email } = body

          if (!token) {
            return errorResponse('VALIDATION_ERROR', 'Token required', 400)
          }

          let verifyData
          try {
            verifyData = await sm.auth.verifyEmail(token, typeof email === 'string' && email ? email : undefined, { clientContext })
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            return errorResponse(
              apiErr?.code || 'VERIFY_FAILED',
              apiErr?.message || 'Email verification failed',
              400
            )
          }

          // If backend returned a session (auto_session_after_verification=true),
          // set session cookies so the user doesn't need to login again
          if (verifyData?.session_token && verifyData?.user) {
            return withSession(
              { session_token: verifyData.session_token, user: verifyData.user },
              { message: 'Email verified successfully', verified: true, ...sessionData(verifyData.user, verifyData.session_token) },
              cookieOptions
            )
          }

          return successResponse({ message: 'Email verified successfully' })
        }

        // ==================== Resend Verification ====================
        // Supports both authenticated (session-based) and unauthenticated (email-based) resend
        case 'resend-verification': {
          const { email } = body
          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })

          let rotated: string | null = null
          if (email) {
            // Email-based resend (no session required — e.g., post-registration)
            try {
              await sm.auth.resendVerification(email)
            } catch (err) {
              const apiErr = err instanceof ScaleMuleApiError ? err : null
              return errorResponse(
                apiErr?.code || 'RESEND_FAILED',
                apiErr?.message || 'Failed to resend verification',
                apiErr?.code === 'RATE_LIMITED' ? 429 : 400
              )
            }
            return successResponse({ message: 'Verification email sent' })
          }

          if (!session) {
            return errorResponse('UNAUTHORIZED', 'Email or session required', 401)
          }

          try {
            await sm.auth.resendVerification(session.sessionToken, {
              onTokenRotated: (newToken) => {
                rotated = newToken
              }
            })
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            return errorResponse(
              apiErr?.code || 'RESEND_FAILED',
              apiErr?.message || 'Failed to resend verification',
              400
            )
          }

          if (rotated) {
            return withRefreshedSession(
              rotated,
              session.userId,
              { success: true, data: { message: 'Verification email sent' } },
              cookieOptions
            )
          }

          return successResponse({ message: 'Verification email sent' })
        }

        // ==================== Refresh Session ====================
        case 'refresh': {
          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })

          if (!session) {
            return errorResponse('UNAUTHORIZED', 'Authentication required', 401)
          }

          let refreshData
          try {
            refreshData = await sm.auth.refresh(session.sessionToken)
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            // Only a session the backend rejected is over: clear the cookies
            // and report the failure so the client signs the user out.
            if (isSessionEndedError(apiErr)) {
              return clearSessionWithError(
                { code: apiErr?.code || 'SESSION_EXPIRED', message: apiErr?.message || 'Session expired' },
                cookieOptions
              )
            }
            // Any other failure (malformed request, rate limit, outage) leaves
            // the session intact; report it without touching the cookies.
            return errorResponse(
              apiErr?.code || 'REFRESH_FAILED',
              apiErr?.message || 'Session refresh failed',
              apiErr?.status && apiErr.status >= 400 ? apiErr.status : 503
            )
          }

          return withRefreshedSession(
            refreshData.session_token,
            session.userId,
            { message: 'Session refreshed', ...(config.sessionMode === 'bearer' ? { sessionToken: refreshData.session_token, userId: session.userId } : {}) },
            cookieOptions
          )
        }

        // These cookie-only operations never accept a user ID or credentials in a URL.
        case 'export-data/start':
        case 'export-data':
          return await accountExport(request, path === 'export-data/start', sm,
            config.client?.apiKey || process.env.SCALEMULE_API_KEY, cookieOptions)

        case 'change-password':
        case 'change-email': {
          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })
          if (!session) return errorResponse('UNAUTHORIZED', 'Authentication required', 401)
          const password = path === 'change-password' ? body?.current_password : body?.password
          const value = path === 'change-password' ? body?.new_password : body?.new_email
          if (typeof password !== 'string' || !password || typeof value !== 'string' || !value.trim()) {
            return errorResponse('VALIDATION_ERROR', 'Enter your current password and the new value.', 400)
          }
          let rotated: string | undefined
          const options = { clientContext, onTokenRotated: (token: string) => { rotated = token } }
          let response: Response
          try {
            if (path === 'change-password') {
              const result = await sm.user.changePassword(session.sessionToken, password, value, options)
              if (!result?.message) throw new Error('Missing acknowledgement')
              response = successResponse({ message: 'Password changed successfully' })
            } else {
              const result = await sm.user.changeEmail(session.sessionToken, value.trim(), password, options)
              if (!result?.message) throw new Error('Missing acknowledgement')
              response = successResponse({ message: 'Check your new address to confirm the change.' })
            }
          } catch (err) {
            const code = err instanceof ScaleMuleApiError ? err.code : ''
            if (code === 'INVALID_PASSWORD') response = errorResponse(code, 'Check your current password.', 400)
            else if (code === 'NO_PASSWORD') response = errorResponse(code, 'This account has no password. Use your sign-in provider.', 400)
            else if (err instanceof ScaleMuleApiError && err.status === 429) response = errorResponse('RATE_LIMITED', 'Please wait and try again.', 429)
            else response = errorResponse('CHANGE_FAILED', 'Could not confirm this change. Check the details and try again.', 400)
          }
          if (rotated) {
            const fresh = withRefreshedSession(rotated, session.userId, {}, cookieOptions)
            for (const cookie of fresh.headers.getSetCookie()) response.headers.append('Set-Cookie', cookie)
          }
          return response
        }

        // ==================== Switch Account ====================
        // Clears the active session so the user can re-authenticate as a different account.
        // The known accounts cookie is preserved — only the session cookie is cleared.
        case 'switch-account': {
          if (!config.enableAccountSwitcher) {
            return errorResponse('NOT_FOUND', 'Account switcher not enabled', 404)
          }

          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })
          if (session) {
            try {
              await sm.auth.logout(session.sessionToken)
            } catch {
              // Session may already be invalid — clear cookies regardless
            }
          }

          // Clear session but keep known accounts
          const switchResponse = clearSession({ message: 'Session cleared for account switch' }, cookieOptions)

          // Return the known accounts list so the client can show the picker
          const knownAccounts = getKnownAccountsFromRequest(request)
          return new Response(
            JSON.stringify({ success: true, data: { message: 'Session cleared for account switch', knownAccounts } }),
            { status: 200, headers: switchResponse.headers }
          )
        }

        // ==================== Forget Account ====================
        // Remove a specific account from the known accounts cookie.
        case 'forget-account': {
          if (!config.enableAccountSwitcher) {
            return errorResponse('NOT_FOUND', 'Account switcher not enabled', 404)
          }

          const { user_id } = body
          if (!user_id) {
            return errorResponse('VALIDATION_ERROR', 'user_id required', 400)
          }

          const headers = new Headers()
          headers.set('Content-Type', 'application/json')
          const existingKnown = getKnownAccountsCookieRaw(request)
          removeKnownAccountFromCookie(headers, user_id, existingKnown, cookieOptions)

          return new Response(
            JSON.stringify({ success: true, data: { message: 'Account forgotten' } }),
            { status: 200, headers }
          )
        }

        // ==================== Forget All Accounts ====================
        case 'forget-all-accounts': {
          if (!config.enableAccountSwitcher) {
            return errorResponse('NOT_FOUND', 'Account switcher not enabled', 404)
          }

          const headers = new Headers()
          headers.set('Content-Type', 'application/json')
          clearKnownAccountsCookie(headers, cookieOptions)

          return new Response(
            JSON.stringify({ success: true, data: { message: 'All accounts forgotten' } }),
            { status: 200, headers }
          )
        }

        default:
          return errorResponse('NOT_FOUND', `Unknown endpoint: ${path}`, 404)
      }
    } catch (err) {
      if (path === 'handoff/exchange' && err instanceof ScaleMuleApiError) {
        return errorResponse(err.code, err.message, err.code === 'HANDOFF_UNAVAILABLE' ? 503 : 401)
      }
      if (path.startsWith('mfa/') && err instanceof ScaleMuleApiError) {
        const status = ['CHALLENGE_RATE_LIMITED', 'MFA_RATE_LIMITED', 'MFA_MAX_ATTEMPTS'].includes(err.code) ? 429 : 400
        return errorResponse(err.code, err.message, status)
      }
      console.error('[ScaleMule Auth] Error:', err)
      return errorResponse('SERVER_ERROR', 'Internal server error', 500)
    }
  }

  // GET handler for fetching data
  const GET: RouteHandler = async (request, context) => {
    const params = await context?.params
    const path = params?.scalemule?.join('/') || ''

    try {
      switch (path) {
        // ==================== Get Current User ====================
        case 'me': {
          // Normalize known accounts cookie on every /me call (cleans legacy PII)
          const normCookie = config.enableAccountSwitcher
            ? normalizeKnownAccountsCookie(request, config.accountSwitcherPrivacy, cookieOptions)
            : null;
          const withNorm = (resp: Response): Response => {
            if (normCookie) resp.headers.append('Set-Cookie', normCookie);
            return resp;
          };

          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })

          if (!session) {
            return withNorm(errorResponse('UNAUTHORIZED', 'Authentication required', 401))
          }

          let userData
          let rotated: string | null = null
          try {
            userData = await sm.auth.me(session.sessionToken, {
              onTokenRotated: (newToken) => {
                rotated = newToken
              }
            })
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            // Only a session the backend rejected is over: clear the cookies
            // (same answer as before, so existing callers keep working).
            if (isSessionEndedError(apiErr)) {
              return withNorm(clearSession(
                { error: { code: 'SESSION_EXPIRED', message: 'Session expired' } },
                cookieOptions
              ))
            }
            // A network failure, rate limit or outage says nothing about the
            // session. Clearing the cookies here signed people out whenever
            // one check failed; report the failure and keep the session. The
            // upstream message is not passed on (it can be a proxy's page).
            const failure = errorResponse(
              apiErr?.code || 'SESSION_CHECK_FAILED',
              'The session could not be checked',
              apiErr?.status && apiErr.status >= 400 ? apiErr.status : 503
            )
            // The session may have been refreshed before the retry failed;
            // the old token no longer works, so keep the new one.
            const refreshedToken: string | null = rotated
            if (refreshedToken) {
              const carrier = withRefreshedSession(refreshedToken, session.userId, {}, cookieOptions)
              for (const cookie of carrier.headers.getSetCookie()) failure.headers.append('Set-Cookie', cookie)
            }
            return withNorm(failure)
          }

          // If the gateway rotated the session token, update the HTTP-only cookie
          if (rotated) {
            return withNorm(withRefreshedSession(
              rotated,
              session.userId,
              sessionData(userData, rotated),
              cookieOptions
            ))
          }

          return withNorm(successResponse(sessionData(userData, session.sessionToken)))
        }

        // ==================== Get Session Status ====================
        case 'session': {
          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })
          return successResponse({
            authenticated: !!session,
            userId: session?.userId || null,
          })
        }

        // ==================== Get Known Accounts ====================
        case 'known-accounts': {
          if (!config.enableAccountSwitcher) {
            return errorResponse('NOT_FOUND', 'Account switcher not enabled', 404)
          }

          const knownAccounts = getKnownAccountsFromRequest(request)
          return successResponse({ knownAccounts })
        }

        default:
          return errorResponse('NOT_FOUND', `Unknown endpoint: ${path}`, 404)
      }
    } catch (err) {
      console.error('[ScaleMule Auth] Error:', err)
      return errorResponse('SERVER_ERROR', 'Internal server error', 500)
    }
  }

  // DELETE handler
  const DELETE: RouteHandler = async (request, context) => {
    const params = await context?.params
    const path = params?.scalemule?.join('/') || ''

    try {
      switch (path) {
        // ==================== Delete Account ====================
        case 'me':
        case 'account': {
          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })

          if (!session) {
            return errorResponse('UNAUTHORIZED', 'Authentication required', 401)
          }

          const body = await request.json().catch(() => ({}))
          const { password } = body

          if (!password) {
            return errorResponse('VALIDATION_ERROR', 'Password required', 400)
          }

          try {
            await sm.user.deleteAccount(session.sessionToken, password)
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            return errorResponse(
              apiErr?.code || 'DELETE_FAILED',
              apiErr?.message || 'Failed to delete account',
              400
            )
          }

          return clearSession({ message: 'Account deleted successfully' }, cookieOptions)
        }

        default:
          return errorResponse('NOT_FOUND', `Unknown endpoint: ${path}`, 404)
      }
    } catch (err) {
      console.error('[ScaleMule Auth] Error:', err)
      return errorResponse('SERVER_ERROR', 'Internal server error', 500)
    }
  }

  // PATCH handler for updates
  const PATCH: RouteHandler = async (request, context) => {
    const params = await context?.params
    const path = params?.scalemule?.join('/') || ''

    try {
      switch (path) {
        // ==================== Update Profile ====================
        case 'me':
        case 'profile': {
          const session = await getSession({ allowBearer: config.sessionMode === 'bearer' })

          if (!session) {
            return errorResponse('UNAUTHORIZED', 'Authentication required', 401)
          }

          const body = await request.json().catch(() => ({}))
          const { full_name, avatar_url } = body

          let updatedUser
          let rotated: string | null = null
          try {
            updatedUser = await sm.user.update(session.sessionToken, { full_name, avatar_url }, {
              onTokenRotated: (newToken) => {
                rotated = newToken
              }
            })
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            return errorResponse(
              apiErr?.code || 'UPDATE_FAILED',
              apiErr?.message || 'Failed to update profile',
              400
            )
          }

          if (rotated) {
            return withRefreshedSession(
              rotated,
              session.userId,
              { success: true, data: { user: updatedUser } },
              cookieOptions
            )
          }

          return successResponse({ user: updatedUser })
        }

        default:
          return errorResponse('NOT_FOUND', `Unknown endpoint: ${path}`, 404)
      }
    } catch (err) {
      console.error('[ScaleMule Auth] Error:', err)
      return errorResponse('SERVER_ERROR', 'Internal server error', 500)
    }
  }

  const wrap = (handler: RouteHandler): RouteHandler => async (request, context) => {
    const params = await context.params
    const path = params.scalemule || []
    let response: Response
    if (path[0] === 'client') {
      response = await browserProxy(request, path.slice(1), config)
    } else if (!['GET', 'HEAD'].includes(request.method) &&
      (!isSameOriginRequest(request) || !request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))) {
      response = errorResponse('CSRF_ERROR', 'Same-origin JSON request required', 403)
    } else {
      response = await handler(request, context)
    }
    response.headers.set('Cache-Control', 'no-store')
    response.headers.set('Vary', 'Cookie')
    return response
  }
  return { GET: wrap(GET), POST: wrap(POST), DELETE: wrap(DELETE), PATCH: wrap(PATCH), PUT: wrap(async () => errorResponse('NOT_FOUND', 'Unknown endpoint', 404)) }
}

// ============================================================================
// Analytics Route Factory
// ============================================================================

export interface AnalyticsTrackingGateConfig {
  /** Feature flag key used to decide whether to forward analytics */
  flagKey: string
  /** Feature flag environment (default: 'prod') */
  environment?: string
  /**
   * When true, analytics continues if flag evaluation fails.
   * Default: true
   */
  failOpen?: boolean
  /**
   * Build feature-flag evaluation context from the inbound analytics request.
   * Defaults to { ip_address, user_id, anonymous_id, session_id, event_name, page_url }
   * when those values are present.
   */
  buildContext?: (args: {
    body: Record<string, unknown>
    clientContext: ClientContext
    request: Request
  }) => Record<string, unknown>
}

export interface AnalyticsRoutesConfig {
  /** Use the same explicit visitor IP boundary as authentication routes. */
  clientContext?: ClientContextOptions
  /** Server client config (optional if using env vars) */
  client?: Partial<ServerConfig>
  /** Called after each event is tracked */
  onEvent?: (event: { event_name: string; session_id?: string }) => void | Promise<void>
  /**
   * When true, this is a simple proxy endpoint that handles events directly
   * without path routing. Use for endpoints like /api/t/e.
   * Default: false (uses catch-all route pattern)
   */
  simpleProxy?: boolean
  /**
   * Optional feature flag gate that suppresses analytics forwarding when the
   * evaluated flag returns false. Useful for test users, internal IPs, or
   * staged rollouts without adding app-specific proxy logic.
   */
  trackingGate?: AnalyticsTrackingGateConfig
}

function getPrimaryTrackingContextSource(body: Record<string, unknown>): Record<string, unknown> {
  if (Array.isArray(body.events)) {
    const firstEvent = body.events.find((event) => event && typeof event === 'object' && !Array.isArray(event))
    if (firstEvent && typeof firstEvent === 'object' && !Array.isArray(firstEvent)) {
      return firstEvent as Record<string, unknown>
    }
  }

  return body
}

function buildDefaultTrackingGateContext(args: {
  body: Record<string, unknown>
  clientContext: ClientContext
}): Record<string, unknown> {
  const source = getPrimaryTrackingContextSource(args.body)
  const extraContext: Record<string, unknown> = {}

  for (const key of ['user_id', 'anonymous_id', 'session_id', 'event_name', 'page_url']) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) {
      extraContext[key] = value
    }
  }

  return buildFlagContext(args.clientContext, extraContext)
}

/**
 * Create analytics API route handlers
 *
 * Creates handlers for analytics tracking that can be mounted at a route.
 * AUTOMATICALLY extracts and forwards the real client IP to ScaleMule.
 *
 * @example
 * ```ts
 * // app/api/analytics/[...path]/route.ts (or /api/t/[...path]/route.ts to avoid ad-blockers)
 * import { createAnalyticsRoutes } from '@scalemule/nextjs/server'
 *
 * const handlers = createAnalyticsRoutes()
 * export const { POST } = handlers
 * ```
 *
 * This creates the following endpoints:
 * - POST /api/analytics/event - Track a single event
 * - POST /api/analytics/events - Track a single event (alias)
 * - POST /api/analytics/batch - Track multiple events
 * - POST /api/analytics/page-view - Track a page view
 *
 * Client-side usage:
 * ```ts
 * // Track event
 * fetch('/api/analytics/event', {
 *   method: 'POST',
 *   headers: { 'Content-Type': 'application/json' },
 *   body: JSON.stringify({
 *     event_name: 'button_clicked',
 *     properties: { button_id: 'signup' }
 *   })
 * })
 * ```
 */
export function createAnalyticsRoutes(config: AnalyticsRoutesConfig = {}): {
  POST: RouteHandler
} {
  const sm = createServerClient(config.client)

  const shouldSuppressTracking = async (
    body: Record<string, unknown>,
    clientContext: ClientContext,
    request: Request
  ): Promise<boolean> => {
    const gate = config.trackingGate
    if (!gate) {
      return false
    }

    try {
      const contextBuilder = gate.buildContext || ((args: { body: Record<string, unknown>; clientContext: ClientContext }) =>
        buildDefaultTrackingGateContext(args))

      const evaluation = await sm.flags.evaluate<boolean>(
        gate.flagKey,
        contextBuilder({ body, clientContext, request }) || {},
        gate.environment || 'prod',
        { clientContext }
      )

      return evaluation?.value === false
    } catch (err) {
      if (gate.failOpen === false) {
        console.warn(`[ScaleMule Analytics] Tracking gate blocked "${gate.flagKey}" after evaluation failure`, err)
        return true
      }
      return false
    }
  }

  /**
   * Handle tracking a single event
   * Extracts all analytics fields and forwards to ScaleMule
   */
  const handleTrackEvent = async (
    body: Record<string, unknown>,
    clientContext: ClientContext
  ): Promise<Response> => {
    const {
      event_name,
      event_category,
      properties,
      user_id,
      session_id,
      anonymous_id,
      session_duration_seconds,
      page_url,
      page_title,
      referrer,
      landing_page,
      device_type,
      device_brand,
      device_model,
      browser,
      browser_version,
      os,
      os_version,
      screen_resolution,
      viewport_size,
      utm_source,
      utm_medium,
      utm_campaign,
      utm_term,
      utm_content,
      client_timestamp,
      timestamp, // Legacy field
    } = body as Record<string, string | number | object | undefined>

    if (!event_name) {
      return errorResponse('VALIDATION_ERROR', 'event_name is required', 400)
    }

    let trackResult
    try {
      trackResult = await sm.analytics.trackEvent(
        {
          event_name: event_name as string,
          event_category: event_category as string | undefined,
          properties: properties as Record<string, unknown> | undefined,
          user_id: user_id as string | undefined,
          session_id: session_id as string | undefined,
          anonymous_id: anonymous_id as string | undefined,
          session_duration_seconds: session_duration_seconds as number | undefined,
          page_url: page_url as string | undefined,
          page_title: page_title as string | undefined,
          referrer: referrer as string | undefined,
          landing_page: landing_page as string | undefined,
          device_type: device_type as string | undefined,
          device_brand: device_brand as string | undefined,
          device_model: device_model as string | undefined,
          browser: browser as string | undefined,
          browser_version: browser_version as string | undefined,
          os: os as string | undefined,
          os_version: os_version as string | undefined,
          screen_resolution: screen_resolution as string | undefined,
          viewport_size: viewport_size as string | undefined,
          utm_source: utm_source as string | undefined,
          utm_medium: utm_medium as string | undefined,
          utm_campaign: utm_campaign as string | undefined,
          utm_term: utm_term as string | undefined,
          utm_content: utm_content as string | undefined,
          client_timestamp: (client_timestamp || timestamp) as string | undefined,
        },
        { clientContext }
      )
    } catch (err) {
      const apiErr = err instanceof ScaleMuleApiError ? err : null
      return errorResponse(
        apiErr?.code || 'TRACK_FAILED',
        apiErr?.message || 'Failed to track event',
        400
      )
    }

    if (config.onEvent) {
      await config.onEvent({ event_name: event_name as string, session_id: trackResult?.session_id })
    }

    return successResponse({ tracked: trackResult?.tracked || 1, session_id: trackResult?.session_id })
  }

  const POST: RouteHandler = async (request, context) => {
    try {
      const rawBody = await request.json().catch(() => ({}))
      const body = rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
        ? rawBody as Record<string, unknown>
        : {}

      // CRITICAL: Extract real client IP from request headers
      // This ensures ScaleMule records the actual end user's IP, not the server's IP
      const clientContext = extractClientContext(request, config.clientContext)

      if (await shouldSuppressTracking(body, clientContext, request)) {
        return successResponse({ tracked: 0, suppressed: true }, 202)
      }

      // For simple proxy mode (e.g., /api/t/e), always handle as single event
      // Skip params access — static routes in Next.js 16+ resolve params to undefined
      if (config.simpleProxy) {
        return handleTrackEvent(body, clientContext)
      }

      // Null-safe params access for catch-all routes (e.g., /api/t/[...scalemule])
      const params = await context?.params
      const path = params?.scalemule?.join('/') || ''

      switch (path) {
        // ==================== Track Single Event ====================
        case 'event':
        case 'events':
        case '': {
          return handleTrackEvent(body, clientContext)
        }

        // ==================== Track Batch Events ====================
        case 'batch': {
          const { events } = body

          if (!Array.isArray(events) || events.length === 0) {
            return errorResponse('VALIDATION_ERROR', 'events array is required', 400)
          }

          if (events.length > 100) {
            return errorResponse('VALIDATION_ERROR', 'Maximum 100 events per batch', 400)
          }

          let batchResult
          try {
            batchResult = await sm.analytics.trackBatch(events, { clientContext })
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            return errorResponse(
              apiErr?.code || 'BATCH_FAILED',
              apiErr?.message || 'Failed to track events',
              400
            )
          }

          return successResponse({ tracked: batchResult?.tracked || events.length })
        }

        // ==================== Track Page View ====================
        case 'page-view':
        case 'pageview': {
          const { page_url, page_title, referrer, session_id, user_id } = body

          if (!page_url) {
            return errorResponse('VALIDATION_ERROR', 'page_url is required', 400)
          }

          let pageViewResult
          try {
            pageViewResult = await sm.analytics.trackPageView(
              {
                page_url: page_url as string,
                page_title: page_title as string | undefined,
                referrer: referrer as string | undefined,
                session_id: session_id as string | undefined,
                user_id: user_id as string | undefined,
              },
              { clientContext }
            )
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null
            return errorResponse(
              apiErr?.code || 'TRACK_FAILED',
              apiErr?.message || 'Failed to track page view',
              400
            )
          }

          if (config.onEvent) {
            await config.onEvent({ event_name: 'page_viewed', session_id: pageViewResult?.session_id })
          }

          return successResponse({ tracked: pageViewResult?.tracked || 1, session_id: pageViewResult?.session_id })
        }

        default:
          return errorResponse('NOT_FOUND', `Unknown endpoint: ${path}`, 404)
      }
    } catch (err) {
      console.error('[ScaleMule Analytics] Error:', err)
      // Return success to not break client - analytics should never fail the app
      return successResponse({ tracked: 0 })
    }
  }

  return { POST }
}
