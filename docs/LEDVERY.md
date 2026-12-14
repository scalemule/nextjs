# Ledvery sign-in for @scalemule/nextjs

There are two ways to use Ledvery. A ScaleMule application (one with a `SCALEMULE_API_KEY`) uses the first.

## Sign-in for a ScaleMule application: `createLedverySignInRoutes`

People sign in at Ledvery with Google, the shared email account or Apple, and come back signed in to **your application's own ScaleMule account**, with the session in HTTP-only cookies. Your server talks to ScaleMule Auth with its API key; it never holds a Ledvery secret.

Before you start, ScaleMule staff register the application's Ledvery client and its callback `https://<your site>/api/auth/ledvery/callback`.

```ts
// app/api/auth/ledvery/[action]/route.ts
import { createLedverySignInRoutes } from '@scalemule/nextjs/server'

export const dynamic = 'force-dynamic'

export const { GET, POST } = createLedverySignInRoutes({
  origin: 'https://www.example.com',   // your public origin
  clientId: 'example-web',             // your Ledvery client id
  signInPath: '/sign-in',              // your sign-in page
  // providers: { google: 'google', apple: 'apple_web', email: 'scalemule_consumer' },  // the default buttons
  // cookies: { ... },                 // the same options you give createAuthRoutes
})
```

```tsx
// the buttons on your sign-in page: the "Secured by Ledvery" card (from 0.1.82)
import { LedverySignInCard } from '@scalemule/nextjs'
import { getLedverySignInMethods } from '@scalemule/nextjs/server'

const methods = await getLedverySignInMethods({ clientId: 'example-web' })   // in the page's server component
<LedverySignInCard methods={methods} next="/dashboard" />                     // in a client component

// or buttons of your own
import { startLedverySignIn } from '@scalemule/nextjs'

<button onClick={() => startLedverySignIn('google', { next: '/dashboard' })}>Continue with Google</button>
<button onClick={() => startLedverySignIn('email', { next: '/dashboard' })}>Continue with email</button>
```

