# Changelog

## 0.1.102

- The web card uses the same interactive component as standalone React apps through `@scalemule/ledvery-react/card`. The Next.js exports retain visitor attribution.
- Use `LedveryAppCard` with method discovery, or pass confirmed `inCard` capabilities to `LedverySignInCard`. Missing capabilities hide credential methods. Two-step challenges stay in the app.
- Regional SMS discovery accepts an explicitly trusted visitor address and bypasses the application cache. Shared calling codes retain the eligible country.

## 0.1.101

- The "Secured by Ledvery" card also takes the colour of a panel that is almost solid (90% or more), not only of a fully solid one.

## 0.1.100

- **The "Secured by Ledvery" card looks the same on every site.** A page that styles all its buttons, links, titles or fields inside a wrapper (`.page button { … }`) outranked the card's own rules: dark icons on dark buttons, a filled shape in place of the Back arrow. The page's element rules are now taken back inside the card, and the card's own rules rank above them. The application's own `password.form` keeps the page's rules for its fields and buttons; plain text in it takes the card's size and colour.
- To restyle a part of the card on purpose, name its class and add `!important`. An existing override without it no longer applies. A `className` given to the card still sets its margin, width and display.
- `surface` is optional in practice: when it is not given, the card takes the plain colour it sits on, so there is no white box behind "Secured by" on a coloured panel. Where the theme's text would not read on that colour (a light card on a dark page), "Secured by" sits on a rounded tab of the card's own colour. A picture, gradient or see-through background still uses white (light) or `#14161B` (dark).
- The Ledvery logo's "e", "d" and "e" are drawn with their holes open.

## 0.1.86

- Account password and email changes use the Auth service's current routes. Failed credential checks no longer trigger a refresh and retry.
- Call `useUser().prepareDataExport()`, sign in again to the same account within ten minutes, then call `exportData()` to get a temporary JSON download URL. This requires App Router cookie sessions and CSRF. Revoke the URL after downloading. Exports include account, session and linked provider data.
- The cookie proxy can request the public Storage media policy with its publishable key before sign-in.

## 0.1.85

- App Router and Pages Router use the shared SDK address validator. Compressed IPv6 visitor addresses now reach the gateway. A configured ingress header still takes precedence over all other address sources, and a missing or malformed final hop sends no visitor address.
- Analytics routes now accept the same optional `clientContext.trustedIpHeader` setting as authentication. Flag evaluation and forwarded analytics then use the same visitor address.

## 0.1.83

- **Phone and email sign-in inside the "Secured by Ledvery" card.** With `inCard` from the new `getLedveryNativeSignIn()` (`@scalemule/nextjs/server`), the card's first button is "Use phone or email": the person types an address or a number, gets a six-digit code and is signed in without leaving the site. Phone codes go only to the countries the application texts (the United States and Canada by default); Email opens first elsewhere (by the browser's time zone; `defaultContact` overrides). A new email account is offered an optional phone number, kept unconfirmed (`offerPhoneNumber`). An address with an account here goes to the connect step; a two-step account to Ledvery's password page. ScaleMule staff switch it per application (`PUT /v1/auth/applications/{id}/native-sign-in`); off by default, and without `inCard` the card works as before.
- **New routes of `createLedverySignInRoutes`:** `POST email-start`, `email-finish`, `phone-start`, `phone-finish` and `phone-number`, JSON from the application's own pages only. A finish sets the session in HTTP-only cookies and runs `onSignedIn` with `provider` `email` or `phone`.
- **The card's order and line.** Buttons now come as email (or "Use phone or email"), Facebook, Google, Apple. The default line under them says the application uses Ledvery to keep sign-in secure (`appName`), and which of Facebook, Google and Apple will ask to continue to Ledvery. `getLedverySignInMethods` answers in the same order.
- **Ledvery's logo is a fifth larger** on the card's edge (91 x 36), with "Secured by" at 13 px.

## 0.1.82

