/**
 * ScaleMule Server-Side SDK
 *
 * For use in Next.js API routes to implement secure HTTP-only cookie authentication.
 * This keeps tokens server-side and never exposes them to the browser.
 *
 * @example
 * ```ts
 * // app/api/auth/login/route.ts
 * import { createServerClient, withSession } from '@scalemule/nextjs/server'
 *
 * const sm = createServerClient()
 *
 * export async function POST(req: Request) {
 *   const { email, password } = await req.json()
 *   const result = await sm.auth.login({ email, password })
 *
 *   if (!result.success) {
 *     return Response.json(result, { status: 401 })
 *   }
 *
 *   // Returns user data + sets HTTP-only cookie (token never sent to browser)
 *   return withSession(result.data, { user: result.data.user })
 * }
 * ```
 */

export { ScaleMuleServer, createServerClient, resolveGatewayUrl } from './client'
export type { ServerConfig } from './client'

export {
  extractClientContext,
  extractClientContextFromReq,
  buildClientContextHeaders,
  buildFlagContext,
} from './context'

export {
  withSession,
  clearSession,
  getSession,
  getSessionFromRequest,
  requireSession,
  SESSION_COOKIE_NAME,
  USER_ID_COOKIE_NAME,
  // Account switcher
  KNOWN_ACCOUNTS_COOKIE_NAME,
  appendKnownAccountCookie,
  removeKnownAccountFromCookie,
  clearKnownAccountsCookie,
  getKnownAccountsFromRequest,
  getKnownAccountsCookieRaw,
  normalizeKnownAccountsCookie,
} from './cookies'
export type { SessionCookieOptions, SessionData, KnownAccountEntry } from './cookies'

export { createAuthRoutes, createAnalyticsRoutes } from './routes'
export type { AuthRoutesConfig, AnalyticsRoutesConfig, AnalyticsTrackingGateConfig } from './routes'

export { createLedveryRoutes, getLedverySession } from './ledvery'
export { createLedverySignInRoutes, ledveryLinkPending } from './ledvery-sign-in'
export type {
  LedverySignInRoutesConfig,
  LedverySignInResult,
  LedverySignInErrorCode,
  LedveryUpstream,
} from './ledvery-sign-in'
export { getLedverySignInMethods, LEDVERY_FALLBACK_SIGN_IN_METHODS } from './ledvery-sign-in-methods'
export type { LedverySignInMethodsOptions } from './ledvery-sign-in-methods'
export { getLedveryNativeSignIn, readLedveryNativeSignIn, LEDVERY_NATIVE_SIGN_IN_OFF } from './ledvery-native-sign-in'
export type { LedveryNativeSignIn, LedveryNativeSignInOptions } from './ledvery-native-sign-in'
export type { LedverySignInMethod } from '../ledvery-methods'
export type { LedveryRoutesConfig, LedverySessionData } from './ledvery'
export {
  SM_LEDVERY_STATE_COOKIE,
  SM_LEDVERY_PKCE_VERIFIER_COOKIE,
  SM_LEDVERY_NONCE_COOKIE,
  SM_LEDVERY_ID_TOKEN_COOKIE,
  SM_LEDVERY_ACCESS_TOKEN_COOKIE,
} from './ledvery-cookies'

export { createPushRoutes, resolvePushTarget } from './push'
export type { PushRoutesConfig, PushTarget } from './push'
export { isSafePathSegment, encodePathSegment, hasUnsafePathSyntax } from './path-safety'
export { createAiRoutes, createServiceAiClient } from './ai'
export type { AiRoutesConfig, AiAccountResolver, ServiceAiClientConfig } from './ai'

export { createNotificationRoutes, resolveNotificationTarget } from './notifications'
export type { NotificationRoutesConfig } from './notifications'

export { createNewsletterRoutes, newsletterRoute } from './newsletters'
export type { NewsletterRoutesConfig } from './newsletters'

export { apiHandler } from './handler'
export type { HandlerContext, HandlerOptions } from './handler'

export { ScaleMuleError, unwrap, errorCodeToStatus } from './errors'

export {
  verifyWebhookSignature,
  parseWebhookEvent,
  registerVideoWebhook,
  createWebhookRoutes,
} from './webhooks'
export type {
  WebhookEvent,
  VideoReadyEvent,
  VideoFailedEvent,
  VideoUploadedEvent,
  VideoTranscodedEvent,
  WebhookRoutesConfig,
} from './webhooks'

export { createWebhookHandler } from './webhook-handler'

export { getBootstrapFlags } from './bootstrap-flags'

export { createAuthMiddleware, withAuth } from './middleware'
export type { AuthMiddlewareConfig } from './middleware'

export {
  generateCSRFToken,
  withCSRFToken,
  validateCSRFToken,
  validateCSRFTokenAsync,
  withCSRFProtection,
  getCSRFToken,
  CSRF_COOKIE_NAME,
  CSRF_HEADER_NAME,
} from './csrf'

export {
  setOAuthState,
  validateOAuthState,
  validateOAuthStateAsync,
  clearOAuthState,
  OAUTH_STATE_COOKIE_NAME,
} from './oauth'

export {
  getAppSecret,
  requireAppSecret,
  getAppSecretOrDefault,
  invalidateSecretCache,
  prefetchSecrets,
  configureSecrets,
} from './secrets'

export {
  getBundle,
  requireBundle,
  getMySqlBundle,
  getPostgresBundle,
  getRedisBundle,
  getS3Bundle,
  getOAuthBundle,
  getSmtpBundle,
  invalidateBundleCache,
  prefetchBundles,
  configureBundles,
} from './bundles'
export type {
  MySqlBundle,
  PostgresBundle,
  RedisBundle,
  S3Bundle,
  OAuthBundle,
  SmtpBundle,
} from './bundles'

export { validateSafeRedirect, isSafeRedirect } from './redirect'
export type { SafeRedirectOptions } from './redirect'

export {
  buildSecurityHeaders,
  DEFAULT_PERMISSIONS_POLICY,
} from './security-headers'
export type {
  BuildSecurityHeadersOptions,
  SecurityHeaderEntry,
  PermissionsPolicyMap,
  PermissionsPolicyValue,
} from './security-headers'
