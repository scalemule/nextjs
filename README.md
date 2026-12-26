# @scalemule/nextjs

ScaleMule SDK for Next.js applications.

For persistent article playback, a bottom player bar, listening queues and an
opt-in player window that survives navigation across publications, see the
[network audio integration guide](docs/network-audio.md).

Server-side authentication with HTTP-only cookies, CSRF protection, webhook handling, secrets management, and client-side hooks.

## Install

```bash
npm install @scalemule/nextjs
```

## Auth in 6 Lines

```ts
// app/api/auth/[...scalemule]/route.ts
import { createAuthRoutes } from '@scalemule/nextjs/server'

export const { GET, POST, PUT, DELETE, PATCH } = createAuthRoutes()
```

This creates all auth endpoints automatically:
- `POST /api/auth/register` — register + set HTTP-only cookie
- `POST /api/auth/login` — login + set HTTP-only cookie
- `POST /api/auth/logout` — logout + clear cookie
- `GET /api/auth/me` — get current user
- `POST /api/auth/forgot-password` — request password reset
- `POST /api/auth/reset-password` — reset password
- `POST /api/auth/verify-email` — verify email
- `POST /api/auth/resend-verification` — resend verification (session or email-only)
- `POST /api/auth/refresh` — refresh session
- `PATCH /api/auth/me` — update profile
- `DELETE /api/auth/me` — delete account

API keys never reach the browser. Session tokens are HTTP-only cookies.

Need the cookie/header lifecycle or the proxy-vs-direct decision tree? See [`docs/AUTH_PROXY_PATTERN.md`](./docs/AUTH_PROXY_PATTERN.md).

## Adaptive sign-in and password recovery

From 0.1.51, `useAuth().login()` handles email security challenges and enrolled MFA
through the provider's shared verification dialog. Existing login forms need no
challenge implementation. A session cookie is set only after verification succeeds.
Codes can be retried or resent; users can cancel or follow the password recovery link.

Set `passwordRecoveryUrl` on `ScaleMuleProvider` if your forgot-password page is not
`/auth/forgot-password`. For custom UI, pass an async `onSecurityChallenge` callback
that returns the entered code, `"resend"`, or `null` to cancel.

Before enabling `adaptive_email_challenges_enabled` in the application's auth settings,
deploy this SDK version to every login client and verify email delivery. The setting is
server-controlled; older clients default to observation of soft risk signals. Existing
account restrictions, abuse limits, and required MFA policies continue to apply.
Required MFA enrollment for users without a configured factor is a separate flow.

Configure the application's `public_auth_base_url` to its own auth pages, for example
`https://yourdomain.com/auth`. Configure a verified sending domain separately in
communication settings, for example `noreply@email.yourdomain.com`. The sending domain
does not determine where recovery links land. Publish SPF, DKIM, and DMARC records and
verify delivery before enabling the domain.

Your public `/auth/reset-password` page calls `useAuth().resetPassword(token, newPassword)`. Keep this page accessible even when an old session cookie exists;
set `Referrer-Policy: no-referrer` and `Cache-Control: no-store`. After success the SDK
clears the browser session and removes the reset token from the URL. The backend
invalidates other sessions and grants one subsequent password login relief from soft
risk checks for 30 minutes; it does not bypass enrolled MFA or account suspension.

## Sign-in through Ledvery: the "Secured by Ledvery" card

`createLedverySignInRoutes` (see [`docs/LEDVERY.md`](./docs/LEDVERY.md)) signs people in through Ledvery
with Google, Apple or email and ends in your application's own session. The card is its buttons:

```tsx
// app/sign-in/page.tsx (server component)
import { getLedverySignInMethods } from '@scalemule/nextjs/server'
import SignInButtons from './SignInButtons'

export const dynamic = 'force-dynamic'

export default async function SignInPage() {
  // Which methods ScaleMule staff switched on for this client; kept 30 s, never throws.
  const methods = await getLedverySignInMethods({ clientId: 'example-web' })
  return <SignInButtons methods={methods} />
}
```