- **The "Secured by Ledvery" sign-in card.** `LedverySignInCard` from `@scalemule/nextjs` shows the buttons of `createLedverySignInRoutes` in one tray, with a lock, "Secured by" and the Ledvery logo on its top edge and one line under the buttons. Props: `methods` (shown in the order Google, Apple, Facebook, email; unknown names ignored), `theme` (`light` or `dark`), `surface` (the colour behind the card), `next`, `basePath`, `startHref`, `onSelect` (runs before the browser leaves; return `false` or throw to stay), `disabled`, `footnote`, `className`. Each button is a real link to the start route; the card adds the visitor id when the person picks one, as `startLedverySignIn` does, and shows which button is working. It styles itself (scoped class names and CSS variables) and needs none of the application's CSS. Render it from a client component.
- **`getLedverySignInMethods({ clientId, issuer? })`** from `@scalemule/nextjs/server` reads which sign-in methods Ledvery offers for the client (`GET <issuer>/clients/<clientId>/sign-in-methods`, issuer default `SCALEMULE_LEDVERY_ISSUER`, else `https://api.ledvery.com`), so a change ScaleMule staff make shows within a minute. It keeps each client's answer for 30 seconds, waits at most 1.5 seconds, and never throws: on an error status, a network failure or timeout, or an unreadable answer it returns `['google', 'email']` and logs one warning per kind of failure until Ledvery answers again.
- **The start route offers Apple by default.** `createLedverySignInRoutes` without `providers` now maps `provider=apple` to Ledvery's `apple_web` sign-in (the default is `{ google, apple, email }`). Ledvery has no Facebook sign-in yet: `provider=facebook` is refused like any unknown button (`error=unavailable`). Google and email work as before, and an application that passes its own `providers` is unchanged.

## 0.1.81

- Republish of 0.1.80 built from source. The 0.1.80 package on npm was packed from a stale `dist/` and lacks `createLedverySignInRoutes`, `connectLedveryAccount` and `browserServices`; do not use it.

## 0.1.80

- **An application can name extra services for its cookie-only data proxy.** With cookie-only sessions, browser data calls go through `<authProxyUrl>/client`, which forwards a fixed list of services (storage, photos, chat, billing and so on). An application whose pages call another gateway service, for example a dashboard that uses `/v1/agent-projects`, `/v1/workspaces` and `/v1/agents`, had to stay on `sessionMode: 'bearer'`, with the session token readable by JavaScript. Now it lists those services itself: `createAuthRoutes({ browserServices: ['agent-projects', 'workspaces', 'agents'] })`. The default is none, so nothing changes for an application that does not set it, and one application's list opens nothing for another.
  - The same checks apply as for the built-in services: same-origin request, the application's publishable key, a signed-in cookie session, safe path segments, and only the publishable key plus the person's session are sent upstream.
  - Names are the part after `/v1/`: lower-case letters, digits and hyphens. `auth`, `admin`, `internal`, `vault`, `secrets`, `identity` and `ops` are always refused (`REFUSED_BROWSER_SERVICES`). A refused or malformed name throws when the routes are created, so the mistake shows at build or start-up. If a bad list still reaches the proxy, every proxy call answers 503 `BROWSER_SERVICES_INVALID` and nothing is forwarded.
  - Name only what your pages call: every operation the gateway lets a signed-in person perform on a named service becomes reachable from your pages. Export `PUT` from the auth catch-all route if your pages send `PUT`.
- No other change.

## 0.1.79

- **Sign-in through Ledvery in one route file.** `createLedverySignInRoutes({ origin, clientId })` from `@scalemule/nextjs/server` gives an application "Continue with Google", "Continue with email" and (where it is set up) Apple through Ledvery, ending in the application's own ScaleMule session in HTTP-only cookies. Mount it at `app/api/auth/ledvery/[action]/route.ts`. It replaces the route each application wrote by hand: start, the return from Ledvery, and the connect step for a person who already has an account here (`LINK_REQUIRED`). The application needs only its `SCALEMULE_API_KEY`; it holds no Ledvery secret. See `docs/LEDVERY.md`.
- **`startLedverySignIn(provider, { next })`** (and `ledverySignInUrl`) from `@scalemule/nextjs` begin that sign-in from a button and carry the visitor id, so an account made this way is credited to the visit that led to it.
- **`connectLedveryAccount({ password })`** from `@scalemule/nextjs` finishes the connect step for a person who already has an account, and answers with a `status` the page shows (`signed_in`, `code_required`, `mfa_required`, `refused`, `expired`, ...).
- **Security: `validateSafeRedirect` refuses tabs, line breaks, other control characters and backslashes.** A browser drops tabs and line breaks from an address, so `/<tab>/evil.example` passed the check and then resolved to another site. Every caller of `validateSafeRedirect` and `withSafeRedirect` gets the fix by upgrading.
- No other change for applications that use none of these.