`getLedverySignInMethods` reads which methods ScaleMule staff switched on for the client (Ledvery's public `GET /clients/<clientId>/sign-in-methods`), keeps the answer 30 seconds, and answers `['google', 'email']` when Ledvery cannot say. The card shows only those, in the order email, Facebook, Google, Apple. See the README for its props. Ledvery has no Facebook sign-in yet, and the start route refuses `provider=facebook` (`error=unavailable`).

**Phone and email inside the card (from 0.1.83).** When ScaleMule staff switch it on for the application (`PUT /v1/auth/applications/{id}/native-sign-in`), the card's first button is "Use phone or email" and nobody leaves your site:

```tsx
import { getLedverySignInMethods, getLedveryNativeSignIn } from '@scalemule/nextjs/server'

const [methods, inCard] = await Promise.all([
  getLedverySignInMethods({ clientId: 'example-web' }),
  getLedveryNativeSignIn(),                    // { email, phone, phoneCountryCodes }, kept 30 s, never throws
])
<LedverySignInCard methods={methods} inCard={inCard} appName="Example" next="/dashboard" />
```

- The person types an email address or a phone number, gets a six-digit code and is signed in. The same steps make the account the first time. No password.
- Phone codes go only to the countries the application texts (`['1']` is the United States and Canada). The Phone tab lists only those; Email opens first unless the browser's time zone is in the United States or Canada (`defaultContact` overrides).
- A new email account is then offered an optional phone number, kept unconfirmed (nobody is texted; `offerPhoneNumber={false}` turns it off).
- An address that already has an account in your application goes to the connect step (`?link=1`, below), as after Ledvery. An account with two-step verification is sent to Ledvery's password page.
- The line under the buttons says "<appName> uses Ledvery to keep your sign-in secure, so Google and Apple will ask you to continue to Ledvery."
- `onSelect('email')` runs when the person opens "Use phone or email"; `onSignedIn` gets `provider` `email` or `phone`.
- When Auth cannot say, `getLedveryNativeSignIn` answers all off and the email button opens Ledvery's page as before.

| Method | Path | What it does |
|--------|------|--------------|
| GET | `/api/auth/ledvery/start?provider=&next=` | Sends the person to Ledvery. `provider` is one of your button names (default `google`, `apple`, `email`). |
| GET | `/api/auth/ledvery/callback` | Ledvery returns the person here. Sets the session cookies and goes to `next`. |
| POST | `/api/auth/ledvery/link` | The connect step (below). JSON `{ password, mfa_code?, challenge_code?, challenge_token? }`. |
| POST | `/api/auth/ledvery/email-start` | Inside the card: emails a code. JSON `{ email }`. |
| POST | `/api/auth/ledvery/email-finish` | Inside the card: signs in. JSON `{ email, code, attempt_id, next? }`; answers `{ next, is_new_user }` with the session in cookies. |
| POST | `/api/auth/ledvery/phone-start` | Inside the card: texts a code. JSON `{ phone }` (E.164). |
| POST | `/api/auth/ledvery/phone-finish` | Inside the card: signs in. JSON `{ phone, code, attempt_id, next? }`. |
| POST | `/api/auth/ledvery/phone-number` | Keeps a phone number with the signed-in person's account, unconfirmed. JSON `{ phone }`. |

**What your sign-in page must handle**

- `?error=<code>&next=<path>`: show a message and the buttons again. Codes: `unavailable` (try again), `expired` (the sign-in took too long or began in another browser), `cancelled` (the person closed Ledvery), `denied` (the account may not sign in), `mfa_required` (the account has a second step; sign in with its password).
- `?link=1`: the address already has an account in your application that Ledvery is not connected to yet. Show this step only when `ledveryLinkPending(await cookies())` (from `@scalemule/nextjs/server`) is true. Ask for that account's password and call `connectLedveryAccount({ password })` from `@scalemule/nextjs`. It never throws; its `status` says what to show:
  - `signed_in`: load `next` in full (`window.location.assign(next)`).
  - `code_required`: ScaleMule emailed a 6-digit code because the address was never confirmed. Ask for it and call again with `emailCode` and the `emailCodeToken` you were given.
  - `mfa_required`: ask for the authenticator or backup code and call again with `mfaCode`.
  - `refused`: wrong password or code. `expired`: start the sign-in again. `account_changed`: someone signed in here in another tab. `rate_limited`, `unavailable`: try later.
  - Offer "Forgot password?" on this step; a new password works here.
- A person whose account was made with "Continue with Google" directly is recognised by the same Google account and is not shown this step. If they were signed in at Ledvery more than ten minutes ago, the routes send them through Google once more first (ScaleMule answers `LINK_REQUIRED` with the method `sign_in_again`); you do nothing for this.

`onSignedIn({ userId, isNewUser, isNewLink, provider }, request)` runs after the session is set, for your own follow-up. A failure there does not undo the sign-in. It may return `{ cookies: ['name=value; Path=/; Max-Age=600'] }` to send cookies of your own with the answer, for example so the next page can report a new sign-up to your analytics.

`next` accepts same-origin paths only; pass `returnTo` for a stricter rule.

## Ledvery as a plain OpenID Connect provider: `createLedveryRoutes`

Drop-in OIDC integration for Next.js apps that use Ledvery as an identity provider and keep a Ledvery session of their own (no ScaleMule account behind it).

For the full Ledvery guide set, see:
https://github.com/scalemule/ledvery/tree/main/docs

## Quick Start

### 1. Install

```bash
npm install @scalemule/nextjs@latest
```

### 2. Create the route handler

```ts
// app/api/auth/ledvery/[...action]/route.ts
import { createLedveryRoutes } from '@scalemule/nextjs/server/ledvery'

export const { GET, POST } = createLedveryRoutes({
  issuer: process.env.NEXT_PUBLIC_LEDVERY_ISSUER!,
  clientId: process.env.LEDVERY_CLIENT_ID!,
  clientSecret: process.env.LEDVERY_CLIENT_SECRET!,
  redirectUri: `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/ledvery/callback`,
  postLoginRedirect: '/dashboard',
  postLogoutRedirect: '/',
})
```

### 3. Environment variables

```env
# Public (safe in browser bundle)
NEXT_PUBLIC_LEDVERY_ISSUER=https://id.ledvery.com

# Server-only (never in NEXT_PUBLIC_*)
LEDVERY_CLIENT_ID=your-client-id
LEDVERY_CLIENT_SECRET=your-client-secret
```

## Routes

| Method | Path | Behavior |
|--------|------|----------|
| GET | `/api/auth/ledvery/login` | `302` to Ledvery `/authorize` and sets flow cookies |
| GET | `/api/auth/ledvery/callback` | Exchanges code, then `302` to a validated `returnTo` cookie when present, otherwise `postLoginRedirect` |
| GET | `/api/auth/ledvery/session` | 200 JSON `{session: LedverySessionDTO \| null}` |
| GET | `/api/auth/ledvery/logout` | Clears cookies, then redirects |

## Configuration

```ts
interface LedveryRoutesConfig {
  issuer: string              // Ledvery issuer URL
  clientId: string            // OIDC client ID
  clientSecret?: string       // OIDC client secret (omit for public clients)
  redirectUri: string         // Must match registered redirect_uris
  defaultScope?: string       // Default: 'openid email profile'
  postLoginRedirect?: string  // Default: '/'
  postLogoutRedirect?: string // Default: '/'
  cookies?: SessionCookieOverrides
  storeAccessToken?: boolean  // Default: false (see cookie size note)
  fetch?: typeof fetch        // Override fetch for proxies/edge runtimes
  gatewayUrl?: string         // Optional ScaleMule gateway base URL for RP logout
}
```

## Session Shape

`GET /session` returns:

```json
{
  "session": {
    "sub": "user-uuid",
    "email": "user@example.com",
    "email_verified": true,
    "name": "Jane Doe",
    "idp": "google",
    "expiresAt": "2026-04-28T01:00:00.000Z"
  }
}
```

Or `{ "session": null }` when not authenticated or expired.

## Reading the session server-side

```ts
import { getLedverySession } from '@scalemule/nextjs/server'

export async function GET(request: Request) {
  const session = getLedverySession(request)
  if (!session) return Response.json({ error: 'unauthenticated' }, { status: 401 })
  // session.claims contains the decoded ID token claims
}
```

## Cookie Design

**Flow cookies** (10-minute TTL, cleared after callback):
- `sm_ledvery_state` - CSRF protection
- `sm_ledvery_pkce_verifier` - PKCE S256 verifier
- `sm_ledvery_nonce` - replay protection

**Session cookies** (1-hour cap):
- `sm_ledvery_id_token` - serialized claims plus expiry
- `sm_ledvery_access_token` - raw access token (opt-in only)

All cookies are `httpOnly`, `sameSite=lax`, and `secure` in production.

### Cookie Size

`storeAccessToken` defaults to `false`. With only the ID token claims, the
session cookie is typically under 1 KB. Enabling `storeAccessToken` adds the
raw access token (~1-2 KB), which can push total cookies to 3-4 KB. Some CDNs
cap at 4 KB per cookie. Only enable if you need to call Ledvery's `/userinfo`
endpoint server-side.

## Ledvery Session vs. ScaleMule Session

This SDK creates a **Ledvery session** (`sm_ledvery_*` cookies), NOT a
ScaleMule session (`sm_session`). Apps that need ScaleMule auth should continue
using `createAuthRoutes()`. Mapping a Ledvery session into a ScaleMule session
is a separate integration concern.

## Limitations

- **Logout behavior depends on `gatewayUrl`.** When `gatewayUrl` is configured,
  `/logout` clears the local Ledvery cookies and redirects through
  `/v1/auth/oauth/ledvery/logout`, optionally passing `id_token_hint`. Without
  `gatewayUrl`, logout is local-only and redirects straight to
  `postLogoutRedirect`.
- **Refresh tokens require `offline_access`.** The core SDK supports
  `refreshSession()`, but this BFF currently exposes only `login`, `callback`,
  `session`, and `logout`.
- **No pure-browser mode.** This SDK requires a server-side BFF. Pure SPA apps
  need their own backend or a future browser-only integration.