```tsx
// app/sign-in/SignInButtons.tsx
'use client'
import { LedverySignInCard, type LedverySignInMethod } from '@scalemule/nextjs'

export default function SignInButtons({ methods }: { methods: LedverySignInMethod[] }) {
  return (
    <LedverySignInCard
      methods={methods}            // shown as email, Facebook, Google, Apple
      inCard={inCard}              // from getLedveryNativeSignIn(): phone and email inside the card
      appName="Example"            // for the line under the buttons
      next="/dashboard"            // default: the current page
      theme="light"                // or "dark"
      surface="#FFFFFF"            // the colour behind the card (default: the plain colour it sits on)
      onSelect={(method) => track('sign_in_started', { method })}  // runs before the browser leaves
    />
  )
}
```

- Each button is a link to `<basePath>/start?provider=<method>&next=<next>` (`basePath` default `/api/auth/ledvery`,
  or pass `startHref(method)`). When the person picks one, the card runs `onSelect` (return `false` or throw to stay),
  adds the visitor id so a new account is credited to the visit, and sends the browser on.
- `disabled` turns every button off. `footnote` replaces the line under the buttons (`null` for none); by default it
  says the application uses Ledvery to keep sign-in secure, and which of Facebook, Google and Apple will ask the
  person to continue to Ledvery.
- With `inCard` on (ScaleMule staff switch it per application), the first button is "Use phone or email": a
  six-digit code by email, or by text to the countries the application texts, signs the person in without leaving
  the site. See `docs/LEDVERY.md`.
- The card styles itself and needs none of your CSS; it takes the page's font. Render it from a client component.
- `getLedverySignInMethods({ clientId, issuer? })` reads Ledvery's public
  `GET /clients/<clientId>/sign-in-methods` (`issuer` default `SCALEMULE_LEDVERY_ISSUER`, else `https://api.ledvery.com`).
  When Ledvery does not answer within 1.5 s, answers an error or something unreadable, it returns `['google', 'email']`
  and logs one warning per kind of failure.
- The start route maps `apple` to Ledvery's Apple sign-in by default. Ledvery has no Facebook sign-in yet:
  `provider=facebook` returns the person to the sign-in page with `error=unavailable`.

## Environment Variables

```bash
# .env.local
SCALEMULE_API_KEY=sk_prod_xxx    # server-only, no NEXT_PUBLIC_ prefix
SCALEMULE_ENV=prod               # 'dev' | 'prod'
SCALEMULE_COOKIE_DOMAIN=.yourdomain.com  # optional, for subdomain sharing
```

## Auth Route Options

```ts
export const { GET, POST, PUT, DELETE, PATCH } = createAuthRoutes({
  // CSRF validation (recommended for production)
  csrf: true,

  // Cookie configuration
  cookies: {
    domain: '.yourdomain.com',    // share across subdomains
    maxAge: 30 * 24 * 60 * 60,    // 30 days
  },

  // Lifecycle hooks
  onRegister: async (user) => { /* post-registration logic */ },
  onLogin: async (user) => { /* post-login logic */ },
  onLogout: async () => { /* cleanup */ },
})
```

## Webhooks in 10 Lines

```ts
// app/api/webhooks/scalemule/route.ts
import { createWebhookHandler } from '@scalemule/nextjs/server/webhooks'

export const POST = createWebhookHandler({
  secret: process.env.SCALEMULE_WEBHOOK_SECRET,
  onEvent: {
    'storage.file.uploaded': async (event) => {
      console.log('File uploaded:', event.data.file_id)
    },
    'video.transcoding.completed': async (event) => {
      console.log('Video ready:', event.data.video_id)
    },
  },
})
```

HMAC-SHA256 signature verification and 5-minute replay protection included.

## 1-Line Auth Export

For zero-config auth (reads from env vars):

```ts
// app/api/auth/[...scalemule]/route.ts
export { GET, POST, PUT, DELETE, PATCH } from '@scalemule/nextjs/server/auth'
```

## Proxy Mode (keep API keys server-side)

