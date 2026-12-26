import { S as ServerConfig } from '../webhook-handler-DpnVquJI.mjs';
export { a as ScaleMuleServer, V as VideoFailedEvent, b as VideoReadyEvent, c as VideoTranscodedEvent, d as VideoUploadedEvent, W as WebhookEvent, e as WebhookRoutesConfig, f as createServerClient, g as createWebhookHandler, h as createWebhookRoutes, p as parseWebhookEvent, r as registerVideoWebhook, i as resolveGatewayUrl, v as verifyWebhookSignature } from '../webhook-handler-DpnVquJI.mjs';
import { ClientContext, ApiError } from '../index.mjs';
import { S as SessionCookieOptions, a as SessionData } from '../ai-VzQ-4hdN.mjs';
export { A as AiAccountResolver, b as AiRoutesConfig, K as KNOWN_ACCOUNTS_COOKIE_NAME, c as KnownAccountEntry, d as SESSION_COOKIE_NAME, e as ServiceAiClientConfig, U as USER_ID_COOKIE_NAME, f as appendKnownAccountCookie, g as clearKnownAccountsCookie, h as clearSession, i as createAiRoutes, j as createServiceAiClient, k as getKnownAccountsCookieRaw, l as getKnownAccountsFromRequest, m as getSession, n as getSessionFromRequest, o as normalizeKnownAccountsCookie, r as removeKnownAccountFromCookie, p as requireSession, w as withSession } from '../ai-VzQ-4hdN.mjs';
export { L as LedveryRoutesConfig, a as LedverySessionData, S as SM_LEDVERY_ACCESS_TOKEN_COOKIE, b as SM_LEDVERY_ID_TOKEN_COOKIE, c as SM_LEDVERY_NONCE_COOKIE, d as SM_LEDVERY_PKCE_VERIFIER_COOKIE, e as SM_LEDVERY_STATE_COOKIE, f as createLedveryRoutes, g as getLedverySession } from '../ledvery-Caj1fxvW.mjs';
import { L as LedverySignInMethod } from '../ledvery-methods-B6p1M7JD.mjs';
import { NextRequest, NextResponse } from 'next/server';
import '@scalemule/sdk';
import '@scalemule/money';
import '@scalemule/ai';

/**
 * Client Context Extraction Utilities (Next.js)
 *
 * Next.js-specific helpers for extracting end user context from incoming
 * requests so it can be forwarded to ScaleMule when making server-to-server
 * calls. This ensures ScaleMule captures the actual end user's information
 * (IP, user agent, device fingerprint) instead of the server's information.
 *
 * For non-Next.js servers (Express, Fastify, raw Node.js), use the
 * framework-agnostic `extractClientContext()` and `buildClientContextHeaders()`
 * exported directly from `@scalemule/sdk`.
 */

interface NextRequestLike {
    headers: {
        get(name: string): string | null;
    };
    ip?: string;
}
interface IncomingMessageLike {
    headers: Record<string, string | string[] | undefined>;
    socket?: {
        remoteAddress?: string;
    };
}
/**
 * Extract client context from a Next.js App Router request.
 *
 * Use this in App Router API routes (route handlers) to capture
 * the end user's information for forwarding to ScaleMule.
 *
 * Supports all major cloud providers and CDNs:
 * - Cloudflare (CF-Connecting-IP)
 * - DigitalOcean App Platform (DO-Connecting-IP)
 * - Vercel (X-Vercel-Forwarded-For)
 * - Akamai (True-Client-IP)
 * - AWS/nginx (X-Real-IP, X-Forwarded-For)
 *
 * @example
 * ```typescript
 * // app/api/upload/route.ts
 * import { NextRequest, NextResponse } from 'next/server'
 * import { extractClientContext, createServerClient } from '@scalemule/nextjs/server'
 *
 * export async function POST(request: NextRequest) {
 *   const clientContext = extractClientContext(request)
 *   const scalemule = createServerClient()
 *
 *   const result = await scalemule.storage.upload(userId, file, {
 *     clientContext
 *   })
 *
 *   return NextResponse.json(result)
 * }
 * ```
 */
interface ClientContextOptions {
    /** Choose the header your ingress overwrites. ALB append mode uses the final XFF hop. */
    trustedIpHeader?: 'x-forwarded-for' | 'x-real-ip' | 'cf-connecting-ip' | 'x-vercel-forwarded-for';
}
declare function extractClientContext(request: NextRequestLike, options?: ClientContextOptions): ClientContext;
/**
 * Extract client context from a Pages Router API request.
 *
 * Use this in Pages Router API routes to capture the end user's
 * information for forwarding to ScaleMule.
 *
 * @example
 * ```typescript
 * // pages/api/upload.ts
 * import type { NextApiRequest, NextApiResponse } from 'next'
 * import { extractClientContextFromReq, createServerClient } from '@scalemule/nextjs/server'
 *
 * export default async function handler(req: NextApiRequest, res: NextApiResponse) {
 *   const clientContext = extractClientContextFromReq(req)
 *   const scalemule = createServerClient()
 *
 *   const result = await scalemule.storage.upload(userId, file, {
 *     clientContext
 *   })
 *
 *   res.json(result)
 * }
 * ```
 */
declare function extractClientContextFromReq(req: IncomingMessageLike): ClientContext;
/**
 * Build headers to forward client context to ScaleMule.
 *
 * This is used internally by the SDK to add authenticated forwarded-IP headers
 * (and legacy compatibility headers) when client context is provided.
 *
 * @internal
 */
declare function buildClientContextHeaders(context: ClientContext | undefined): Record<string, string>;
/**
 * Build feature-flag evaluation context from forwarded client context.
 *
 * This keeps server-side flag evaluation aligned with targeting rules that use
 * `ip_address`, while letting callers merge any additional attributes they need.
 */
declare function buildFlagContext(clientContext: Pick<ClientContext, 'ip'> | undefined, extraContext?: Record<string, unknown>): Record<string, unknown>;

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