## 0.1.78

- **A first-time visitor keeps one anonymous id.** On a first page load the provider's client and the auth proxy each resolved the visitor's anonymous id through their own storage adapter, and each minted one. The stored id won from the second page on, so the first page's analytics events carried an id the rest of the visit never used, and ad attribution counted one visitor twice. Fixed in `@scalemule/sdk` 0.0.87, which this release now depends on (the previous range resolved to 0.0.83 only).
- The auth proxy now takes the id from the provider's client, so both name the same visitor when the app passes its own `storage` to the provider.
- No API change. Rebuild and release the site to pick it up; visitors who already have an id keep it.

## 0.1.77

- **`createAuthMiddleware` keeps the session when it cannot check it.** With validation on (the default), the middleware deleted the session cookies and redirected to sign-in whenever `auth.me` failed, for any reason, so an auth outage, a rate limit or a network blip signed people out. Now only a session the platform rejects (a 401 or a session-ended code) is cleared, as before. Any other failure still blocks the request, but answers 503 with `Retry-After: 2` and keeps the cookies: a short text for pages, and `{ success: false, error: { code: 'AUTH_SERVICE_UNAVAILABLE' } }` for `/api/` routes. This follows the same rule as `/me` in 0.1.76. For fail-open behavior, keep using `skipValidation: true`.

## 0.1.76