If you don't want a real ScaleMule API key in browser bundles, run the SDK in **proxy mode**: pass the literal sentinel string `'proxy-mode'` as `apiKey` and route all server-bound traffic through Next.js routes that hold the real `SCALEMULE_API_KEY` server-side. **Both** the auth route and the analytics route are required — without the analytics route, every `trackEvent` / `trackPageView` silently 401s against the gateway and the dashboard reads empty.

```ts
// app/api/auth/[...scalemule]/route.ts
export { GET, POST, PUT, DELETE, PATCH } from '@scalemule/nextjs/server/auth'
```

```ts
// app/api/analytics/event/route.ts
import { NextRequest } from 'next/server'
import { createAnalyticsRoutes } from '@scalemule/nextjs/server'

const { POST: handler } = createAnalyticsRoutes({ simpleProxy: true })

export const dynamic = 'force-dynamic'
export function POST(req: NextRequest, ctx: { params: Promise<Record<string, string | string[]>> }) {
  return handler(req, ctx)
}
```

```tsx
// app/layout.tsx
<ScaleMuleProvider
  apiKey="proxy-mode"
  applicationId={process.env.SCALEMULE_APP_ID}
  environment="prod"
  gatewayUrl="https://api.scalemule.com"
  authProxyUrl="/api/auth"
  analyticsProxyUrl="/api/analytics/event"
>
  {children}
</ScaleMuleProvider>
```

If `apiKey="proxy-mode"` is set without `analyticsProxyUrl` (and no `publishableKey`), `useAnalytics` emits a one-time dev console warning — that exact misconfig caused a silent-empty dashboard in production for one customer (Gistyo, app ID `019dda2a-c7d9-75a1-9258-12e4c48f1499`).

## Client-Side Provider

```tsx
// app/layout.tsx
import { ScaleMuleProvider } from '@scalemule/nextjs'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html>
      <body>
        <ScaleMuleProvider
          apiKey={process.env.NEXT_PUBLIC_SCALEMULE_API_KEY!}
          environment={process.env.NEXT_PUBLIC_SCALEMULE_ENV as 'dev' | 'prod'}
        >
          {children}
        </ScaleMuleProvider>
      </body>
    </html>
  )
}
```

## Client-Side Hooks

### `useAuth()`

```tsx
'use client'
import { useAuth } from '@scalemule/nextjs'

function LoginPage() {
  const { login, register, logout, user, loading, isAuthenticated, error } = useAuth()

  const handleLogin = async () => {
    await login({ email, password })
  }
}
```

### `useMedia()` — recommended for image / video / audio uploads

One hook covers every MIME type, defaults to private, and auto-routes images
through the photo pipeline (optimization, transform breakpoints) and videos
through the video pipeline (HLS transcoding). Drop the result `file_id` into
a chat message or render it with `<ScaleMuleMedia />` and progressive
enhancement just works.

```tsx
import { useMedia, ScaleMuleMedia } from '@scalemule/nextjs'

function Composer({ conversationId }: { conversationId: string }) {
  const { upload, uploading } = useMedia()

  async function handleFile(file: File) {
    const result = await upload(file)
    // result.file_id is private by default; post the message with it.
    await postMessage({ conversationId, attachments: [{ file_id: result.file_id }] })
  }

  return <input type="file" disabled={uploading} onChange={(e) => handleFile(e.target.files![0])} />
}

function Attachment({ fileId, conversationId, mimeType }: {
  fileId: string; conversationId: string; mimeType: string
}) {
  // <ScaleMuleMedia /> uses useFileStatus internally; with conversationId
  // it subscribes to the conversation channel for live optimize/transcode
  // updates instead of polling.
  return (
    <ScaleMuleMedia
      fileId={fileId}
      mimeType={mimeType}
      conversationId={conversationId}
    />
  )
}
```