interface AuthRoutesConfig {
    /** Fixed server-controlled audience used for OAuth-to-iframe session transfer. */
    handoffAudience?: string;
    /** Network boundary used to attest the browser IP on server-side auth calls. */
    clientContext?: ClientContextOptions;
    /** Publishable key for the cookie-authenticated browser data proxy. */
    publishableKey?: string;
    /** Public gateway used by the browser SDK, including WebSocket tickets. */
    browserGatewayUrl?: string;
    /**
     * Extra gateway services this application's own browser may reach through
     * `<authProxyUrl>/client`, by the name after `/v1/` (for example
     * `['agent-projects', 'workspaces', 'agents']`). Default: none. Name only
     * what your pages call. A refused name (`auth`, `admin`, `internal`, ...) or
     * a malformed one throws when the routes are created.
     */
    browserServices?: readonly string[];
    /** Explicit compatibility escape hatch. Cookie mode never returns session tokens. */
    sessionMode?: 'cookie' | 'bearer';
    /** Server client config (optional if using env vars) */
    client?: Partial<ServerConfig>;
    /** Cookie options */
    cookies?: SessionCookieOptions;
    /** Enable CSRF validation on state-changing requests (POST/DELETE/PATCH) */
    csrf?: boolean;
    /**
     * Enable the account switcher — remembers which accounts have logged in on
     * this device (metadata only, no tokens). Switching requires re-authentication.
     * Adds routes: switch-account, forget-account, forget-all-accounts, known-accounts.
     */
    enableAccountSwitcher?: boolean;
    /**
     * Privacy level for account switcher display metadata.
     * - 'full': Store email, name, avatar as-is (default)
     * - 'masked': Mask email, truncate name to initial
     * - 'minimal': No PII — just a colored "Account" label
     */
    accountSwitcherPrivacy?: 'full' | 'masked' | 'minimal';
    /** Callbacks */
    onLogin?: (user: {
        id: string;
        email: string;
    }) => void | Promise<void>;
    onLogout?: () => void | Promise<void>;
    onRegister?: (user: {
        id: string;
        email: string;
    }) => void | Promise<void>;
}
type RouteHandler$4 = (request: Request, context: {
    params: Promise<{
        scalemule?: string[];
    }>;
}) => Promise<Response>;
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
declare function createAuthRoutes(config?: AuthRoutesConfig): {
    GET: RouteHandler$4;
    POST: RouteHandler$4;
    DELETE: RouteHandler$4;
    PATCH: RouteHandler$4;
    PUT: RouteHandler$4;
};
interface AnalyticsTrackingGateConfig {
    /** Feature flag key used to decide whether to forward analytics */
    flagKey: string;
    /** Feature flag environment (default: 'prod') */
    environment?: string;
    /**
     * When true, analytics continues if flag evaluation fails.
     * Default: true
     */
    failOpen?: boolean;
    /**
     * Build feature-flag evaluation context from the inbound analytics request.
     * Defaults to { ip_address, user_id, anonymous_id, session_id, event_name, page_url }
     * when those values are present.
     */
    buildContext?: (args: {
        body: Record<string, unknown>;
        clientContext: ClientContext;
        request: Request;
    }) => Record<string, unknown>;
}
interface AnalyticsRoutesConfig {
    /** Use the same explicit visitor IP boundary as authentication routes. */
    clientContext?: ClientContextOptions;
    /** Server client config (optional if using env vars) */
    client?: Partial<ServerConfig>;
    /** Called after each event is tracked */
    onEvent?: (event: {
        event_name: string;
        session_id?: string;
    }) => void | Promise<void>;
    /**
     * When true, this is a simple proxy endpoint that handles events directly
     * without path routing. Use for endpoints like /api/t/e.
     * Default: false (uses catch-all route pattern)
     */
    simpleProxy?: boolean;
    /**
     * Optional feature flag gate that suppresses analytics forwarding when the
     * evaluated flag returns false. Useful for test users, internal IPs, or
     * staged rollouts without adding app-specific proxy logic.
     */
    trackingGate?: AnalyticsTrackingGateConfig;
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
declare function createAnalyticsRoutes(config?: AnalyticsRoutesConfig): {
    POST: RouteHandler$4;
};

/**
 * Sign-in through Ledvery for a ScaleMule application: Google, the shared
 * email account and Apple, ending in the application's own ScaleMule session.
 *
 * ```ts
 * // app/api/auth/ledvery/[action]/route.ts
 * import { createLedverySignInRoutes } from '@scalemule/nextjs/server'
 * export const dynamic = 'force-dynamic'
 * export const { GET, POST } = createLedverySignInRoutes({
 *   origin: 'https://www.example.com',
 *   clientId: 'example-web',
 * })
 * ```
 *
 * The application's server asks ScaleMule Auth (with its `SCALEMULE_API_KEY`)
 * for the authorization address, sends the person to Ledvery, and gives the
 * returned code back to Auth, which answers the session. The application
 * holds no Ledvery secret.
 *
 * - `GET  <basePath>/start?provider=google&next=/path` begins a sign-in.
 *   `provider` is `google`, `apple` or `email` by default (see `providers`);
 *   any other unconfigured name, including `facebook`, returns the person with `unavailable`.
 * - `GET  <basePath>/callback` is where Ledvery returns the person.
 * - `POST <basePath>/link` connects an account the person made here before,
 *   after Auth answered `LINK_REQUIRED`: JSON `{ password, mfa_code?,
 *   challenge_code?, challenge_token? }`. The page at `signInPath` shows that
 *   step when it is opened with `?link=1`.
 * - Sign-in inside the card, without leaving the site (when ScaleMule staff
 *   turned it on for the application; see `getLedveryNativeSignIn`), all JSON
 *   from a page of this application:
 *   - `POST <basePath>/email-start` `{ email }` emails a six-digit code;
 *   - `POST <basePath>/email-finish` `{ email, code, attempt_id, next? }`
 *     signs in, making the account the first time;
 *   - `POST <basePath>/phone-start` `{ phone }` texts a code (only to the
 *     countries the application texts);
 *   - `POST <basePath>/phone-finish` `{ phone, code, attempt_id, next? }`;
 *   - `POST <basePath>/phone-number` `{ phone }` keeps a phone number with the
 *     signed-in person's account, unconfirmed (nobody is texted).
 *   A finish answers `{ success: true, data: { next, is_new_user } }` with
 *   the session in cookies, or `{ success: false, error: { code, message? } }`.
 *   `LINK_REQUIRED` also carries `data.redirect`, the connect step.
 *
 * A failure returns the person to `signInPath?error=<code>&next=<path>` with
 * one of: `unavailable`, `expired`, `cancelled`, `denied`, `mfa_required`.
 */

/** A way to sign in at Ledvery. */
type LedveryUpstream = 'google' | 'scalemule_consumer' | 'apple_web' | 'facebook';
type LedverySignInErrorCode = 'unavailable' | 'expired' | 'cancelled' | 'denied' | 'mfa_required';
interface LedverySignInResult {
    userId: string;
    /** The sign-in made this account. */
    isNewUser: boolean;
    /** The sign-in connected Ledvery to an account that existed. */
    isNewLink: boolean;
    /** The button the person used (a key of `providers`); absent after a link step. */
    provider?: string;
}
interface LedverySignInRoutesConfig {
    /** The application's public origin, for example `https://www.example.com`. */
    origin: string;
    /** The application's Ledvery client id. An authorization address for any other client is refused. */
    clientId: string;
    /**
     * Buttons the application offers: its own name for each, and the Ledvery
     * upstream behind it. Default
     * `{ google: 'google', apple: 'apple_web', email: 'scalemule_consumer' }`,
     * the names `LedverySignInCard` uses. To opt in, include `facebook: 'facebook'` once the issuer enables it.
     */
    providers?: Record<string, LedveryUpstream>;
    /** Use the standard enabled provider names, including Facebook, for LedveryAppCard. */
    discoverMethods?: boolean;
    /** Where these routes are mounted. Default `/api/auth/ledvery`. */
    basePath?: string;
    /** The sign-in page: failures and the connect step return here. Default `/sign-in`. */
    signInPath?: string;
    /** Exact same-origin path already registered for this client. */
    callbackPath?: string;
    /** Optional page for confirmed account-link challenges. Defaults to signInPath. */
    linkPath?: string;
    /** Where a person lands when `next` is missing or unsafe. Default `/`. */
    defaultReturn?: string;
    /** The application's own rule for `next`. Default: same-origin paths only. */
    returnTo?: (value: string | null | undefined) => string;
    /** Ledvery's origin. Default `SCALEMULE_LEDVERY_ISSUER`, else `https://api.ledvery.com`. */
    issuer?: string;
    /** Server client settings (optional when the environment variables are set). */
    client?: Partial<ServerConfig>;
    /** Session cookie options: pass the same ones `createAuthRoutes` gets. */
    cookies?: SessionCookieOptions;
    /** Network boundary used to attest the browser address, as in `createAuthRoutes`. */
    clientContext?: ClientContextOptions;
    /** An email-backed account can use an enrolled number without creating a new phone-only identity. */
    enrolledPhoneOnly?: boolean;
    /** Server-only continuation. Keep the pending challenge out of response JSON. */
    onMfaRequired?: (message: string, via: 'phone' | 'email') => Response;
    /**
     * Called after the session is set. A failure here never undoes the sign-in.
     * It may return cookies of the application's own (whole `Set-Cookie`
     * values) to send with the answer, for example a note for its analytics
     * that an account was just made. Session cookies are not accepted here.
     */
    onSignedIn?: (result: LedverySignInResult, request: Request) => void | {
        cookies?: string[];
    } | Promise<void | {
        cookies?: string[];
    }>;
}
type RouteHandler$3 = (request: Request, context: {
    params: Promise<{
        action?: string;
    }>;
}) => Promise<Response>;
/**
 * Whether this browser is on the connect step, so the sign-in page shows it
 * for `?link=1`. Pass `await cookies()` from `next/headers`.
 */
declare function ledveryLinkPending(cookieStore: {
    has(name: string): boolean;
}): boolean;
declare function createLedverySignInRoutes(config: LedverySignInRoutesConfig): {
    GET: RouteHandler$3;
    POST: RouteHandler$3;
};

/**
 * Which sign-in methods Ledvery offers for an application's client, for the
 * "Secured by Ledvery" card:
 *
 * ```tsx
 * // app/sign-in/page.tsx (a server component)
 * import { getLedverySignInMethods } from '@scalemule/nextjs/server'
 *
 * const methods = await getLedverySignInMethods({ clientId: 'example-web' })
 * return <SignInPage methods={methods} />   // renders <LedverySignInCard methods={methods} />
 * ```
 *
 * It reads Ledvery's public `GET /clients/<clientId>/sign-in-methods`, keeps
 * the answer for 30 seconds per client, and never fails the page: when
 * Ledvery does not answer in 1.5 seconds, answers an error or something
 * unreadable, it returns Google and email.
 */

interface LedverySignInMethodsOptions {
    /** The application's Ledvery client id. */
    clientId: string;
    /** Ledvery's origin. Default `SCALEMULE_LEDVERY_ISSUER`, else `https://api.ledvery.com`. */
    issuer?: string;
}
/** What the card shows when Ledvery cannot say. */
declare const LEDVERY_FALLBACK_SIGN_IN_METHODS: readonly LedverySignInMethod[];
/**
 * The sign-in methods Ledvery offers for `clientId`, in the card's order
 * (Google, Apple, Facebook, email; unknown names left out). Never throws.
 */
declare function getLedverySignInMethods(options: LedverySignInMethodsOptions): Promise<LedverySignInMethod[]>;

/**
 * What the "Secured by Ledvery" card may offer inside itself, without sending
 * the person to another site: emailed codes, and texted codes for which
 * countries. ScaleMule staff switch these per application.
 *
 * ```tsx
 * // app/sign-in/page.tsx (a server component)
 * import { getLedverySignInMethods, getLedveryNativeSignIn } from '@scalemule/nextjs/server'
 *
 * const [methods, inCard] = await Promise.all([
 *   getLedverySignInMethods({ clientId: 'example-web' }),
 *   getLedveryNativeSignIn(),
 * ])
 * return <SignInPage methods={methods} inCard={inCard} />  // <LedverySignInCard methods={methods} inCard={inCard} />
 * ```
 *
 * It reads ScaleMule Auth's `GET /v1/auth/oauth/ledvery/native-sign-in` with
 * the application's `SCALEMULE_API_KEY`, keeps the answer for 30 seconds, and
 * never fails the page: when Auth does not answer in 1.5 seconds or answers
 * something else, it says nothing is offered, and the card's email button
 * goes to Ledvery's page as before.
 */

interface LedveryNativeSignIn {
    /** Emailed six-digit codes inside the card. */
    email: boolean;
    /** Texted six-digit codes inside the card. */
    phone: boolean;
    /** Country calling codes the application texts; `['1']` is the United States and Canada. */
    phoneCountryCodes: string[];
}
interface LedveryNativeSignInOptions {
    /** Server client settings (optional when the environment variables are set). */
    client?: Partial<ServerConfig>;
}
/** What the card offers when Auth cannot say: nothing inside the card. */
declare const LEDVERY_NATIVE_SIGN_IN_OFF: Readonly<LedveryNativeSignIn>;
/** What the card may offer inside itself for this application. Never throws. */
declare function getLedveryNativeSignIn(options?: LedveryNativeSignInOptions): Promise<LedveryNativeSignIn>;

/**
 * Push Notification Proxy Routes
 *
 * Drop-in route handlers for Next.js App Router that proxy the browser push
 * hook (`usePushNotifications`) to the ScaleMule gateway.
 *
 * @example
 * ```ts
 * // app/api/push/[...action]/route.ts
 * import { createPushRoutes } from '@scalemule/nextjs/server'
 *
 * export const { GET, POST, PUT, DELETE } = createPushRoutes({
 *   apiKey: process.env.SCALEMULE_API_KEY!,
 *   gatewayUrl: process.env.SCALEMULE_API_URL!,
 *   // Needed only for push sign-up before sign-in (anonymous tokens):
 *   publishableKey: process.env.NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY,
 * })
 * ```
 *
 * Rules (since 0.1.73):
 *  - Only these operations are proxied; anything else is a 404 and is never
 *    forwarded. The upstream path is built from the validated route, never
 *    from the browser URL:
 *      GET    settings/me                       (anonymous allowed)
 *      POST   register                          (anonymous allowed)
 *      DELETE tokens/by-id/{id}                 (anonymous allowed)
 *      PUT    tokens/by-id/{id}/user            (session required)
 *      DELETE tokens/by-id/{id}/user            (session required)
 *      PUT    tokens/by-id/{id}/notifications   (session required)
 *      GET    preferences, PUT preferences      (session required)
 *  - Sending, broadcasts, topics, campaigns, routing and settings writes are
 *    app-level operations: call them from your own server code, never
 *    through this browser-facing route.
 *  - The secret `apiKey` is sent only together with the signed-in user's
 *    session. Signed-out requests to the anonymous operations use the
 *    publishable key (`publishableKey` or
 *    `NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY`); without one they get 401.
 *  - POST/PUT/DELETE must be same-origin (Fetch Metadata / Origin) and pass
 *    the double-submit CSRF check (`x-csrf-token` header equals the
 *    `sm_csrf` cookie).
 */
interface PushRoutesConfig {
    /** Server-side secret API key. Sent only with a signed-in user's session. */
    apiKey: string;
    /** Gateway URL (e.g., https://api.scalemule.com) */
    gatewayUrl: string;
    /**
     * Publishable key (`sm_pb_…`) used for signed-out push sign-up (settings,
     * register, unregister). Defaults to `NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY`.
     * Without one, signed-out requests are refused with 401.
     */
    publishableKey?: string;
    /** Enable CSRF validation on POST/PUT/DELETE (default: true) */
    csrf?: boolean;
    /** Custom fetch (tests). Defaults to `globalThis.fetch`. */
    fetch?: typeof fetch;
}
type RouteHandler$2 = (request: Request, context: {
    params: Promise<{
        action?: string[];
    }>;
}) => Promise<Response>;
interface PushTarget {
    /** Upstream path below `/v1/communication/push/`, already encoded. */
    path: string;
    /** Whether a signed-out caller may use this operation. */
    anonymous: boolean;
}
/**
 * Allow-list of proxied push operations. Returns null for anything else.
 * Exported for tests and for apps that want to share the same rules.
 */
declare function resolvePushTarget(method: string, segments: unknown): PushTarget | null;
declare function createPushRoutes(config: PushRoutesConfig): {
    GET: RouteHandler$2;
    POST: RouteHandler$2;
    PUT: RouteHandler$2;
    DELETE: RouteHandler$2;
};

/**
 * Path-safety helpers for server routes that build gateway URLs.
 *
 * Next.js decodes each dynamic route segment once, so a request for
 * `/api/push/..%2F..%2Fvault%2Fsecrets` reaches the handler as the segment
 * `../../vault/secrets`. Joined into an upstream URL, `fetch()` resolves the
 * dot segments and the request leaves the intended service. Any handler that
 * sends a server credential must therefore:
 *
 *  1. allow-list the exact upstream operations it proxies,
 *  2. validate every caller-supplied segment with `isSafePathSegment`, and
 *  3. `encodeURIComponent` each segment it places in the upstream path.
 */
/**
 * Whether a decoded route segment is safe to place in an upstream path.
 *
 * Rejects: non-strings, empty, `.`, `..`, `/`, `\`, any `%` (an encoded or
 * double-encoded slash, backslash or dot that survived Next's single decode),
 * `?` and `#` (which would end the path), control characters, and segments
 * longer than 256 characters.
 */
declare function isSafePathSegment(segment: unknown): segment is string;
/** Validate then `encodeURIComponent` one segment. Throws on unsafe input. */
declare function encodePathSegment(segment: unknown, name?: string): string;
/**
 * Whether a request path (before any `?`) contains a dot segment the URL
 * parser would resolve: `.`/`..` or their percent-encoded forms (`%2e`,
 * `.%2e`, `%2e.`, `%2e%2e`, case-insensitive), a backslash, an encoded
 * backslash or a control character.
 */
declare function hasUnsafePathSyntax(path: string): boolean;

/**
 * Notification Proxy Routes
 *
 * Drop-in route handlers for Next.js App Router that proxy the signed-in
 * user's in-app notifications to the ScaleMule gateway.
 *
 * @example
 * ```ts
 * // app/api/notifications/[[...action]]/route.ts
 * import { createNotificationRoutes } from '@scalemule/nextjs/server'
 *
 * export const { GET, PATCH, DELETE } = createNotificationRoutes({
 *   apiKey: process.env.SCALEMULE_API_KEY!,
 *   gatewayUrl: process.env.SCALEMULE_API_URL!,
 * })
 * ```
 *
 * Rules (since 0.1.73):
 *  - A signed-in session is required for every request; nothing is
 *    forwarded without one. The secret key is only ever sent together with
 *    the user's session, which the gateway validates.
 *  - Only these operations are proxied; anything else is a 404:
 *      GET    (empty path)        list (query: unread_only, kind, since, limit, cursor)
 *      GET    unread-count
 *      PATCH  {id}/read
 *      PATCH  read-all
 *      DELETE {id}
 *  - PATCH/DELETE must be same-origin (Fetch Metadata / Origin).
 */
interface NotificationRoutesConfig {
    /** Server-side secret API key. Sent only with a signed-in user's session. */
    apiKey: string;
    /** Gateway URL (e.g., https://api.scalemule.com) */
    gatewayUrl: string;
    /** Custom fetch (tests). Defaults to `globalThis.fetch`. */
    fetch?: typeof fetch;
}
type RouteHandler$1 = (request: Request, context: {
    params: Promise<{
        action?: string[];
    }>;
}) => Promise<Response>;
/**
 * Allow-list of proxied notification operations. Returns the encoded
 * upstream path below `/v1/notifications` ('' for the list) or null.
 */
declare function resolveNotificationTarget(method: string, segments: unknown): string | null;
declare function createNotificationRoutes(config: NotificationRoutesConfig): {
    GET: RouteHandler$1;
    PATCH: RouteHandler$1;
    DELETE: RouteHandler$1;
};

/**
 * Newsletter Proxy Routes
 *
 * Drop-in App Router handlers that forward newsletter sign-ups, confirmations,
 * unsubscribes and preference changes to scalemule-newsletters with the
 * READER's evidence (IP, browser, device fingerprint, referrer) and session,
 * so the consent ledger records the person who subscribed, not your server.
 * Your secret API key never reaches the browser.
 *
 * @example
 * ```ts
 * // app/api/newsletters/[...action]/route.ts
 * import { createNewsletterRoutes } from '@scalemule/nextjs/server'
 *
 * export const { GET, POST, PUT } = createNewsletterRoutes({
 *   apiKey: process.env.SCALEMULE_API_KEY!,
 *   gatewayUrl: process.env.SCALEMULE_API_URL!,
 *   // The header your load balancer/CDN sets with the real client IP:
 *   // ScaleMule Hosting (AWS ALB straight to the app) → 'x-forwarded-for'
 *   // (last hop); Cloudflare → 'cf-connecting-ip'; Vercel → 'x-vercel-forwarded-for'.
 *   clientContext: { trustedIpHeader: 'x-forwarded-for' },
 * })
 * ```
 *
 * Browser calls then go to `/api/newsletters/lists/{slug}/subscriptions`,
 * `/api/newsletters/subscriptions/confirm`, `/api/newsletters/unsubscribe`,
 * `/api/newsletters/preferences?token=…` and `/api/newsletters/me/subscriptions`.
 */

interface NewsletterRoutesConfig {
    /** Server-side secret API key */
    apiKey: string;
    /** Gateway URL (e.g., https://api.scalemule.com) */
    gatewayUrl: string;
    /**
     * Required: which header your proxy/CDN sets with the reader's IP. Without
     * it a caller could put any IP into the consent record (and dodge per-IP
     * limits), because client-supplied forwarding headers would be trusted.
     */
    clientContext: ClientContextOptions & {
        trustedIpHeader: NonNullable<ClientContextOptions['trustedIpHeader']>;
    };
    /**
     * Reject state-changing requests whose Origin is another site (default
     * true). Sign-ups must come from your own pages.
     */
    requireSameOrigin?: boolean;
    /** Extra origins allowed to write (e.g. `https://www.example.com`). */
    allowedOrigins?: string[];
}
type RouteHandler = (request: Request, context: {
    params: Promise<{
        action?: string[];
    }>;
}) => Promise<Response>;
/** The gateway sub-path for an allowed (method, action) pair, or null. */
declare function newsletterRoute(method: string, action: string[]): string | null;
declare function createNewsletterRoutes(config: NewsletterRoutesConfig): {
    GET: RouteHandler;
    POST: RouteHandler;
    PUT: RouteHandler;
};

/**
 * Error utilities for ScaleMule API route handlers.
 *
 * ScaleMuleError is a throwable error with HTTP status code.
 * unwrap() converts SDK { data, error } results into throw-on-error.
 * errorCodeToStatus() maps error codes to HTTP status codes.
 */

/**
 * Throwable error with HTTP status code and machine-readable error code.
 *
 * Throw this from apiHandler() callbacks to return a formatted error response.
 *
 * @example
 * ```ts
 * throw new ScaleMuleError('NOT_FOUND', 'Snap not found', 404)
 * throw new ScaleMuleError('FORBIDDEN', 'Not your snap', 403)
 * ```
 */
declare class ScaleMuleError extends Error {
    readonly code: string;
    readonly status: number;
    readonly details?: Record<string, unknown> | undefined;
    /**
     * Correlation id of the upstream platform request that produced this
     * error, when there was one. `apiHandler()` echoes it back to the browser
     * as `meta.request_id` so a client-side failure can be traced all the way
     * through the route handler to the platform service.
     */
    readonly requestId?: string | undefined;
    constructor(code: string, message: string, status?: number, details?: Record<string, unknown> | undefined, 
    /**
     * Correlation id of the upstream platform request that produced this
     * error, when there was one. `apiHandler()` echoes it back to the browser
     * as `meta.request_id` so a client-side failure can be traced all the way
     * through the route handler to the platform service.
     */
    requestId?: string | undefined);
}
declare function errorCodeToStatus(code: string): number;
/**
 * Result shape accepted by unwrap() for backward compatibility.
 * Compatible with both the base SDK's { data, error } and the
 * Next.js SDK's { success, data, error } response contracts.
 */
type SdkResult<T> = {
    data?: T | null;
    error?: ApiError | null;
    success?: boolean;
    /** Platform envelope metadata; `request_id` is echoed onto ScaleMuleError. */
    meta?: {
        request_id?: string;
        trace_id?: string;
        timestamp?: string;
    };
};
/**
 * Convert an SDK result into throw-on-error, or pass through a raw value.
 *
 * Since SDK methods now throw on error and return data directly,
 * unwrap() acts as a pass-through for direct values. It still supports
 * the legacy { success, data, error } envelope for backward compatibility.
 *
 * @example
 * ```ts
 * // New style (SDK methods throw on error, return T directly):
 * const user = await sm.auth.me(token)
 *
 * // Legacy style (still works with unwrap):
 * const user = unwrap(legacyResult)
 * ```
 */
declare function unwrap<T>(result: T | SdkResult<T>): T;

/**
 * API Route Handler Wrapper
 *
 * Eliminates error handling boilerplate in Next.js API routes.
 * Catches ScaleMuleError, thrown Response objects, and unexpected errors,
 * returning properly formatted JSON responses.
 *
 * @example
 * ```ts
 * import { apiHandler, unwrap, ScaleMuleError } from '@scalemule/nextjs/server'
 *
 * export const POST = apiHandler(async (req, { params, searchParams }) => {
 *   const { phone } = await req.json()
 *   if (!phone) throw new ScaleMuleError('VALIDATION_ERROR', 'Phone required', 400)
 *
 *   const data = unwrap(await sm.auth.sendPhoneOtp({ phone, purpose: 'verify_phone' }))
 *   return { message: 'OTP sent', expires_in_seconds: data.expires_in_seconds }
 * }, { csrf: true })
 * ```
 */

type HandlerContext = {
    /** Resolved route params (e.g., { id: '123' }) */
    params: Record<string, string>;
    /** URL search params */
    searchParams: URLSearchParams;
    /** Session data (only present when options.auth is true) */
    session?: SessionData;
};
type HandlerFn = (request: NextRequest, context: HandlerContext) => Promise<Response | Record<string, unknown> | void>;
type HandlerOptions = {
    /** Validate CSRF token before calling handler (default: false) */
    csrf?: boolean;
    /** Require authentication before calling handler (default: false) */
    auth?: boolean;
    /** Override default error response formatting */
    onError?: (error: ScaleMuleError) => Response | undefined;
};
/**
 * Wrap a Next.js API route handler with automatic error handling.
 *
 * - Catches `ScaleMuleError` (from `unwrap()` or manual throws) → JSON error response
 * - Catches thrown `Response` objects (from `requireSession()`) → passes through
 * - Catches unexpected errors → 500 JSON response
 * - Optionally validates CSRF tokens and requires authentication
 * - Auto-wraps returned objects in `{ success: true, data }` responses
 *
 * @example
 * ```ts
 * // Simple route
 * export const GET = apiHandler(async (req) => {
 *   const items = unwrap(await sm.data.query('items'))
 *   return { items }
 * })
 *
 * // With CSRF + auth
 * export const DELETE = apiHandler(async (req, { params, session }) => {
 *   const snap = unwrap(await sm.data.get('snaps', params.id))
 *   if (snap.userId !== session!.userId) throw new ScaleMuleError('FORBIDDEN', 'Not yours', 403)
 *   unwrap(await sm.data.delete('snaps', params.id))
 *   return { deleted: true }
 * }, { csrf: true, auth: true })
 * ```
 */
declare function apiHandler(handler: HandlerFn, options?: HandlerOptions): (request: NextRequest, routeContext?: {
    params: Promise<Record<string, string | string[]>>;
}) => Promise<Response>;

/**
 * Server-side flag bootstrapping for Next.js layouts.
 *
 * Uses @scalemule/sdk FlagClient for local evaluation — ZERO API calls per SSR render.
 * Falls back to legacy evaluateBatch API call if FlagClient init fails.
 *
 * @example
 * ```ts
 * // app/layout.tsx
 * import { getBootstrapFlags } from '@scalemule/nextjs/server'
 *
 * export default async function RootLayout({ children }) {
 *   const bootstrapFlags = await getBootstrapFlags(['analytics.tracking_enabled'])
 *   return (
 *     <Providers bootstrapFlags={bootstrapFlags}>
 *       {children}
 *     </Providers>
 *   )
 * }
 * ```
 */
/**
 * Evaluate feature flags server-side for bootstrapping the client provider.
 *
 * Uses local evaluation via FlagClient (zero network calls per render).
 * Falls back to legacy API if FlagClient is unavailable.
 *
 * @param flagKeys - Array of flag keys to evaluate
 * @param environment - Environment name (default: 'prod')
 * @param extraContext - Additional context attributes to include
 * @param cacheTtlMs - Deprecated (ignored). FlagClient handles caching internally.
 */
declare function getBootstrapFlags(flagKeys: string[], environment?: string, extraContext?: Record<string, unknown>, cacheTtlMs?: number): Promise<Record<string, unknown>>;

/**
 * Next.js Middleware Helpers
 *
 * Use these in middleware.ts to protect routes server-side.
 *
 * @example
 * ```ts
 * // middleware.ts
 * import { createAuthMiddleware } from '@scalemule/nextjs/server'
 *
 * export default createAuthMiddleware({
 *   protectedRoutes: ['/dashboard', '/settings', '/api/user'],
 *   publicRoutes: ['/login', '/register', '/'],
 *   redirectTo: '/login',
 * })
 *
 * export const config = {
 *   matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
 * }
 * ```
 */

interface AuthMiddlewareConfig {
    /** Routes that require authentication (supports glob patterns) */
    protectedRoutes?: string[];
    /** Routes that are always public (supports glob patterns) */
    publicRoutes?: string[];
    /** Where to redirect unauthenticated users (default: '/login') */
    redirectTo?: string;
    /** Where to redirect authenticated users from public-only routes */
    redirectAuthenticated?: string;
    /** Routes where authenticated users should be redirected (e.g., login page) */
    authOnlyPublic?: string[];
    /** Skip validation and just check cookie presence (faster) */
    skipValidation?: boolean;
    /** Custom handler for unauthorized requests */
    onUnauthorized?: (request: NextRequest) => NextResponse;
}
declare function createAuthMiddleware(config?: AuthMiddlewareConfig): (request: NextRequest) => Promise<NextResponse>;
/**
 * Simple authentication check middleware (no validation, just cookie presence)
 *
 * Faster than createAuthMiddleware with full validation.
 * Use when you want quick protection without hitting the backend.
 */
declare function withAuth(config?: Pick<AuthMiddlewareConfig, 'redirectTo' | 'onUnauthorized'>): (request: NextRequest) => NextResponse;

/**
 * CSRF Protection Utilities
 *
 * Implements the double-submit cookie pattern for CSRF protection.
 *
 * Usage:
 * 1. Generate token on page load and set cookie
 * 2. Include token in request header or body
 * 3. Validate token matches cookie on server
 *
 * @example
 * ```typescript
 * // In your API route:
 * import { validateCSRFToken, CSRF_HEADER_NAME } from '@scalemule/nextjs/server'
 *
 * export async function POST(request: NextRequest) {
 *   const error = validateCSRFToken(request)
 *   if (error) {
 *     return NextResponse.json({ error }, { status: 403 })
 *   }
 *   // ... handle request
 * }
 * ```
 */

declare const CSRF_COOKIE_NAME = "sm_csrf";
declare const CSRF_HEADER_NAME = "x-csrf-token";
/**
 * Generate a cryptographically secure CSRF token
 */
declare function generateCSRFToken(): string;
/**
 * Create a response with CSRF token cookie set.
 * Call this on page loads or when user logs in.
 */
declare function withCSRFToken(response: NextResponse, token?: string): NextResponse;
declare function validateCSRFToken(request: NextRequest | Request): string | undefined;
/**
 * Validate CSRF token (async version that can read from body)
 */
declare function validateCSRFTokenAsync(request: NextRequest, body?: Record<string, unknown>): Promise<string | undefined>;
/**
 * Middleware helper to validate CSRF on all state-changing requests
 */
declare function withCSRFProtection(handler: (request: NextRequest) => Promise<NextResponse> | NextResponse): (request: NextRequest) => Promise<NextResponse>;
/**
 * Get CSRF token for the current request (server component).
 * Use this to pass the token to client components.
 */
declare function getCSRFToken(): Promise<string>;

/**
 * OAuth State Management Utilities
 *
 * Provides secure OAuth state storage using httpOnly cookies instead of sessionStorage.
 * This prevents XSS attacks from stealing OAuth state tokens.
 *
 * Usage:
 * ```typescript
 * // In your OAuth start route:
 * import { setOAuthState } from '@scalemule/nextjs/server'
 *
 * export async function POST(request: NextRequest) {
 *   const result = await sm.auth.startOAuth({ provider: 'google', ... })
 *   return setOAuthState(NextResponse.json(result), result.state)
 * }
 *
 * // In your OAuth callback route:
 * import { validateOAuthState, clearOAuthState } from '@scalemule/nextjs/server'
 *
 * export async function GET(request: NextRequest) {
 *   const state = request.nextUrl.searchParams.get('state')
 *   const error = validateOAuthState(request, state)
 *   if (error) {
 *     return NextResponse.json({ error }, { status: 403 })
 *   }
 *   // ... complete OAuth flow
 *   return clearOAuthState(NextResponse.redirect('/dashboard'))
 * }
 * ```
 */

declare const OAUTH_STATE_COOKIE_NAME = "sm_oauth_state";
/**
 * Set OAuth state in an httpOnly cookie.
 * Call this when starting an OAuth flow.
 */
declare function setOAuthState(response: NextResponse, state: string): NextResponse;
/**
 * Validate OAuth state from callback against stored cookie.
 * Returns error message if invalid, undefined if valid.
 */
declare function validateOAuthState(request: NextRequest, callbackState: string | null): string | undefined;
/**
 * Validate OAuth state (async version for Server Components).
 */
declare function validateOAuthStateAsync(callbackState: string | null): Promise<string | undefined>;
/**
 * Clear OAuth state cookie after successful authentication.
 */
declare function clearOAuthState(response: NextResponse): NextResponse;

/**
 * Application Secrets Management
 *
 * Provides cached access to tenant secrets stored in ScaleMule Vault.
 * Use this instead of environment variables for sensitive configuration.
 *
 * Benefits:
 * - Secrets stored securely with AES-256-GCM + AWS KMS encryption
 * - Centralized management via ScaleMule admin dashboard
 * - Automatic caching to minimize API calls
 * - No need to manage k8s secrets yourself
 *
 * @example
 * ```typescript
 * import { getAppSecret } from '@scalemule/nextjs/server'
 *
 * // In your API route or server component:
 * const salt = await getAppSecret('ANONYMOUS_USER_SALT')
 * // Uses cached value on subsequent calls
 * ```
 */
/** Configuration options */
interface SecretsConfig {
    /** Cache TTL in milliseconds (default: 5 minutes) */
    cacheTtlMs?: number;
    /** Disable caching (for testing) */
    noCache?: boolean;
}
/**
 * Configure secrets caching behavior
 *
 * @example
 * ```typescript
 * configureSecrets({ cacheTtlMs: 60000 }) // 1 minute cache
 * ```
 */
declare function configureSecrets(config: SecretsConfig): void;
/**
 * Get a secret from the ScaleMule tenant vault
 *
 * This function automatically caches secrets to minimize API calls.
 * If the secret doesn't exist, returns undefined.
 *
 * @param key - The secret key (e.g., 'ANONYMOUS_USER_SALT')
 * @returns The secret value, or undefined if not found
 *
 * @example
 * ```typescript
 * import { getAppSecret } from '@scalemule/nextjs/server'
 *
 * export async function POST(request: NextRequest) {
 *   const salt = await getAppSecret('ANONYMOUS_USER_SALT')
 *   if (!salt) {
 *     console.warn('ANONYMOUS_USER_SALT not configured in ScaleMule vault')
 *     // Fall back to environment variable or default
 *     salt = process.env.ANONYMOUS_USER_SALT || 'default-salt'
 *   }
 *   // Use the salt...
 * }
 * ```
 */
declare function getAppSecret(key: string): Promise<string | undefined>;
/**
 * Get a secret, throwing if not found
 *
 * Use this when the secret is required and the app cannot function without it.
 *
 * @param key - The secret key
 * @returns The secret value
 * @throws Error if the secret is not found
 *
 * @example
 * ```typescript
 * const salt = await requireAppSecret('ANONYMOUS_USER_SALT')
 * // Throws if not configured
 * ```
 */
declare function requireAppSecret(key: string): Promise<string>;
/**
 * Get a secret with a fallback value
 *
 * Useful for development or when migrating from environment variables.
 *
 * @param key - The secret key
 * @param fallback - Fallback value if secret not found
 * @returns The secret value or fallback
 *
 * @example
 * ```typescript
 * // Fall back to env var if not in vault yet
 * const salt = await getAppSecretOrDefault(
 *   'ANONYMOUS_USER_SALT',
 *   process.env.ANONYMOUS_USER_SALT || 'dev-salt'
 * )
 * ```
 */
declare function getAppSecretOrDefault(key: string, fallback: string): Promise<string>;
/**
 * Invalidate cached secret (force refresh on next access)
 *
 * @param key - The secret key to invalidate, or undefined to clear all
 */
declare function invalidateSecretCache(key?: string): void;
/**
 * Prefetch secrets into cache
 *
 * Call this during app startup to warm the cache.
 *
 * @param keys - Array of secret keys to prefetch
 *
 * @example
 * ```typescript
 * // In your app initialization:
 * await prefetchSecrets(['ANONYMOUS_USER_SALT', 'WEBHOOK_SECRET'])
 * ```
 */
declare function prefetchSecrets(keys: string[]): Promise<void>;

/**
 * Application Bundles Management
 *
 * Bundles are structured secrets like database credentials, S3 configs, etc.
 * They support inheritance - child bundles can inherit from parent bundles
 * and override specific fields.
 *
 * @example
 * ```typescript
 * import { getBundle, getMySqlBundle } from '@scalemule/nextjs/server'
 *
 * // Get a generic bundle
 * const config = await getBundle<{ apiKey: string }>('external/stripe')
 *
 * // Get a typed MySQL bundle
 * const db = await getMySqlBundle('database/prod')
 * const connection = mysql.createConnection(db.connectionUrl)
 * ```
 */
interface MySqlBundle {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
    ssl_mode?: string;
}
interface PostgresBundle {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
    ssl_mode?: string;
}
interface RedisBundle {
    host: string;
    port: number;
    password?: string;
    database?: number;
    ssl?: boolean;
}
interface S3Bundle {
    bucket: string;
    region: string;
    access_key_id: string;
    secret_access_key: string;
    endpoint?: string;
}
interface OAuthBundle {
    client_id: string;
    client_secret: string;
    redirect_uri: string;
    scopes?: string[];
}
interface SmtpBundle {
    host: string;
    port: number;
    username: string;
    password: string;
    from_email: string;
    from_name?: string;
    encryption?: 'none' | 'tls' | 'starttls';
}
/** Configuration options */
interface BundlesConfig {
    /** Cache TTL in milliseconds (default: 5 minutes) */
    cacheTtlMs?: number;
    /** Disable caching (for testing) */
    noCache?: boolean;
}
/**
 * Configure bundles caching behavior
 */
declare function configureBundles(config: BundlesConfig): void;
/**
 * Get a bundle from the ScaleMule vault
 *
 * @param key - The bundle key (e.g., 'database/prod')
 * @param resolve - Whether to resolve inheritance (default: true)
 * @returns The bundle data, or undefined if not found
 *
 * @example
 * ```typescript
 * const stripe = await getBundle<{ apiKey: string }>('external/stripe')
 * if (stripe) {
 *   const client = new Stripe(stripe.apiKey)
 * }
 * ```
 */
declare function getBundle<T = Record<string, unknown>>(key: string, resolve?: boolean): Promise<T | undefined>;
/**
 * Get a bundle, throwing if not found
 */
declare function requireBundle<T = Record<string, unknown>>(key: string, resolve?: boolean): Promise<T>;
/**
 * Get a MySQL bundle with connection URL
 *
 * @example
 * ```typescript
 * const db = await getMySqlBundle('database/prod')
 * const connection = mysql.createConnection(db.connectionUrl)
 * ```
 */
declare function getMySqlBundle(key: string): Promise<(MySqlBundle & {
    connectionUrl: string;
}) | undefined>;
/**
 * Get a PostgreSQL bundle with connection URL
 */
declare function getPostgresBundle(key: string): Promise<(PostgresBundle & {
    connectionUrl: string;
}) | undefined>;
/**
 * Get a Redis bundle with connection URL
 */
declare function getRedisBundle(key: string): Promise<(RedisBundle & {
    connectionUrl: string;
}) | undefined>;
/**
 * Get an S3 bundle
 */
declare function getS3Bundle(key: string): Promise<S3Bundle | undefined>;
/**
 * Get an OAuth bundle
 */
declare function getOAuthBundle(key: string): Promise<OAuthBundle | undefined>;
/**
 * Get an SMTP bundle
 */
declare function getSmtpBundle(key: string): Promise<SmtpBundle | undefined>;
/**
 * Invalidate cached bundle (force refresh on next access)
 *
 * @param key - The bundle key to invalidate, or undefined to clear all
 */
declare function invalidateBundleCache(key?: string): void;
/**
 * Prefetch bundles into cache
 *
 * @param keys - Array of bundle keys to prefetch
 */
declare function prefetchBundles(keys: string[]): Promise<void>;

/**
 * Safe-redirect validation for authentication callback URLs.
 *
 * Prevents open-redirect attacks on `returnTo` / `callbackUrl` / `next`
 * params after login / registration / password-reset flows. An attacker
 * who can inject a `?returnTo=https://evil.example` into your login
 * form would otherwise redirect the freshly-authenticated user away
 * from your origin — a classic phishing + credential-harvesting setup.
 *
 * Safe by default — unknown input returns the configured default
 * path. Hosts opt in to external origins explicitly via
 * `allowedOrigins`.
 *
 * Framework-agnostic: no imports from `next/*`. Safe in any
 * Edge / Node / middleware runtime.
 */
interface SafeRedirectOptions {
    /**
     * Origins (schema + host + optional port) the redirect is allowed
     * to land on. Default `[]` — only same-origin relative paths are
     * allowed. Items are compared case-insensitively after normalizing
     * the scheme and host.
     *
     * Good practice: list only origins that your organization controls
     * and that are reachable over HTTPS.
     *
     * @example
     * ['https://app.example.com', 'https://admin.example.com']
     */
    allowedOrigins?: string[];
    /**
     * Value returned when the input is missing, invalid, or points
     * outside the allowlist. Default `'/'`.
     */
    defaultPath?: string;
    /**
     * Strip the scheme + host from same-origin absolute URLs and
     * return only the path + query + fragment. Default `true` — keeps
     * redirect targets as short relative URLs that route through
     * client-side routing cleanly.
     */
    stripSameOriginHost?: boolean;
}
/**
 * Returns a safe-to-use redirect path, falling back to
 * `opts.defaultPath` (default `'/'`) when the input fails validation.
 *
 * Accepts:
 *   - empty / nullish → default
 *   - relative paths like `/foo/bar?x=1#frag` (leading `/` required)
 *   - absolute URLs whose origin is in `allowedOrigins`
 *
 * Rejects everything else, including:
 *   - schema-relative URLs (`//evil.example`)
 *   - anything with a backslash or a control character (tab, line break)
 *   - `javascript:`, `data:`, `mailto:`, `vbscript:` etc.
 *   - bare hostnames (`example.com/path`)
 *   - malformed URLs
 */
declare function validateSafeRedirect(input: string | null | undefined, opts?: SafeRedirectOptions): string;
/**
 * Boolean predicate form. Returns `true` when `input` would pass
 * `validateSafeRedirect` with the same options.
 */
declare function isSafeRedirect(input: string | null | undefined, opts?: SafeRedirectOptions): boolean;

/**
 * Security-headers helper for Next.js hosts.
 *
 * Returns a shape that drops directly into the `headers()` entry in
 * `next.config.ts` (or the `headers` field of a Route Handler
 * `NextResponse`). Reasonable defaults for the top-of-OWASP headers
 * — HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy,
 * X-XSS-Protection, Permissions-Policy — with knobs for the fields
 * that typically differ by app (HSTS duration, frame ancestors,
 * camera/microphone policies).
 *
 * Framework-agnostic: no imports from `next/*` so the function works
 * in Edge / Node / middleware and is trivially unit-testable.
 */
interface SecurityHeaderEntry {
    key: string;
    value: string;
}
interface BuildSecurityHeadersOptions {
    /**
     * HSTS max-age in seconds. Default `31536000` (1 year) — the value
     * required for inclusion on the HSTS preload list. Set to `0` (or
     * pass `includeHsts: false`) to opt out entirely.
     */
    hstsMaxAgeSeconds?: number;
    /** Adds the `includeSubDomains` directive to HSTS. Default `true`. */
    hstsIncludeSubDomains?: boolean;
    /**
     * Adds the `preload` directive to HSTS. Default `false` — only set
     * to `true` after you've read https://hstspreload.org and are ready
     * to commit; reversing it requires months of calendar time.
     */
    hstsPreload?: boolean;
    /** Emit the HSTS header at all. Default `true`. */
    includeHsts?: boolean;
    /**
     * Value for `X-Frame-Options`. Default `'DENY'`. Pass `'SAMEORIGIN'`
     * if your app is framed by its own subdomain. Set to `null` to
     * suppress (e.g. when you're already using `frame-ancestors` in
     * CSP). `SAMEORIGIN` accepts no host parameter; use CSP's
     * `frame-ancestors` for finer-grained framing policy.
     */
    frameOptions?: 'DENY' | 'SAMEORIGIN' | null;
    /**
     * Value for `Referrer-Policy`. Default `'strict-origin-when-cross-origin'`
     * — same as Next.js's own default, balances analytics with privacy.
     */
    referrerPolicy?: 'no-referrer' | 'no-referrer-when-downgrade' | 'origin' | 'origin-when-cross-origin' | 'same-origin' | 'strict-origin' | 'strict-origin-when-cross-origin' | 'unsafe-url';
    /**
     * Permissions-Policy directives. Pass a map of `{ feature: allowlist }`
     * where the allowlist is either an array of origins (string[]) or
     * one of the well-known tokens `'self'` / `'*'` / `'()'` (deny).
     *
     * Default: camera + microphone allowed for `'self'` only (useful
     * for the conference track); geolocation + payment denied; every
     * other common feature left unset (browsers apply their own
     * conservative defaults).
     *
     * Pass `{}` to emit an empty `Permissions-Policy: ` header (rarely
     * useful). Pass `null` to suppress the header entirely.
     */
    permissionsPolicy?: PermissionsPolicyMap | null;
    /**
     * Value for `X-Content-Type-Options`. Default `'nosniff'` — do not
     * override without a specific reason.
     */
    contentTypeOptions?: string | null;
    /**
     * Legacy `X-XSS-Protection`. Default `'0'` (disables the
     * deprecated IE/Edge filter which had known bypass issues —
     * recommended by OWASP + Next.js). Set to `'1; mode=block'` only
     * if you have a specific compliance reason.
     */
    xssProtection?: string | null;
    /**
     * Extra headers to merge into the result. Takes precedence over
     * the computed ones — useful for adding Content-Security-Policy or
     * Cross-Origin-* headers without forcing a new option for each.
     */
    extraHeaders?: SecurityHeaderEntry[];
}
type PermissionsPolicyValue = readonly string[] | 'self' | '*' | '()';
type PermissionsPolicyMap = Readonly<Record<string, PermissionsPolicyValue>>;
declare const DEFAULT_PERMISSIONS_POLICY: PermissionsPolicyMap;
/**
 * Build a reasonable-default set of security response headers in the
 * exact shape Next.js `headers()` expects.
 *
 * @example next.config.ts
 * ```ts
 * import { buildSecurityHeaders } from '@scalemule/nextjs/server'
 *
 * export default {
 *   async headers() {
 *     return [
 *       { source: '/:path*', headers: buildSecurityHeaders() },
 *     ]
 *   },
 * }
 * ```
 *
 * @example custom overrides
 * ```ts
 * buildSecurityHeaders({
 *   frameOptions: 'SAMEORIGIN',
 *   permissionsPolicy: {
 *     camera: ['https://trusted.example.com'],
 *     microphone: ['https://trusted.example.com'],
 *   },
 *   extraHeaders: [
 *     { key: 'Content-Security-Policy', value: "default-src 'self'" },
 *   ],
 * })
 * ```
 */
declare function buildSecurityHeaders(opts?: BuildSecurityHeadersOptions): SecurityHeaderEntry[];

export { CSRF_COOKIE_NAME, CSRF_HEADER_NAME, DEFAULT_PERMISSIONS_POLICY, LEDVERY_FALLBACK_SIGN_IN_METHODS, LEDVERY_NATIVE_SIGN_IN_OFF, LedverySignInMethod, OAUTH_STATE_COOKIE_NAME, ScaleMuleError, ServerConfig, SessionCookieOptions, SessionData, apiHandler, buildClientContextHeaders, buildFlagContext, buildSecurityHeaders, clearOAuthState, configureBundles, configureSecrets, createAnalyticsRoutes, createAuthMiddleware, createAuthRoutes, createLedverySignInRoutes, createNewsletterRoutes, createNotificationRoutes, createPushRoutes, encodePathSegment, errorCodeToStatus, extractClientContext, extractClientContextFromReq, generateCSRFToken, getAppSecret, getAppSecretOrDefault, getBootstrapFlags, getBundle, getCSRFToken, getLedveryNativeSignIn, getLedverySignInMethods, getMySqlBundle, getOAuthBundle, getPostgresBundle, getRedisBundle, getS3Bundle, getSmtpBundle, hasUnsafePathSyntax, invalidateBundleCache, invalidateSecretCache, isSafePathSegment, isSafeRedirect, ledveryLinkPending, newsletterRoute, prefetchBundles, prefetchSecrets, requireAppSecret, requireBundle, resolveNotificationTarget, resolvePushTarget, setOAuthState, unwrap, validateCSRFToken, validateCSRFTokenAsync, validateOAuthState, validateOAuthStateAsync, validateSafeRedirect, withAuth, withCSRFProtection, withCSRFToken };
export type { AnalyticsRoutesConfig, AnalyticsTrackingGateConfig, AuthMiddlewareConfig, AuthRoutesConfig, BuildSecurityHeadersOptions, HandlerContext, HandlerOptions, LedveryNativeSignIn, LedveryNativeSignInOptions, LedverySignInErrorCode, LedverySignInMethodsOptions, LedverySignInResult, LedverySignInRoutesConfig, LedveryUpstream, MySqlBundle, NewsletterRoutesConfig, NotificationRoutesConfig, OAuthBundle, PermissionsPolicyMap, PermissionsPolicyValue, PostgresBundle, PushRoutesConfig, PushTarget, RedisBundle, S3Bundle, SafeRedirectOptions, SecurityHeaderEntry, SmtpBundle };