- **A failed session check no longer signs people out.** `GET <authProxyUrl>/me` cleared the session cookies whenever the check failed, for any reason: a network blip between the app server and the gateway, a rate limit or a deploy signed the person out of that browser, and apps that answer "session expired" with a sign-out then deleted a session the platform still held as valid. Now only a session the platform rejects (a 401 or a session-ended code) is cleared, with the same answer as before; any other failure answers its own status (503 when there is none) with `{ success: false, error }` and leaves the cookies alone, the rule the refresh route already followed. If the session was refreshed before the failed retry, the new token is kept. The upstream error text is no longer passed to the browser (it could be a proxy's HTML page).
- **The provider keeps a known user when the check fails.** In auth proxy mode a failed `/me` check (network error, 5xx, rate limit, a page that is not JSON, no answer within 10 seconds) is retried after 1 and 3 seconds; if it keeps failing, a user cached from earlier stays signed in. A 401, a session-ended code or a successful answer without a user still signs out at once.

## 0.1.75

- **Photo and video calls work with cookie-only sessions.** The browser data proxy (`<authProxyUrl>/client`) allowed `photo` and `video`, but the SDK calls `/v1/photos` and `/v1/videos`, so every call answered 404: `useMedia().upload(file, { visibility: 'anonymous_visible' })` uploaded the file and then waited about 75 seconds for a manifest it could never read. Both plural paths are now allowed. No change for apps that hold a session token in the browser.

## 0.1.74

- **Vault writes no longer depend on the server echoing the secret.** ScaleMule Vault now answers writes with metadata only (path, version, type, timestamps; bundles add field names), never the stored value or a connection URL. The server client keeps its return shapes: `secrets.set` and `secrets.rotate` return the `value` you passed in, `bundles.set` returns the `type` and `data` you passed in, and `secrets.rollback` reads the restored value back with an explicit GET. A value echoed by an older server is never passed through. No API changes.

## 0.1.73

- **Security: push and notification routes no longer proxy arbitrary gateway paths.** `createPushRoutes` and `createNotificationRoutes` joined the catch-all segments into the upstream URL without validation and always attached the secret key. Next decodes `%2F` inside a segment, so a request such as `GET /api/push/..%2F..%2Fauth%2Fme` reached any gateway path, with any method, as the app's server. Every app that mounts either factory must upgrade.
  - Both factories now allow-list exact operations and build the upstream path from the validated route only. Push: `GET settings/me`, `POST register`, `DELETE tokens/by-id/{id}` (anonymous allowed), `PUT|DELETE tokens/by-id/{id}/user`, `PUT tokens/by-id/{id}/notifications`, `GET|PUT preferences` (session required). Notifications: list (`GET`, query limited to `unread_only`, `kind`, `since`, `limit`, `cursor`), `GET unread-count`, `PATCH {id}/read`, `PATCH read-all`, `DELETE {id}`, all session required. Ids must be UUIDs. Every other path is a 404 and is never forwarded. Segments that are empty, `.`, `..`, or contain `/`, `\`, `%`, `?`, `#` or control characters are refused.
  - The secret key is sent only together with the signed-in user's session (the gateway rejects an invalid session). Signed-out push sign-up uses the publishable key: pass `publishableKey` or set `NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY` (`sm_pb_…`). Without one, signed-out push requests get 401. Sending, broadcasts, topics, campaigns, routing and push settings writes are no longer reachable through the browser route; call them from your own server code.
  - Writes must be same-origin (`Sec-Fetch-Site`, else `Origin` must match `Host`) in addition to the double-submit CSRF token. `validateCSRFToken` now also reads the cookie from a plain Fetch `Request`. The routes no longer forward the caller's `x-sm-workspace-id`, use `redirect: 'manual'`, cap bodies (push 64 KB, notifications 16 KB) and set `Cache-Control: no-store`.
- **Server client ids are encoded.** `storage.get/delete` and `webhooks.delete/update` validate and `encodeURIComponent` the id, and every server-client request refuses a path with a dot segment (`.`, `..`, `%2e` forms) or a backslash before it is sent. New helpers in `server/path-safety.ts` (`isSafePathSegment`, `encodePathSegment`, `hasUnsafePathSyntax`).

## 0.1.72

- **Current internal ScaleMule packages.** `@scalemule/sdk` ^0.0.83 (was ^0.0.77, which under 0.0.x caret rules meant exactly 0.0.77), `@scalemule/money` ^0.0.4 (was ^0.0.2), `@scalemule/ledvery` ^0.0.2 (was ^0.0.1). Apps on 0.1.71 were still getting SDK 0.0.77 inside this package even when they installed the newest `@scalemule/sdk` themselves. No API changes.

## 0.1.68

- **Live narration media clock & clause-local timing rebalancing.** `NetworkAudioController.getPosition()` exposes the live `HTMLAudioElement.currentTime` directly to `useArticleNarration`'s animation-frame loop during local playback, eliminating `timeupdate`/React-commit latency and cross-domain listening-memory sync resets. `NarrationHighlighter` automatically rebalances legacy linear sentence timings (carving out clause-end comma/dash pauses and discounting unstressed function words) while preserving waveform-aligned sentences that already carry explicit pause gaps. Adopting the patch in each publication remains a separate rollout step.

## 0.1.67

- **Use this instead of 0.1.66.** 0.1.66 on npm was published from a branch that predates 0.1.65's changes. It has the narration fix (#87), but it is **missing `invitation_token` forwarding on register (0.1.65)** and `verifyEmail(token, email?)` (#89). 0.1.67 is built from `main` and includes all three.

## 0.1.66

- **Code verification is bound to the address.** `verifyEmail(token, email?)` (hook, server client and the `/api/auth/verify-email` proxy route) forwards the address a 6-digit code was sent to. ScaleMule then matches the code only against that account. Code-only verification still works, but now has a tight per-app attempt budget. Pass the email whenever you show a code-entry form.

## 0.1.66

- **Follow-along narration alignment & courtesy auto-scroll.** `alignWords` now uses 2-word anchor resynchronization so multi-word captions, subheadings, or inline edits cannot derail highlighting on common stop-words. `NarrationHighlighter` evaluates viewport comfort-band scrolling (`[20% vh, 75% vh]`) on every active word change and replaces the permanent manual-scroll kill-switch with a 1200ms courtesy cooldown so auto-scrolling automatically resumes after the reader stops scrolling.

## 0.1.65

- **Invitation-aware sign-up.** `register({ ..., invitation_token })` (and the `/api/auth/register` proxy route) forwards the token from an account invitation link. When ScaleMule challenges a sign-up, for example from a browser it has never seen, a pending invitation addressed to that email lets the registration through. Invitations never lift a hard block, and the invitation is still accepted separately after sign-in. Requires scalemule-auth with invitation-aware registration; older auth ignores the field.

## 0.1.63

- **Experiments (A/B tests) on flag variants.** `useExperiment(flagKey)` assigns the visitor (sticky on the anonymous id), registers the assignment on the provider, and tracks one `experiment_exposed` per session; `useAnalytics` then attaches `properties.experiments = { flag_key: variant }` to every event, so the analytics experiment report (admin Flags page) attributes engagement, scroll depth, clicks and any goal event to the variant. Server side: `createServerClient().flags.experiment(flagKey, { session_id })` and `analytics.trackExposure(flagKey, variant)`; pass server-made assignments to `<ScaleMuleProvider initialExperiments>`. Requires `@scalemule/sdk` 0.0.77.

## 0.1.59

- Fix proxy-mode session refresh signing users out. The server client's `auth.refresh` now sends `{ session_token }` in the request body, as the auth service requires, so explicit refreshes and the automatic refresh after a 401 no longer fail.
- A failed refresh now signs the user out only when the backend has rejected the session (a 401 or an invalid/expired/revoked session code). The `/api/auth/refresh` route returns `401 { success: false, error }` and clears the cookies in that case; other failures (malformed request, rate limit, outage, timeout) return an error and leave the session intact, instead of clearing the cookies on every failure. `useAuth().refreshSession()` applies the same rule in proxy and direct mode.
- Server-client errors now carry the HTTP status (`ScaleMuleApiError.status`).

## 0.1.52

- Preserve manual proxy MFA session completion and keep code entry available during resend rate limits.

- Strip authentication secrets from automatic analytics URLs, landing pages, and forwarded referrers while preserving advertising attribution parameters.

## 0.1.51

- Complete adaptive email challenges and enrolled MFA in the shared provider, including verification, retry, resend, cancellation, and recovery links. HTTP 202 challenges never create session cookies or enter error telemetry.
- Clear revoked cookies and client state after password recovery; remove the spent reset token from the URL.
- Apps still configure their own public auth URL and verified sender domain. Enforced MFA enrollment and third-party identity-provider recovery remain separate flows.

## 0.1.50

- Preserve the listening queue when a slow network-player window connects after the initial connection notice. The reader keeps playing while waiting and transfers its current queue and position once the host is ready.

## 0.1.49

- Add `NetworkAudioProvider`, `NetworkAudioPlayer`, `ArticleAudioControls` and a headless controller to the audio entry. A layout-owned audio element keeps playing across article navigation, with a bounded queue, playback controls, an expandable advertisement slot and visible-article highlighting.
- Add an opt-in network player window with exact-origin messaging so the original reader tab can navigate between participating publications while audio stays in the open player. Popup/autoplay restrictions show actionable notices; remote closure restores paused progress.
- Include integration instructions for publication-scoped media resolution, the dedicated player route and optional session checkpoints. Publishing the SDK and adopting it in each site are separate release steps. Account playlists, unrelated-tab discovery, podcast feeds and audio ad insertion remain outside this change.

## 0.1.42

- Preserve visible elapsed and remaining time when a paused player refreshes a source with preload disabled. Playback position is restored when the replacement media becomes ready.
- Add a regression test for the browser reset event before replacement metadata arrives. No new playback or platform API surface.

## 0.1.41

- Add the standalone `@scalemule/nextjs/audio` entry and `audio.css`, with waveform, compact news, and inline list players sharing one controller.
- Distinguish played and remaining audio with a contrast track, seek handle, and explicit remaining time. Support keyboard seeking, persisted speed, optional exclusive playback, and bounded signed-URL recovery that preserves playback position.
- Keep legacy `NarrationPlayer` exports unchanged. No TTS, storage, transcoding, or entitlement API changes; these remain host/platform responsibilities.
- Regenerate existing distribution files from previously merged SDK source alongside the new audio entry.