See [`docs/MEDIA-UPLOADS.md`](https://github.com/scalemule/scalemule-repos/blob/main/docs/MEDIA-UPLOADS.md)
for the full decision tree (which hook for which app, fast/safe policy modes,
private vs public visibility, anti-patterns).

### `useFileStatus()` — read-side progressive enhancement

```tsx
import { useFileStatus } from '@scalemule/nextjs'

// Chat surface — subscribe to the conversation channel for push updates.
const { status, isReady } = useFileStatus({ fileId, conversationId })

// Non-chat — pull-only with optional polling.
const { status, isReady } = useFileStatus({ fileId, pollIntervalMs: 2000 })
```

### `useContent()` — generic file uploads (legacy)

> **Deprecated for chat / progressive media.** Use `useMedia()` instead.
> `useContent()` remains available for plain non-image/video file lists
> (documents, downloads). It does not auto-route through the photo/video
> pipelines and does not enforce private-by-default for chat surfaces.

```tsx
import { useContent } from '@scalemule/nextjs'

function Gallery() {
  const { files, upload, loading, uploadProgress, refresh, remove } = useContent({ autoFetch: true })

  const handleUpload = async (file: File) => {
    await upload(file, {
      onProgress: (pct) => console.log(`${pct}%`),
    })
  }
}
```

### `useUser()`

```tsx
import { useUser } from '@scalemule/nextjs'

function Settings() {
  const { profile, update, changePassword, changeEmail, deleteAccount, exportData } = useUser()
}
```

### `useRealtime()`

```tsx
import { useRealtime } from '@scalemule/nextjs'

function LiveUpdates() {
  const { status, subscribe } = useRealtime({ autoConnect: true })

  useEffect(() => {
    const unsub = subscribe('notifications', (data) => {
      console.log('New notification:', data)
    })
    return () => unsub()
  }, [subscribe])
}
```

## Server Client

For server-side operations beyond auth (API routes, server components, server actions):

```ts
import { createServerClient } from '@scalemule/nextjs/server'

const sm = createServerClient()

// Storage
const { data } = await sm.storage.getViewUrl(fileId)

// Auth (with session token)
const { data: user } = await sm.auth.me(sessionToken)

// Secrets
const secret = await sm.secrets.get('STRIPE_KEY')

// Vault bundles
const db = await sm.bundles.get('database/primary')
```

## CSRF Protection

### Middleware Setup

```ts
// middleware.ts
import { generateCSRFToken, CSRF_COOKIE_NAME } from '@scalemule/nextjs/server'
import { NextResponse } from 'next/server'

export function middleware(request) {
  const response = NextResponse.next()

  if (!request.cookies.get(CSRF_COOKIE_NAME)) {
    const token = generateCSRFToken()
    response.cookies.set(CSRF_COOKIE_NAME, token, {
      httpOnly: false,  // must be readable by JS
      sameSite: 'strict',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    })
  }

  return response
}
```

### Enable in Auth Routes

```ts
export const { GET, POST, PUT, DELETE, PATCH } = createAuthRoutes({
  csrf: true,  // validates x-csrf-token header against cookie
})
```

### Client-Side

```ts
// Read CSRF token from cookie and include in requests
const csrfToken = document.cookie.match(/sm_csrf=([^;]+)/)?.[1]

fetch('/api/auth/login', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-csrf-token': csrfToken,
  },
  body: JSON.stringify({ email, password }),
})
```

## Secrets & Vault

```ts
import {
  getAppSecret,
  requireAppSecret,
  getMySqlBundle,
  getRedisBundle,
  getS3Bundle,
  getOAuthBundle,
  getBundle,
} from '@scalemule/nextjs/server'

// Simple secrets
const apiKey = await getAppSecret('STRIPE_API_KEY')
const required = await requireAppSecret('WEBHOOK_SECRET')  // throws if missing

// Typed bundles
const db = await getMySqlBundle('database/primary')     // { host, port, user, password, database, connectionUrl }
const redis = await getRedisBundle('cache/main')        // { host, port, password, connectionUrl }
const s3 = await getS3Bundle('storage/uploads')         // { bucket, region, access_key_id, secret_access_key }
const oauth = await getOAuthBundle('google')            // { client_id, client_secret, redirect_uri }

// Generic bundle
const stripe = await getBundle<{ api_key: string; webhook_secret: string }>('external/stripe')
```

Secrets are cached for 5 minutes. Configure with `configureSecrets({ cacheTtlMs, noCache })`.

## Testing

```tsx
import { MockScaleMuleProvider, createMockUser, createMockFile } from '@scalemule/nextjs/testing'
import { render, screen } from '@testing-library/react'

test('shows user name', () => {
  render(
    <MockScaleMuleProvider user={createMockUser({ full_name: 'Jane' })}>
      <ProfilePage />
    </MockScaleMuleProvider>
  )
  expect(screen.getByText('Jane')).toBeInTheDocument()
})
```

## License

MIT - ScaleMule Inc.

### Shared audio player

```tsx
import { AudioPlayer } from '@scalemule/nextjs/audio'
import '@scalemule/nextjs/audio.css'

<AudioPlayer
  audioKey={article.id}
  audio={{ url: article.audio.url, duration_ms: article.audio.duration_ms }}
  variant="compact"
  label="Listen to this story"
/>
```

`AudioPlayer` has three layouts using one playback controller:

- `waveform` (default): full article player; displays real supplied `waveform_peaks`, or a progress track when peaks are unavailable.
- `compact`: narration label, elapsed time, explicit remaining time, seek track and speed control. Suited to news articles.
- `inline`: play/pause, elapsed/remaining time and speed for a story list.

The CSS is shared and framework-independent; import it once in your app layout. The audio entry point preserves `use client` in both ESM and CJS and imports only React at runtime. It requires neither `ScaleMuleProvider` nor an API key. Existing `NarrationPlayer` exports/props remain supported unchanged.

Defaults: no autoplay, `preload="none"`, one recording playing per document, and a persisted speed under `scalemule:audio:playback-rate`. Set `playbackRateStorageKey={null}` to disable storage, `exclusivePlayback={false}` to allow simultaneous players, or `preload="metadata"` for eager duration discovery. Supplying `duration_ms` shows remaining time without fetching media. Elapsed time stays on the recording's timeline; remaining time accounts for playback speed. Native range inputs support keyboard and touch seeking; both played/remaining contrast and the seek handle identify progress.

For signed URLs, supply `onRefresh(signal)` returning a fresh `AudioPlayerSource`. Pass the signal to your application's fetch request. The controller refreshes near expiry only on a play attempt, deduplicates concurrent requests, attempts automatic recovery at most once per play attempt, and preserves position after metadata loads. `showRefreshButton` exposes a manual retry. Refresh callbacks should use a bounded request timeout. The player never fetches a platform endpoint itself, and never generates audio. Keep auth/tenant authorization in the host application's server route; only return a reader-authorized media URL. Change `audioKey` when the article changes to abort stale refreshes and reset position.

Customize `--sm-audio-accent`, `--sm-audio-ink`, `--sm-audio-muted`, `--sm-audio-track`, and `--sm-audio-wave` on `className` or `style`, retaining accessible contrast. Default accent/track contrast is over 4:1. Keep the player outside a navigation link; links and playback controls need separate interaction targets.

This patch adds reusable presentation and bounded playback recovery. It does not change media storage, transcoding, TTS generation or entitlement enforcement.


### Cookie-only browser sessions

`ScaleMuleProvider` with `authProxyUrl` and `createAuthRoutes()` now keep the
session token exclusively in HTTP-only cookies. Auth JSON returns identity and
`authenticated`, never `sessionToken`. The provider clears credentials persisted
by older SDKs and sends data calls through `<authProxyUrl>/client`. Realtime uses
30-second, single-use WebSocket tickets; it never receives the session token.

Export **GET, POST, PUT, PATCH, DELETE** from your auth catch-all route. Set
`NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY` (or the factory's `publishableKey`) and use
the same `NEXT_PUBLIC_SCALEMULE_GATEWAY_URL` as the browser provider. This preserves
WebSocket ticket routing when server auth uses a dedicated cell gateway. The data
proxy uses only the publishable key plus the cookie session, rejects cross-origin
requests, and never forwards a browser-supplied credential or internal header.

The data proxy forwards a fixed list of services (storage, photos, videos, audio,
chat, realtime, billing, flags, notifications, search, data, forms and a few more).
If your pages call another gateway service, name it yourself; the default is none:

```ts
export const { GET, POST, PUT, PATCH, DELETE } = createAuthRoutes({
  // The part after /v1/. Lower-case letters, digits and hyphens.
  browserServices: ['agent-projects', 'workspaces', 'agents'],
})
```

Name only what your pages call: every operation the gateway lets a signed-in
person perform on a named service becomes reachable from your pages. `auth`,
`admin`, `internal`, `vault`, `secrets`, `identity` and `ops` are always refused,
and a refused or malformed name throws when the routes are created. A service
that is not on either list answers 404 and is never forwarded.

For an app directly behind an AWS ALB in append mode, set
`createAuthRoutes({ clientContext: { trustedIpHeader: 'x-forwarded-for' } })`.
This attests only the final ALB-added hop and ignores `X-Real-IP` and CDN headers.
Choose a different header only when your actual ingress overwrites it and direct
access to the origin is restricted. The legacy automatic context helper is kept
for existing Hosting ingress integrations; it is not a trust-boundary detector.

Custom authentication callbacks must set cookies with `withSession`, return user
identity, and refresh `/api/auth/me` in the browser. Do not return a session token
in JSON, HTML, postMessage, or browser storage. Direct/native SDK authentication
and member-auth providers continue to use their existing token transport.
An explicit temporary compatibility mode, `sessionMode: 'bearer'`, exists on both
provider and route factory for applications migrating custom transports; it
exposes the session to JavaScript and should not be used for new browser apps.

The built-in sign-in dialog inherits the host's theme through `--sm-security-text`,
`--sm-security-background`, `--sm-security-border`, and `--sm-security-accent`.


For OAuth popups authenticating embedded frames, call
`createServerClient().auth.createSessionHandoff(sessionToken, audience)` only in
the server callback after successful OAuth. Send its `code` to the exact opener
origin. The iframe posts `{ code }` to `<authProxyUrl>/handoff/exchange` and then
refreshes `/me`. Configure the factory's fixed `handoffAudience` and
`cookies: { partitioned: true, sameSite: 'none', secure: true }`. This same cookie policy governs login, handoff, rotation and logout. Codes last
60 seconds, are tenant/audience-bound, consume atomically once, and cannot recover
a revoked session. The platform requires the customer's secret API key to issue
or consume them. Never expose a generic browser endpoint for issuing codes from
an existing cookie, and never place the session itself in a popup payload.

### Returning visitors and campaigns

Mount `<LedveryArrival />` from `@scalemule/nextjs` in your client layout to capture an arrival before navigation to the sign-in page. The card also checks on mount. A recognized Facebook, Google or Apple campaign or referral moves only that available provider to the top. Other buttons keep their relative order. Absent a signal the order stays familiar. The card never submits automatically. Use `utm_source=facebook`, `google` or `apple` for campaigns. Ambiguous click IDs have no effect.

The host retains just the first provider and an expiry for 30 days. The matching sign-in routes set a separate host-only, script-readable 30-day provider hint on successful sign-in. This drives "Last used" and the phone/email tab. Neither hint carries a user ID or grants access. A new campaign can promote a different method without losing that badge. No cross-domain preference tracking. Call `forgetLedveryPreferences()` on shared devices. For fixed order, omit the arrival component and pass `adaptive={false}`. The issuer policy and the configured server routes must both allow each displayed method.

During account recovery, `recoveryMethod` moves a method to the front. Set `recoveryMethodIsLastUsed` only if your server identified it from the account’s latest successful sign-in. The card then shows one “Last used” badge for that account instead of the browser hint. This setting never writes browser history. Leave it off for recommendations, campaign attribution and incomplete attempts.

### Client-rendered login pages

Set `discoverMethods: true` in `createLedverySignInRoutes` and mount `<LedveryAppCard appName="Example" next="/account" />` in the client. This opts the routes into Facebook support. An explicit server provider map still restricts the choices. The component reads the same-origin methods endpoint and includes email only when in-card code delivery is enabled. Use `contactOnly` in embedded webviews that cannot open provider consent. Keep application-specific ownership checks and return paths in the route. For server-rendered choices, continue using `LedverySignInCard` directly.
