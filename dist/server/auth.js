'use strict';

var sdk = require('@scalemule/sdk');
var money = require('@scalemule/money');
var headers = require('next/headers');
require('next/server');

// src/types/index.ts
var ScaleMuleApiError = class extends Error {
  constructor(error3, status) {
    super(error3.message);
    this.name = "ScaleMuleApiError";
    this.code = error3.code;
    this.field = error3.field;
    this.status = status;
    this.requestId = error3.requestId;
    this.traceId = error3.traceId;
    this.problem = error3.problem;
  }
};

// src/url-privacy.ts
function withoutAuthSecrets(value) {
  if (!value) return value;
  try {
    const absolute = /^[a-z][a-z0-9+.-]*:/i.test(value);
    const protocolRelative = value.startsWith("//");
    const url = new URL(value, "https://relative.invalid");
    if (!["http:", "https:"].includes(url.protocol)) return void 0;
    let changed = false;
    for (const name of [...url.searchParams.keys()]) {
      if (/^(token|code|state|password|new_password|access_token|refresh_token|id_token|api_key|client_secret|challenge_token|challenge_code)$/i.test(name)) {
        url.searchParams.delete(name);
        changed = true;
      }
    }
    if (url.hash) {
      url.hash = "";
      changed = true;
    }
    if (!changed) return value;
    if (absolute) return url.toString();
    if (protocolRelative) return url.toString().replace(/^https:/, "");
    return value.split(/[?#]/, 1)[0] + url.search;
  } catch {
    return void 0;
  }
}

// src/server/context.ts
function extractClientContext(request, options = {}) {
  const headers2 = request.headers;
  let ip;
  ip = sdk.validateIP(headers2.get("x-real-ip"));
  const cfConnectingIp = headers2.get("cf-connecting-ip");
  if (!ip && cfConnectingIp) {
    ip = sdk.validateIP(cfConnectingIp);
  }
  if (!ip) {
    const doConnectingIp = headers2.get("do-connecting-ip");
    if (doConnectingIp) {
      ip = sdk.validateIP(doConnectingIp);
    }
  }
  if (!ip) {
    const realIp = headers2.get("x-real-ip");
    if (realIp) {
      ip = sdk.validateIP(realIp);
    }
  }
  if (!ip) {
    const forwardedFor = headers2.get("x-forwarded-for");
    if (forwardedFor) {
      const firstIp = forwardedFor.split(",")[0]?.trim();
      ip = sdk.validateIP(firstIp);
    }
  }
  if (!ip) {
    const vercelForwarded = headers2.get("x-vercel-forwarded-for");
    if (vercelForwarded) {
      const firstIp = vercelForwarded.split(",")[0]?.trim();
      ip = sdk.validateIP(firstIp);
    }
  }
  if (!ip) {
    const trueClientIp = headers2.get("true-client-ip");
    if (trueClientIp) {
      ip = sdk.validateIP(trueClientIp);
    }
  }
  if (!ip && request.ip) {
    ip = sdk.validateIP(request.ip);
  }
  if (options.trustedIpHeader) {
    const value = headers2.get(options.trustedIpHeader);
    const hop = options.trustedIpHeader === "x-forwarded-for" ? value?.split(",").at(-1)?.trim() : value;
    ip = sdk.validateIP(hop);
  }
  const userAgent = headers2.get("user-agent") || void 0;
  const deviceFingerprint = headers2.get("x-device-fingerprint") || void 0;
  const referrer = withoutAuthSecrets(headers2.get("referer") || void 0);
  const anonymousId = headers2.get("x-anonymous-id") || void 0;
  return {
    ip,
    userAgent,
    deviceFingerprint,
    referrer,
    anonymousId
  };
}
function buildClientContextHeaders(context) {
  const headers2 = {};
  if (!context) {
    return headers2;
  }
  if (context.ip) {
    headers2["x-sm-forwarded-client-ip"] = context.ip;
    headers2["X-Client-IP"] = context.ip;
  }
  if (context.userAgent) {
    headers2["X-Client-User-Agent"] = context.userAgent;
  }
  if (context.deviceFingerprint) {
    headers2["X-Client-Device-Fingerprint"] = context.deviceFingerprint;
  }
  if (context.referrer) {
    headers2["X-Client-Referrer"] = context.referrer;
  }
  if (context.anonymousId) {
    headers2["x-anonymous-id"] = context.anonymousId;
  }
  return headers2;
}

// src/server/path-safety.ts
var CONTROL = /[\u0000-\u001f\u007f]/;
function isSafePathSegment(segment) {
  if (typeof segment !== "string") return false;
  if (segment.length === 0 || segment.length > 256) return false;
  if (segment === "." || segment === "..") return false;
  if (/[\\/%?#]/.test(segment)) return false;
  if (CONTROL.test(segment)) return false;
  return true;
}
function hasUnsafePathSyntax(path) {
  const pathname = path.split(/[?#]/, 1)[0];
  if (pathname.includes("\\") || CONTROL.test(pathname) || /%5c/i.test(pathname)) return true;
  return pathname.split("/").some((part) => /^(?:\.|%2e){1,2}$/i.test(part));
}

// src/error-context.ts
function withErrorContext(error3, responseData, headers2) {
  const enriched = { ...error3 };
  const meta = responseData?.meta;
  const requestId = meta?.request_id ?? headers2?.get("x-request-id") ?? void 0;
  if (requestId !== void 0 && enriched.requestId === void 0) {
    enriched.requestId = requestId;
  }
  const traceId = meta?.trace_id;
  if (traceId !== void 0 && enriched.traceId === void 0) {
    enriched.traceId = traceId;
  }
  const rawError = responseData?.error;
  if (rawError !== null && typeof rawError === "object" && enriched.problem === void 0) {
    enriched.problem = rawError;
  }
  return enriched;
}

// src/server/client.ts
function encodePathSegment(value, name) {
  if (!isSafePathSegment(value)) {
    throw new ScaleMuleApiError({ code: "INVALID_PATH", message: `Invalid ${name}` }, 400);
  }
  return encodeURIComponent(value);
}
var GATEWAY_URLS = {
  dev: "https://api-dev.scalemule.com",
  prod: "https://api.scalemule.com"
};
function resolveGatewayUrl(config) {
  if (config.gatewayUrl) return config.gatewayUrl;
  if (process.env.SCALEMULE_API_URL) return process.env.SCALEMULE_API_URL;
  if (process.env.SCALEMULE_GATEWAY_URL) return process.env.SCALEMULE_GATEWAY_URL;
  return GATEWAY_URLS[config.environment || "prod"];
}
var ScaleMuleServer = class {
  constructor(config) {
    // ==========================================================================
    // Auth Methods
    // ==========================================================================
    this.auth = {
      /** Issue a 60-second, single-use transfer code after a server OAuth callback. */
      createSessionHandoff: async (sessionToken, audience) => {
        return this.request("POST", "/v1/auth/session-handoff", { sessionToken, body: { session_token: sessionToken, audience } });
      },
      /** Exchange only on the server; write the returned session into an HTTP-only cookie. */
      exchangeSessionHandoff: async (code, audience) => {
        return this.request("POST", "/v1/auth/session-handoff/exchange", { body: { code, audience } });
      },
      /**
       * Register a new user
       */
      register: async (data, options) => {
        return this.request("POST", "/v1/auth/register", { body: data, clientContext: options?.clientContext });
      },
      /**
       * Login user - returns session token (store in HTTP-only cookie)
       */
      sendMfaCode: async (pending_token, method, options) => {
        return this.request("POST", "/v1/auth/mfa/send-code", { body: { pending_token, method }, clientContext: options?.clientContext });
      },
      completeMfa: async (pending_token, code, method, options) => {
        return this.request("POST", "/v1/auth/mfa/verify", { body: { pending_token, code, method }, clientContext: options?.clientContext });
      },
      login: async (data, options) => {
        return this.request("POST", "/v1/auth/login", { body: data, clientContext: options?.clientContext });
      },
      /**
       * Logout user
       */
      logout: async (sessionToken, options) => {
        return this.request("POST", "/v1/auth/logout", {
          sessionToken,
          body: { session_token: sessionToken },
          onTokenRotated: options?.onTokenRotated
        });
      },
      /**
       * Get current user from session token
       */
      me: async (sessionToken, options) => {
        return this.request("GET", "/v1/auth/me", {
          sessionToken,
          onTokenRotated: options?.onTokenRotated
        });
      },
      /**
       * Refresh session token
       */
      refresh: async (sessionToken, options) => {
        return this.request("POST", "/v1/auth/refresh", {
          sessionToken,
          // The auth service reads the token to rotate from the body, not the
          // Authorization header; without it every refresh is rejected.
          body: { session_token: sessionToken },
          clientContext: options?.clientContext,
          isAutoRefresh: options?.isAutoRefresh,
          onTokenRotated: options?.onTokenRotated
        });
      },
      /**
       * Request password reset email
       */
      forgotPassword: async (email, options) => {
        return this.request("POST", "/v1/auth/forgot-password", { body: { email }, clientContext: options?.clientContext });
      },
      /**
       * Reset password with token
       */
      resetPassword: async (token, newPassword, options) => {
        return this.request("POST", "/v1/auth/reset-password", {
          body: { token, new_password: newPassword },
          clientContext: options?.clientContext
        });
      },
      /**
       * Verify email with token
       */
      verifyEmail: async (token, email, options) => {
        return this.request("POST", "/v1/auth/verify-email", {
          body: email ? { token, email } : { token },
          clientContext: options?.clientContext
        });
      },
      /**
       * Resend verification email.
       * Can be called with a session token (authenticated) or email (unauthenticated).
       */
      resendVerification: async (sessionTokenOrEmail, options) => {
        if (options?.email) {
          return this.request("POST", "/v1/auth/resend-verification", {
            sessionToken: sessionTokenOrEmail,
            body: { email: options.email },
            onTokenRotated: options?.onTokenRotated
          });
        }
        if (sessionTokenOrEmail.includes("@")) {
          return this.request("POST", "/v1/auth/resend-verification", {
            body: { email: sessionTokenOrEmail }
          });
        }
        return this.request("POST", "/v1/auth/resend-verification", {
          sessionToken: sessionTokenOrEmail,
          onTokenRotated: options?.onTokenRotated
        });
      }
    };
    // ==========================================================================
    // User/Profile Methods
    // ==========================================================================
    this.user = {
      /** Server only. Resolve the authenticated subject and the active Auth session for export. */
      exportIdentity: (sessionToken, onTokenRotated) => this.request("GET", "/v1/auth/me", { sessionToken, onTokenRotated, sensitive: true }),
      exportSessions: (sessionToken, onTokenRotated) => this.request(
        "GET",
        "/v1/auth/sessions",
        { sessionToken, onTokenRotated, sensitive: true }
      ),
      /** Raw server-side Auth response. Browser downloads must go through the reauthentication route. */
      readAccountExport: (sessionToken, onTokenRotated) => this.request("GET", "/v1/auth/me/export", { sessionToken, onTokenRotated, sensitive: true }),
      /**
       * Update user profile
       */
      update: async (sessionToken, data, options) => {
        return this.request("PATCH", "/v1/auth/profile", {
          sessionToken,
          body: data,
          onTokenRotated: options?.onTokenRotated
        });
      },
      /**
       * Change password
       */
      changePassword: async (sessionToken, currentPassword, newPassword, options) => {
        return this.request("POST", "/v1/auth/password/change", {
          sessionToken,
          sensitive: true,
          clientContext: options?.clientContext,
          body: { current_password: currentPassword, new_password: newPassword },
          onTokenRotated: options?.onTokenRotated
        });
      },
      /**
       * Change email
       */
      changeEmail: async (sessionToken, newEmail, password, options) => {
        return this.request("POST", "/v1/auth/email/change", {
          sessionToken,
          sensitive: true,
          clientContext: options?.clientContext,
          body: { new_email: newEmail, password },
          onTokenRotated: options?.onTokenRotated
        });
      },
      /**
       * Delete account
       */
      deleteAccount: async (sessionToken, password, options) => {
        return this.request("DELETE", "/v1/auth/me", {
          sessionToken,
          body: { password },
          onTokenRotated: options?.onTokenRotated
        });
      }
    };
    // ==========================================================================
    // Storage/Content Methods
    // ==========================================================================
    // ==========================================================================
    // Secrets Methods (Tenant Vault)
    // ==========================================================================
    this.secrets = {
      /**
       * Get a secret from the tenant vault
       *
       * @example
       * ```typescript
       * const result = await scalemule.secrets.get('ANONYMOUS_USER_SALT')
       * if (result.success) {
       *   console.log('Salt:', result.data.value)
       * }
       * ```
       */
      get: async (key) => {
        return this.request("GET", `/v1/vault/secrets/${encodeURIComponent(key)}`);
      },
      /**
       * Set a secret in the tenant vault
       *
       * @example
       * ```typescript
       * await scalemule.secrets.set('ANONYMOUS_USER_SALT', 'my-secret-salt')
       * ```
       */
      set: async (key, value) => {
        const written = await this.request("PUT", `/v1/vault/secrets/${encodeURIComponent(key)}`, {
          body: { value }
        });
        return { value, version: written.version };
      },
      /**
       * Delete a secret from the tenant vault
       */
      delete: async (key) => {
        return this.request("DELETE", `/v1/vault/secrets/${encodeURIComponent(key)}`);
      },
      /**
       * List all secrets in the tenant vault
       */
      list: async () => {
        return this.request("GET", "/v1/vault/secrets");
      },
      /**
       * Get secret version history
       */
      versions: async (key) => {
        return this.request(
          "GET",
          `/v1/vault/versions/${encodeURIComponent(key)}`
        );
      },
      /**
       * Rollback to a specific version
       */
      rollback: async (key, version) => {
        const written = await this.request(
          "POST",
          `/v1/vault/actions/rollback/${encodeURIComponent(key)}`,
          { body: { version } }
        );
        const current = await this.request(
          "GET",
          `/v1/vault/secrets/${encodeURIComponent(key)}`
        );
        return { value: current.value, version: written.version ?? current.version };
      },
      /**
       * Rotate a secret (copy current version as new version)
       */
      rotate: async (key, newValue) => {
        const rotated = await this.request(
          "POST",
          `/v1/vault/actions/rotate/${encodeURIComponent(key)}`,
          { body: { value: newValue } }
        );
        return { value: newValue, version: rotated.new_version ?? rotated.version };
      }
    };
    // ==========================================================================
    // Bundle Methods (Structured Secrets with Inheritance)
    // ==========================================================================
    this.bundles = {
      /**
       * Get a bundle (structured secret like database credentials)
       *
       * @param key - Bundle key (e.g., 'database/prod')
       * @param resolve - Whether to resolve inheritance (default: true)
       *
       * @example
       * ```typescript
       * const result = await scalemule.bundles.get('database/prod')
       * if (result.success) {
       *   console.log('DB Host:', result.data.data.host)
       * }
       * ```
       */
      get: async (key, resolve = true) => {
        const params = new URLSearchParams({ resolve: resolve.toString() });
        return this.request(
          "GET",
          `/v1/vault/bundles/${encodeURIComponent(key)}?${params}`
        );
      },
      /**
       * Set a bundle (structured secret)
       *
       * @param key - Bundle key
       * @param type - Bundle type: 'mysql', 'postgres', 'redis', 's3', 'oauth', 'smtp', 'generic'
       * @param data - Bundle data (structure depends on type)
       * @param inheritsFrom - Optional parent bundle key for inheritance
       *
       * @example
       * ```typescript
       * // Create a MySQL bundle
       * await scalemule.bundles.set('database/prod', 'mysql', {
       *   host: 'db.example.com',
       *   port: 3306,
       *   username: 'app',
       *   password: 'secret',
       *   database: 'myapp'
       * })
       *
       * // Create a bundle that inherits from another
       * await scalemule.bundles.set('database/staging', 'mysql', {
       *   host: 'staging-db.example.com', // Override just the host
       * }, 'database/prod')
       * ```
       */
      set: async (key, type, data, inheritsFrom) => {
        const written = await this.request(
          "PUT",
          `/v1/vault/bundles/${encodeURIComponent(key)}`,
          {
            body: {
              type,
              value: data,
              inherits_from: inheritsFrom
            }
          }
        );
        return { type, data, version: written.version };
      },
      /**
       * Delete a bundle
       */
      delete: async (key) => {
        return this.request("DELETE", `/v1/vault/bundles/${encodeURIComponent(key)}`);
      },
      /**
       * List all bundles
       */
      list: async () => {
        return this.request(
          "GET",
          "/v1/vault/bundles"
        );
      },
      /**
       * Get connection URL for a database bundle
       *
       * @example
       * ```typescript
       * const result = await scalemule.bundles.connectionUrl('database/prod')
       * if (result.success) {
       *   const client = mysql.createConnection(result.data.url)
       * }
       * ```
       */
      connectionUrl: async (key) => {
        return this.request(
          "GET",
          `/v1/vault/bundles/${encodeURIComponent(key)}?connection_url=true`
        );
      }
    };
    // ==========================================================================
    // Vault Audit Methods
    // ==========================================================================
    this.vaultAudit = {
      /**
       * Query audit logs for your tenant's vault operations
       *
       * @example
       * ```typescript
       * const result = await scalemule.vaultAudit.query({
       *   action: 'read',
       *   path: 'database/*',
       *   since: '2026-01-01'
       * })
       * ```
       */
      query: async (options) => {
        const params = new URLSearchParams();
        if (options?.action) params.set("action", options.action);
        if (options?.path) params.set("path", options.path);
        if (options?.since) params.set("since", options.since);
        if (options?.until) params.set("until", options.until);
        if (options?.limit) params.set("limit", options.limit.toString());
        const queryStr = params.toString();
        return this.request("GET", `/v1/vault/audit${queryStr ? `?${queryStr}` : ""}`);
      }
    };
    this.storage = {
      /**
       * List user's files
       */
      list: async (userId, params) => {
        const query = new URLSearchParams();
        if (params?.content_type) query.set("content_type", params.content_type);
        if (params?.search) query.set("search", params.search);
        if (params?.limit) query.set("limit", params.limit.toString());
        if (params?.offset) query.set("offset", params.offset.toString());
        const queryStr = query.toString();
        const path = `/v1/storage/my-files${queryStr ? `?${queryStr}` : ""}`;
        return this.request("GET", path, { userId });
      },
      /**
       * Get file info
       */
      get: async (fileId) => {
        return this.request("GET", `/v1/storage/files/${encodePathSegment(fileId, "file id")}/info`);
      },
      /**
       * Delete file
       */
      delete: async (userId, fileId) => {
        return this.request("DELETE", `/v1/storage/files/${encodePathSegment(fileId, "file id")}`, { userId });
      },
      /**
       * Upload file (from server - use FormData)
       *
       * @param userId - The user ID who owns this file
       * @param file - File data to upload
       * @param options - Upload options
       * @param options.clientContext - End user context to forward (IP, user agent, etc.)
       *
       * @example
       * ```typescript
       * // Forward end user context for proper attribution
       * const result = await scalemule.storage.upload(
       *   userId,
       *   { buffer, filename, contentType },
       *   { clientContext: extractClientContext(request) }
       * )
       * ```
       */
      upload: async (userId, file, options) => {
        const formData = new FormData();
        const blob = new Blob([file.buffer], { type: file.contentType });
        formData.append("file", blob, file.filename);
        formData.append("sm_user_id", userId);
        const url = `${this.gatewayUrl}/v1/storage/upload`;
        const headers2 = {
          "x-api-key": this.apiKey,
          "x-user-id": userId,
          ...buildClientContextHeaders(options?.clientContext)
        };
        if (this.debug && options?.clientContext) {
          console.log(`[ScaleMule Server] Upload with client context: IP=${options.clientContext.ip}`);
        }
        try {
          const response = await fetch(url, {
            method: "POST",
            headers: headers2,
            body: formData
          });
          const text = await response.text();
          let responseData = null;
          try {
            responseData = text ? JSON.parse(text) : null;
          } catch {
          }
          if (!response.ok) {
            throw new ScaleMuleApiError(
              withErrorContext(
                responseData?.error || { code: "UPLOAD_FAILED", message: text || "Upload failed" },
                responseData,
                response.headers
              )
            );
          }
          const data = responseData?.data !== void 0 ? responseData.data : responseData;
          return data;
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            throw err;
          }
          throw new ScaleMuleApiError({
            code: "UPLOAD_ERROR",
            message: err instanceof Error ? err.message : "Upload failed"
          });
        }
      }
    };
    // ==========================================================================
    // Analytics Methods
    // ==========================================================================
    // ==========================================================================
    // Webhooks Methods
    // ==========================================================================
    this.webhooks = {
      /**
       * Create a new webhook subscription
       *
       * @example
       * ```typescript
       * const result = await scalemule.webhooks.create({
       *   webhook_name: 'Video Status Webhook',
       *   url: 'https://myapp.com/api/webhooks/scalemule',
       *   events: ['video.ready', 'video.failed']
       * })
       *
       * // Store the secret for signature verification
       * console.log('Webhook secret:', result.secret)
       * ```
       */
      create: async (data) => {
        return this.request(
          "POST",
          "/v1/webhooks",
          { body: data }
        );
      },
      /**
       * List all webhook subscriptions
       */
      list: async () => {
        return this.request("GET", "/v1/webhooks");
      },
      /**
       * Delete a webhook subscription
       */
      delete: async (id) => {
        return this.request("DELETE", `/v1/webhooks/${encodePathSegment(id, "webhook id")}`);
      },
      /**
       * Update a webhook subscription
       */
      update: async (id, data) => {
        return this.request(
          "PATCH",
          `/v1/webhooks/${encodePathSegment(id, "webhook id")}`,
          { body: data }
        );
      },
      /**
       * Get available webhook event types
       */
      eventTypes: async () => {
        return this.request("GET", "/v1/webhooks/events");
      }
    };
    // ==========================================================================
    // Analytics Methods
    // ==========================================================================
    this.analytics = {
      /**
       * Track an analytics event
       *
       * IMPORTANT: When calling from server-side code (API routes), always pass
       * clientContext to ensure the real end user's IP is recorded, not the server's IP.
       *
       * @example
       * ```typescript
       * // In an API route
       * import { extractClientContext, createServerClient } from '@scalemule/nextjs/server'
       *
       * export async function POST(request: NextRequest) {
       *   const clientContext = extractClientContext(request)
       *   const scalemule = createServerClient()
       *
       *   await scalemule.analytics.trackEvent({
       *     event_name: 'button_clicked',
       *     properties: { button_id: 'signup' }
       *   }, { clientContext })
       * }
       * ```
       */
      trackEvent: async (event, options) => {
        return this.request("POST", "/v1/analytics/v2/events", {
          body: event,
          clientContext: options?.clientContext
        });
      },
      /**
       * Track that a visitor saw an experiment variant (once per visitor and flag). The event carries
       * `properties.experiments` so the analytics experiment report attributes it.
       */
      trackExposure: async (flagKey, variant, data, options) => {
        const event = sdk.exposureEvent(flagKey, variant);
        return this.request("POST", "/v1/analytics/v2/events", {
          body: { ...event, ...data ?? {} },
          clientContext: options?.clientContext
        });
      },
      /**
       * Track a page view
       *
       * @example
       * ```typescript
       * await scalemule.analytics.trackPageView({
       *   page_url: 'https://example.com/products',
       *   page_title: 'Products',
       *   referrer: 'https://google.com'
       * }, { clientContext })
       * ```
       */
      trackPageView: async (data, options) => {
        return this.request("POST", "/v1/analytics/v2/events", {
          body: {
            event_name: "page_viewed",
            event_category: "navigation",
            page_url: data.page_url,
            properties: {
              page_title: data.page_title,
              referrer: data.referrer
            },
            session_id: data.session_id,
            user_id: data.user_id
          },
          clientContext: options?.clientContext
        });
      },
      /**
       * Track multiple events in a batch (max 100)
       *
       * @example
       * ```typescript
       * await scalemule.analytics.trackBatch([
       *   { event_name: 'item_viewed', properties: { item_id: '123' } },
       *   { event_name: 'item_added_to_cart', properties: { item_id: '123' } }
       * ], { clientContext })
       * ```
       */
      trackBatch: async (events, options) => {
        return this.request("POST", "/v1/analytics/v2/events/batch", {
          body: { events },
          clientContext: options?.clientContext
        });
      }
    };
    this.flags = {
      /**
       * Assign a visitor to an experiment (a flag with weighted variants). Pass a stable identifier
       * (`session_id` or `user_id`) so the assignment is sticky. Attach the returned assignment to
       * every analytics event as `properties.experiments` and track one `experiment_exposed` with
       * `analytics.trackExposure` when the variant is shown.
       *
       * @example
       * ```typescript
       * const { variant } = await scalemule.flags.experiment('front_page_layout', { session_id: visitorId })
       * ```
       */
      experiment: async (flagKey, context = {}, environment = "prod", options) => {
        const evaluation = await this.flags.evaluate(flagKey, context, environment, options);
        return { flag_key: flagKey, variant: sdk.experimentVariant(evaluation), evaluation };
      },
      evaluate: async (flagKey, context = {}, environment = "prod", options) => {
        return this.request("POST", "/v1/flags/evaluate", {
          body: {
            flag_key: flagKey,
            environment,
            context
          },
          clientContext: options?.clientContext
        });
      },
      evaluateBatch: async (flagKeys, context = {}, environment = "prod", options) => {
        return this.request("POST", "/v1/flags/evaluate/batch", {
          body: {
            flag_keys: flagKeys,
            environment,
            context
          },
          clientContext: options?.clientContext
        });
      },
      evaluateAll: async (context = {}, environment = "prod", options) => {
        return this.request("POST", "/v1/flags/evaluate/all", {
          body: {
            environment,
            context
          },
          clientContext: options?.clientContext
        });
      }
    };
    this.apiKey = config.apiKey;
    this.gatewayUrl = resolveGatewayUrl(config);
    this.debug = config.debug || false;
    this.onRefreshStart = config.onRefreshStart;
    this.onRefreshEnd = config.onRefreshEnd;
    this.onAutoRefreshFailed = config.onAutoRefreshFailed;
    this.money = money.createMoneyClient({
      apiKey: this.apiKey,
      gatewayUrl: this.gatewayUrl,
      fetch: globalThis.fetch.bind(globalThis)
    });
  }
  moneyWithSession(sessionToken) {
    return this.money.withAccessToken(sessionToken);
  }
  /**
   * Make a request to the ScaleMule API
   *
   * @param method - HTTP method
   * @param path - API path (e.g., /v1/auth/login)
   * @param options - Request options
   * @param options.body - Request body (will be JSON stringified)
   * @param options.userId - User ID (passed through for storage operations)
   * @param options.sessionToken - Session token sent as Authorization: Bearer header
   * @param options.clientContext - End user context to forward (IP, user agent, etc.)
   */
  async request(method, path, options = {}) {
    if (hasUnsafePathSyntax(path)) {
      throw new ScaleMuleApiError({ code: "INVALID_PATH", message: "Refusing a request path with dot segments or backslashes" }, 400);
    }
    const url = `${this.gatewayUrl}${path}`;
    const headers2 = {
      "x-api-key": this.apiKey,
      "Content-Type": "application/json",
      // Forward client context headers if provided
      ...buildClientContextHeaders(options.clientContext)
    };
    if (options.sessionToken) {
      headers2["Authorization"] = `Bearer ${options.sessionToken}`;
    }
    if (this.debug) {
      console.log(`[ScaleMule Server] ${method} ${path}`);
      if (options.clientContext) {
        console.log(`[ScaleMule Server] Client context: IP=${options.clientContext.ip}, UA=${options.clientContext.userAgent?.substring(0, 50)}...`);
      }
    }
    try {
      const response = await fetch(url, {
        method,
        ...options.sensitive ? { cache: "no-store", redirect: "error" } : {},
        headers: headers2,
        body: options.body ? JSON.stringify(options.body) : void 0
      });
      const rotated = response.headers.get("x-rotated-session-token");
      if (rotated && options.onTokenRotated) {
        options.onTokenRotated(rotated);
      }
      const text = await response.text();
      let responseData = null;
      try {
        responseData = text ? JSON.parse(text) : null;
      } catch {
      }
      if (!response.ok || responseData?.success === false) {
        const baseError = responseData?.error || {
          code: `HTTP_${response.status}`,
          message: responseData?.message || text || response.statusText
        };
        const error3 = withErrorContext(baseError, responseData, response.headers);
        if (response.status === 401 && options.sessionToken && !options.isAutoRefresh && !options.sensitive) {
          if (this.debug) console.log("[ScaleMule Server] 401 received, attempting auto-refresh...");
          try {
            this.onRefreshStart?.();
            const refreshData = await this.auth.refresh(options.sessionToken, {
              clientContext: options.clientContext,
              isAutoRefresh: true
              // Prevent infinite loops
            });
            const newToken = refreshData.session_token;
            if (this.debug) console.log("[ScaleMule Server] Auto-refresh succeeded, retrying original request...");
            options.onTokenRotated?.(newToken);
            return this.request(method, path, {
              ...options,
              sessionToken: newToken,
              isAutoRefresh: true
              // Don't refresh again on this retry
            });
          } catch (refreshErr) {
            if (this.debug) console.error("[ScaleMule Server] Auto-refresh failed:", refreshErr);
            const refreshApiError = refreshErr instanceof ScaleMuleApiError ? { code: refreshErr.code, message: refreshErr.message } : { code: "REFRESH_FAILED", message: "Auto-refresh failed" };
            this.onAutoRefreshFailed?.(refreshApiError);
            throw new ScaleMuleApiError(error3, response.status);
          } finally {
            this.onRefreshEnd?.();
          }
        }
        throw new ScaleMuleApiError(error3, response.status);
      }
      const data = responseData?.data !== void 0 ? responseData.data : responseData;
      return data;
    } catch (err) {
      if (err instanceof ScaleMuleApiError) {
        throw err;
      }
      throw new ScaleMuleApiError({
        code: "SERVER_ERROR",
        message: err instanceof Error ? err.message : "Request failed"
      });
    }
  }
};
function createServerClient(config) {
  const apiKey = config?.apiKey || process.env.SCALEMULE_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ScaleMule API key is required. Set SCALEMULE_API_KEY environment variable or pass apiKey in config."
    );
  }
  const environment = config?.environment || process.env.SCALEMULE_ENV || "prod";
  return new ScaleMuleServer({
    apiKey,
    environment,
    gatewayUrl: config?.gatewayUrl,
    debug: config?.debug || process.env.SCALEMULE_DEBUG === "true"
  });
}
var SESSION_COOKIE_NAME = "sm_session";
var USER_ID_COOKIE_NAME = "sm_user_id";
var KNOWN_ACCOUNTS_COOKIE_NAME = "sm_known_accounts";
({
  secure: process.env.NODE_ENV === "production"});
function createCookieHeader(name, value, options = {}) {
  const maxAge = options.maxAge ?? 7 * 24 * 60 * 60;
  const secure = options.secure ?? process.env.NODE_ENV === "production";
  const sameSite = options.sameSite ?? "lax";
  const path = options.path ?? "/";
  let cookie = `${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=${sameSite}`;
  if (secure || options.partitioned) {
    cookie += "; Secure";
  }
  if (options.partitioned) cookie += "; Partitioned";
  if (options.domain) {
    cookie += `; Domain=${options.domain}`;
  }
  return cookie;
}
function createClearCookieHeader(name, options = {}) {
  const path = options.path ?? "/";
  const secure = options.secure ?? process.env.NODE_ENV === "production";
  const sameSite = options.sameSite ?? "lax";
  let cookie = `${name}=; Path=${path}; Max-Age=0; HttpOnly; SameSite=${sameSite}`;
  if (secure || options.partitioned) {
    cookie += "; Secure";
  }
  if (options.partitioned) cookie += "; Partitioned";
  if (options.domain) {
    cookie += `; Domain=${options.domain}`;
  }
  return cookie;
}
function withSession(loginResponse, responseBody, options = {}) {
  const headers2 = new Headers();
  headers2.set("Content-Type", "application/json");
  if (options.partitioned) {
    headers2.append("Set-Cookie", createClearCookieHeader(SESSION_COOKIE_NAME, { ...options, partitioned: false }));
    headers2.append("Set-Cookie", createClearCookieHeader(USER_ID_COOKIE_NAME, { ...options, partitioned: false }));
  }
  headers2.append(
    "Set-Cookie",
    createCookieHeader(SESSION_COOKIE_NAME, loginResponse.session_token, options)
  );
  headers2.append(
    "Set-Cookie",
    createCookieHeader(USER_ID_COOKIE_NAME, loginResponse.user.id, options)
  );
  return new Response(JSON.stringify({ success: true, data: responseBody }), {
    status: 200,
    headers: headers2
  });
}
function withRefreshedSession(sessionToken, userId, responseBody, options = {}) {
  const headers2 = new Headers();
  headers2.set("Content-Type", "application/json");
  if (options.partitioned) {
    headers2.append("Set-Cookie", createClearCookieHeader(SESSION_COOKIE_NAME, { ...options, partitioned: false }));
    headers2.append("Set-Cookie", createClearCookieHeader(USER_ID_COOKIE_NAME, { ...options, partitioned: false }));
  }
  headers2.append(
    "Set-Cookie",
    createCookieHeader(SESSION_COOKIE_NAME, sessionToken, options)
  );
  headers2.append(
    "Set-Cookie",
    createCookieHeader(USER_ID_COOKIE_NAME, userId, options)
  );
  return new Response(JSON.stringify({ success: true, data: responseBody }), {
    status: 200,
    headers: headers2
  });
}
function clearSession(responseBody, options = {}, status = 200) {
  const headers2 = new Headers();
  headers2.set("Content-Type", "application/json");
  appendClearSessionCookies(headers2, options);
  return new Response(JSON.stringify({ success: status < 300, data: responseBody }), {
    status,
    headers: headers2
  });
}
function appendClearSessionCookies(headers2, options) {
  if (options.partitioned) {
    headers2.append("Set-Cookie", createClearCookieHeader(SESSION_COOKIE_NAME, { ...options, partitioned: false }));
    headers2.append("Set-Cookie", createClearCookieHeader(USER_ID_COOKIE_NAME, { ...options, partitioned: false }));
  }
  headers2.append("Set-Cookie", createClearCookieHeader(SESSION_COOKIE_NAME, options));
  headers2.append("Set-Cookie", createClearCookieHeader(USER_ID_COOKIE_NAME, options));
}
function clearSessionWithError(error3, options = {}, status = 401) {
  const headers2 = new Headers();
  headers2.set("Content-Type", "application/json");
  appendClearSessionCookies(headers2, options);
  return new Response(JSON.stringify({ success: false, error: error3 }), {
    status,
    headers: headers2
  });
}
async function getSession(options = {}) {
  const cookieStore = await headers.cookies();
  const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME);
  const userIdCookie = cookieStore.get(USER_ID_COOKIE_NAME);
  if (sessionCookie?.value && userIdCookie?.value) {
    return {
      sessionToken: sessionCookie.value,
      userId: userIdCookie.value,
      expiresAt: /* @__PURE__ */ new Date()
      // Note: actual expiry is managed by ScaleMule backend
    };
  }
  if (options.allowBearer === false) return null;
  const headerStore = await headers.headers();
  return sessionFromAuthHeaders(
    headerStore.get("authorization"),
    headerStore.get("x-sm-user-id")
  );
}
function sessionFromAuthHeaders(authorization, userId) {
  if (!authorization || !userId) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
  const token = match?.[1]?.trim();
  if (!token) return null;
  return {
    sessionToken: token,
    userId,
    expiresAt: /* @__PURE__ */ new Date()
  };
}
var MAX_KNOWN_ACCOUNTS = 10;
function maskEmail(email) {
  const [local, domain] = email.split("@");
  if (!domain) return "***@***.***";
  const tldDot = domain.lastIndexOf(".");
  const tld = tldDot > 0 ? domain.slice(tldDot) : "";
  const domainBase = tldDot > 0 ? domain.slice(0, tldDot) : domain;
  return `${local[0] || "*"}***@${domainBase[0] || "*"}***${tld}`;
}
function stableColorIndex(userId) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash << 5) - hash + userId.charCodeAt(i) | 0;
  }
  return Math.abs(hash) % 8;
}
function applyPrivacyToEntry(entry, privacy) {
  switch (privacy) {
    case "full":
      return entry;
    case "masked":
      return {
        userId: entry.userId,
        email: entry.email ? maskEmail(entry.email) : void 0,
        fullName: entry.fullName ? `${entry.fullName[0].toUpperCase()}.` : void 0,
        provider: entry.provider,
        lastActiveAt: entry.lastActiveAt,
        colorIndex: stableColorIndex(entry.userId)
      };
    case "minimal":
      return {
        userId: entry.userId,
        provider: entry.provider,
        lastActiveAt: entry.lastActiveAt,
        displayLabel: "Account",
        colorIndex: stableColorIndex(entry.userId)
      };
  }
}
function appendKnownAccountCookie(headers2, account, existingCookie, options = {}, privacy) {
  let accounts = {};
  if (existingCookie) {
    try {
      accounts = JSON.parse(decodeURIComponent(existingCookie));
    } catch {
    }
  }
  const effectivePrivacy = privacy || "full";
  for (const [userId, entry] of Object.entries(accounts)) {
    accounts[userId] = applyPrivacyToEntry(entry, effectivePrivacy);
  }
  accounts[account.userId] = applyPrivacyToEntry(account, effectivePrivacy);
  const entries = Object.entries(accounts);
  if (entries.length > MAX_KNOWN_ACCOUNTS) {
    entries.sort((a, b) => new Date(b[1].lastActiveAt).getTime() - new Date(a[1].lastActiveAt).getTime());
    accounts = Object.fromEntries(entries.slice(0, MAX_KNOWN_ACCOUNTS));
  }
  const maxAge = 365 * 24 * 60 * 60;
  const secure = options.secure ?? process.env.NODE_ENV === "production";
  const sameSite = options.sameSite ?? "lax";
  const path = options.path ?? "/";
  let cookie = `${KNOWN_ACCOUNTS_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(accounts))}; Path=${path}; Max-Age=${maxAge}; SameSite=${sameSite}`;
  if (secure) {
    cookie += "; Secure";
  }
  if (options.domain) {
    cookie += `; Domain=${options.domain}`;
  }
  headers2.append("Set-Cookie", cookie);
}
function removeKnownAccountFromCookie(headers2, userId, existingCookie, options = {}) {
  let accounts = {};
  if (existingCookie) {
    try {
      accounts = JSON.parse(decodeURIComponent(existingCookie));
    } catch {
    }
  }
  delete accounts[userId];
  const maxAge = 365 * 24 * 60 * 60;
  const secure = options.secure ?? process.env.NODE_ENV === "production";
  const sameSite = options.sameSite ?? "lax";
  const path = options.path ?? "/";
  let cookie = `${KNOWN_ACCOUNTS_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(accounts))}; Path=${path}; Max-Age=${maxAge}; SameSite=${sameSite}`;
  if (secure) {
    cookie += "; Secure";
  }
  if (options.domain) {
    cookie += `; Domain=${options.domain}`;
  }
  headers2.append("Set-Cookie", cookie);
}
function clearKnownAccountsCookie(headers2, options = {}) {
  const path = options.path ?? "/";
  let cookie = `${KNOWN_ACCOUNTS_COOKIE_NAME}=; Path=${path}; Max-Age=0`;
  if (options.domain) {
    cookie += `; Domain=${options.domain}`;
  }
  headers2.append("Set-Cookie", cookie);
}
function getKnownAccountsFromRequest(request) {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return [];
  const cookies3 = Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const [key, ...rest] = c.trim().split("=");
      return [key, decodeURIComponent(rest.join("="))];
    })
  );
  const raw = cookies3[KNOWN_ACCOUNTS_COOKIE_NAME];
  if (!raw) return [];
  try {
    const accounts = JSON.parse(raw);
    return Object.values(accounts);
  } catch {
    return [];
  }
}
function getKnownAccountsCookieRaw(request) {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  const cookies3 = Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const [key, ...rest] = c.trim().split("=");
      return [key, decodeURIComponent(rest.join("="))];
    })
  );
  return cookies3[KNOWN_ACCOUNTS_COOKIE_NAME] || null;
}
function normalizeKnownAccountsCookie(request, privacy, options = {}) {
  if (!privacy || privacy === "full") return null;
  const raw = getKnownAccountsCookieRaw(request);
  if (!raw) return null;
  let accounts = {};
  try {
    accounts = JSON.parse(raw);
  } catch {
    return null;
  }
  let changed = false;
  for (const [userId, entry] of Object.entries(accounts)) {
    const normalized = applyPrivacyToEntry(entry, privacy);
    if (JSON.stringify(normalized) !== JSON.stringify(entry)) {
      accounts[userId] = normalized;
      changed = true;
    }
  }
  if (!changed) return null;
  const maxAge = 365 * 24 * 60 * 60;
  const secure = options.secure ?? process.env.NODE_ENV === "production";
  const sameSite = options.sameSite ?? "lax";
  const path = options.path ?? "/";
  let cookie = `${KNOWN_ACCOUNTS_COOKIE_NAME}=${encodeURIComponent(JSON.stringify(accounts))}; Path=${path}; Max-Age=${maxAge}; SameSite=${sameSite}`;
  if (secure) cookie += "; Secure";
  if (options.domain) cookie += `; Domain=${options.domain}`;
  return cookie;
}

// src/server/timing.ts
function constantTimeEqual(a, b) {
  const maxLength = Math.max(a.length, b.length);
  let mismatch = a.length ^ b.length;
  for (let i = 0; i < maxLength; i++) {
    const aCode = i < a.length ? a.charCodeAt(i) : 0;
    const bCode = i < b.length ? b.charCodeAt(i) : 0;
    mismatch |= aCode ^ bCode;
  }
  return mismatch === 0;
}

// src/server/csrf.ts
var CSRF_COOKIE_NAME = "sm_csrf";
var CSRF_HEADER_NAME = "x-csrf-token";
function readCsrfCookie(request) {
  const jar = request.cookies;
  if (jar && typeof jar.get === "function") return jar.get(CSRF_COOKIE_NAME)?.value;
  const header = request.headers.get("cookie");
  if (!header) return void 0;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === CSRF_COOKIE_NAME) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return void 0;
      }
    }
  }
  return void 0;
}
function validateCSRFToken(request) {
  const cookieToken = readCsrfCookie(request);
  if (!cookieToken) {
    return "Missing CSRF cookie";
  }
  const headerToken = request.headers.get(CSRF_HEADER_NAME);
  if (!headerToken) {
    return "Missing CSRF token header";
  }
  if (!constantTimeEqual(cookieToken, headerToken)) {
    return "CSRF token mismatch";
  }
  return void 0;
}

// src/server/browser-proxy.ts
function error(code, status) {
  return Response.json({ success: false, error: { code, message: code === "UNAUTHORIZED" ? "Authentication required" : "Request not permitted" } }, { status, headers: { "Cache-Control": "no-store" } });
}
function isSameOriginRequest(request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const url = new URL(request.url);
  const host = request.headers.get("host") || url.host;
  if (origin) {
    try {
      const source = new URL(origin);
      if (!["http:", "https:"].includes(source.protocol) || source.host !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}
var SERVICES = /* @__PURE__ */ new Set(["storage", "photo", "photos", "video", "videos", "audio", "media", "tts", "social", "chat", "realtime", "money", "billing", "flags", "notifications", "search", "presence", "conference", "gallop", "data", "forms", "preferences", "feedback", "referrals"]);
var REFUSED_BROWSER_SERVICES = /* @__PURE__ */ new Set(["auth", "admin", "internal", "vault", "secrets", "identity", "ops"]);
var BROWSER_SERVICE_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var MAX_BROWSER_SERVICES = 16;
var NO_BROWSER_SERVICES = /* @__PURE__ */ new Set();
var checkedBrowserServices = /* @__PURE__ */ new WeakMap();
function resolveBrowserServices(names) {
  if (names === void 0) return NO_BROWSER_SERVICES;
  const known = checkedBrowserServices.get(names);
  if (known) return known;
  if (!Array.isArray(names)) throw new TypeError("[ScaleMule] browserServices must be an array of service names");
  if (names.length > MAX_BROWSER_SERVICES) throw new TypeError(`[ScaleMule] browserServices accepts at most ${MAX_BROWSER_SERVICES} names`);
  const services = /* @__PURE__ */ new Set();
  for (const name of names) {
    if (typeof name !== "string" || name.length > 64 || !BROWSER_SERVICE_NAME.test(name)) {
      throw new TypeError('[ScaleMule] browserServices: each name is the part after /v1/ in lower-case letters, digits and hyphens (for example "agent-projects")');
    }
    if (REFUSED_BROWSER_SERVICES.has(name)) {
      throw new TypeError(`[ScaleMule] browserServices: "${name}" is never available through the browser proxy`);
    }
    services.add(name);
  }
  checkedBrowserServices.set(names, services);
  return services;
}
var AUTH_ROUTES = /* @__PURE__ */ new Set([
  "GET me",
  "GET mfa/status",
  "GET oauth/providers",
  "PATCH profile",
  "POST delete-account",
  "POST mfa/setup",
  "POST mfa/verify",
  "POST mfa/disable",
  "POST mfa/backup-codes",
  "POST oauth/start",
  "POST oauth/callback"
]);
var PUBLIC_AUTH_ROUTES = /* @__PURE__ */ new Set(["POST oauth/start", "POST oauth/callback"]);
var PUBLIC_DATA_ROUTES = /* @__PURE__ */ new Set(["POST flags/evaluate", "POST flags/evaluate/all", "POST flags/evaluate/batch", "GET feedback/widget-config", "POST feedback/submit"]);
var MAX_BODY_BYTES = 25 * 1024 * 1024;
async function boundedBody(request) {
  if (request.method === "GET" || request.method === "HEAD" || !request.body) return void 0;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
async function browserProxy(request, path, config) {
  if (!isSameOriginRequest(request)) return error("CSRF_ERROR", 403);
  const key = config.publishableKey || process.env.NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY;
  if (!key?.startsWith("sm_pb_")) return error("BROWSER_KEY_NOT_CONFIGURED", 503);
  if (request.headers.get("x-api-key") !== key) return error("CSRF_ERROR", 403);
  const authOperation = `${request.method} ${path.slice(2).join("/")}`;
  const authRoute = path[1] === "auth" && (AUTH_ROUTES.has(authOperation) || request.method === "DELETE" && path[2] === "oauth" && path[3] === "providers" && path.length === 5);
  let appServices;
  try {
    appServices = resolveBrowserServices(config.browserServices);
  } catch {
    return error("BROWSER_SERVICES_INVALID", 503);
  }
  if (path[0] !== "v1" || !(SERVICES.has(path[1]) || appServices.has(path[1]) || authRoute) || path.some((part) => !part || part === "." || part === ".." || /[\\/%\u0000-\u001f]/.test(part))) return error("NOT_FOUND", 404);
  const publicPolicy = request.method === "GET" && path.length === 3 && path[1] === "storage" && path[2] === "policy" && !new URL(request.url).search;
  const session = publicPolicy ? null : await getSession({ allowBearer: false });
  if (!session && !publicPolicy && !(authRoute && PUBLIC_AUTH_ROUTES.has(authOperation)) && !PUBLIC_DATA_ROUTES.has(`${request.method} ${path.slice(1).join("/")}`)) return error("UNAUTHORIZED", 401);
  const gateway = resolveGatewayUrl({ ...config.client, gatewayUrl: config.browserGatewayUrl || process.env.NEXT_PUBLIC_SCALEMULE_GATEWAY_URL || config.client?.gatewayUrl });
  const target = new URL(`${gateway.replace(/\/$/, "")}/${path.map(encodeURIComponent).join("/")}`);
  target.search = new URL(request.url).search;
  const headers2 = new Headers({ "x-api-key": key });
  if (session) headers2.set("Authorization", `Bearer ${session.sessionToken}`);
  for (const name of ["x-anonymous-id", "origin", "content-type", "accept", "user-agent", "range", "if-none-match", "x-idempotency-key", "x-sm-workspace-id"]) {
    const value = request.headers.get(name);
    if (value) headers2.set(name, value);
  }
  try {
    const body = await boundedBody(request);
    const upstream = await fetch(target, { method: request.method, headers: headers2, body, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(6e4) });
    const outputHeaders = new Headers({ "Cache-Control": "no-store", "Vary": "Cookie" });
    for (const name of ["content-type", "content-disposition", "content-range", "accept-ranges", "etag", "retry-after", "x-request-id"]) {
      const value = upstream.headers.get(name);
      if (value) outputHeaders.set(name, value);
    }
    const rotated = upstream.headers.get("x-rotated-session-token");
    if (rotated && session) {
      const refreshed = withRefreshedSession(rotated, session.userId, {}, config.cookies);
      for (const cookie of refreshed.headers.getSetCookie()) outputHeaders.append("Set-Cookie", cookie);
    }
    if ([204, 205, 304].includes(upstream.status)) {
      if (authOperation === "POST delete-account" && upstream.ok) {
        for (const cookie of clearSession({}, config.cookies).headers.getSetCookie()) outputHeaders.append("Set-Cookie", cookie);
      }
      return new Response(null, { status: upstream.status, headers: outputHeaders });
    }
    if (authRoute) {
      const payload = await upstream.json();
      const data = payload?.data || payload;
      if (authOperation === "POST delete-account" && upstream.ok && payload.success !== false) {
        for (const cookie of clearSession({}, config.cookies).headers.getSetCookie()) outputHeaders.append("Set-Cookie", cookie);
      }
      const token = data?.session_token;
      if (typeof token === "string" && data?.user?.id && upstream.ok && payload.success !== false) {
        const established = withSession({ session_token: token, user: data.user }, {}, config.cookies);
        for (const cookie of established.headers.getSetCookie()) outputHeaders.append("Set-Cookie", cookie);
        data.authenticated = true;
      }
      if (data && typeof data === "object") {
        delete data.session_token;
        delete data.sessionToken;
        delete data.refresh_token;
        delete data.access_token;
      }
      return Response.json(payload, { status: upstream.status, headers: outputHeaders });
    }
    return new Response(upstream.body, { status: upstream.status, headers: outputHeaders });
  } catch (err) {
    if (err instanceof Error && err.message === "BODY_TOO_LARGE") return error("BODY_TOO_LARGE", 413);
    console.error("[ScaleMule] Browser proxy upstream request failed");
    return error("UPSTREAM_UNAVAILABLE", 502);
  }
}

// src/server/account-export.ts
var COOKIE = "sm_export_intent";
var TTL = 600;
var encoder = new TextEncoder();
async function signature(key, values) {
  const data = encoder.encode(JSON.stringify(["scalemule:account-export:v1", ...values]));
  const mac = await crypto.subtle.sign("HMAC", key, data);
  return Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, "0")).join("");
}
function error2(code, message, status) {
  return Response.json({ success: false, error: { code, message } }, { status });
}
async function accountExport(request, start, sm, apiKey, options) {
  if (validateCSRFToken(request)) return error2("CSRF_ERROR", "Refresh this page and try again.", 403);
  if (!apiKey?.startsWith("sm_sk_")) return error2("EXPORT_UNAVAILABLE", "Export is not configured.", 503);
  const session = await getSession({ allowBearer: false });
  if (!session) return error2("UNAUTHORIZED", "Sign in to export your account.", 401);
  const secure = process.env.NODE_ENV === "production" || options.secure;
  const cookie = (value) => COOKIE + "=" + value + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + (value ? TTL : 0) + (secure ? "; Secure" : "");
  let rotated;
  const onTokenRotated = (value) => {
    rotated = value;
  };
  const finish = (response2) => {
    if (rotated) {
      const fresh = withRefreshedSession(rotated, session.userId, {}, options);
      for (const value of fresh.headers.getSetCookie()) response2.headers.append("Set-Cookie", value);
    }
    return response2;
  };
  const refused = () => {
    const response2 = error2("REAUTHENTICATION_REQUIRED", "Start again and sign in to the same account to download your data.", 403);
    response2.headers.append("Set-Cookie", cookie(""));
    return finish(response2);
  };
  let response;
  try {
    const intent = request.headers.get("cookie")?.split(";").map((p) => p.trim()).find((p) => p.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1) || "";
    const [issued, previous, mac] = intent.split(".");
    const now = Date.now();
    if (!start && (!/^\d{13}\.[0-9a-f]{64}\.[0-9a-f]{64}$/.test(intent) || Number(issued) > now || now - Number(issued) > TTL * 1e3)) return refused();
    const key = await crypto.subtle.importKey("raw", encoder.encode(apiKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const user = await sm.user.exportIdentity(session.sessionToken, onTokenRotated);
    if (!user?.id || user.id !== session.userId || user.status !== "active") return refused();
    if (!start && !constantTimeEqual(mac, await signature(key, ["intent", user.id, issued, previous]))) return refused();
    const listed = await sm.user.exportSessions(rotated || session.sessionToken, onTokenRotated);
    const current = listed.sessions.filter((s) => s.is_current === true);
    if (current.length !== 1 || !current[0].id) return refused();
    const fingerprint = await signature(key, ["session", current[0].id]);
    if (start) {
      const time = String(Date.now());
      const seal = await signature(key, ["intent", user.id, time, fingerprint]);
      response = Response.json({ success: true, data: { expires_in: TTL } });
      response.headers.append("Set-Cookie", cookie([time, fingerprint, seal].join(".")));
    } else {
      const signedIn = Date.parse(current[0].created_at);
      if (!Number.isFinite(signedIn) || signedIn <= Number(issued) || signedIn > Date.now() || constantTimeEqual(previous, fingerprint)) return refused();
      const data = await sm.user.readAccountExport(rotated || session.sessionToken, onTokenRotated);
      const result = projectAccountExport(data, user.id);
      if (!result) return refused();
      response = Response.json({ success: true, data: result });
      response.headers.append("Set-Cookie", cookie(""));
    }
  } catch (err) {
    if (err instanceof ScaleMuleApiError && err.status === 401) return refused();
    response = error2("EXPORT_UNAVAILABLE", "Account export is unavailable. Try again later.", 503);
  }
  return finish(response);
}
function fields(row, names) {
  if (!row || typeof row !== "object") throw new Error("Invalid export record");
  const result = {};
  for (const name of names) {
    const value = row[name];
    if (value !== null && (name.endsWith("_verified") ? typeof value !== "boolean" : typeof value !== "string")) throw new Error("Invalid export field");
    result[name] = value;
  }
  return result;
}
function projectAccountExport(data, id) {
  if (!Array.isArray(data.sessions) || !Array.isArray(data.oauth_providers) || typeof data.exported_at !== "string" || !Number.isFinite(Date.parse(data.exported_at))) return null;
  const user = fields(data.user, ["id", "email", "email_verified", "phone", "phone_verified", "full_name", "username", "status", "created_at"]);
  if (user.id !== id || user.status !== "active") return null;
  return {
    user,
    sessions: data.sessions.map((s) => fields(s, ["ip_address", "user_agent", "created_at", "expires_at"])),
    oauth_providers: data.oauth_providers.map((p) => fields(p, ["provider", "provider_email", "linked_at"])),
    exported_at: data.exported_at
  };
}

// src/session-errors.ts
var SESSION_ENDED_CODES = /* @__PURE__ */ new Set([
  "UNAUTHORIZED",
  "INVALID_SESSION",
  "SESSION_EXPIRED",
  "SESSION_IDLE_EXPIRED",
  "SESSION_ABSOLUTE_EXPIRED",
  "SESSION_REVOKED",
  "TOKEN_EXPIRED",
  "TOKEN_INVALID"
]);
function isSessionEndedError(error3) {
  if (!error3 || typeof error3 !== "object") return false;
  const { status, code } = error3;
  if (status === 401) return true;
  return typeof code === "string" && SESSION_ENDED_CODES.has(code);
}

// src/server/routes.ts
function errorResponse(code, message, status) {
  return new Response(
    JSON.stringify({ success: false, error: { code, message } }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}
function recoveryPolicyError(error3) {
  if (!(error3 instanceof ScaleMuleApiError)) return;
  if (error3.code === "TRUST_SCORE_TOO_LOW") {
    return errorResponse("RECOVERY_RESTRICTED", "Unable to verify this request. Please try again later.", 403);
  }
  if (error3.status === 429 || error3.code === "RATE_LIMITED") {
    return errorResponse("RATE_LIMITED", "Too many attempts. Please try again later.", 429);
  }
}
function successResponse(data, status = 200) {
  return new Response(
    JSON.stringify({ success: true, data }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}
function createAuthRoutes(config = {}) {
  resolveBrowserServices(config.browserServices);
  const sm = createServerClient(config.client);
  const cookieOptions = config.cookies || {};
  const sessionData = (user, token) => ({
    user,
    userId: user.id,
    authenticated: true,
    ...config.sessionMode === "bearer" ? { sessionToken: token } : {}
  });
  const POST2 = async (request, context) => {
    if (config.csrf) {
      const csrfError = validateCSRFToken(request);
      if (csrfError) {
        return errorResponse("CSRF_ERROR", "CSRF validation failed", 403);
      }
    }
    const params = await context?.params;
    const path = params?.scalemule?.join("/") || "";
    try {
      const body = await request.json().catch(() => ({}));
      const clientContext = extractClientContext(request, config.clientContext);
      switch (path) {
        // ==================== Register ====================
        case "register": {
          const { email, password, full_name, username, phone, publication_code, website, company, hp_field, invitation_token } = body;
          if (!email || !password) {
            return errorResponse("VALIDATION_ERROR", "Email and password required", 400);
          }
          const honeypotVal = publication_code || website || company || hp_field;
          if (typeof honeypotVal === "string" && honeypotVal.trim().length > 0) {
            return successResponse(
              {
                user: {
                  id: "01000000-0000-7000-8000-000000000000",
                  email,
                  full_name: full_name ?? null
                },
                message: "Registration successful"
              },
              201
            );
          }
          let registeredUser;
          try {
            registeredUser = await sm.auth.register(
              {
                email,
                password,
                full_name,
                username,
                phone,
                // Lets an invited person through a first-visit trust challenge.
                ...typeof invitation_token === "string" && invitation_token ? { invitation_token } : {}
              },
              { clientContext }
            );
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            return errorResponse(
              apiErr?.code || "REGISTER_FAILED",
              apiErr?.message || "Registration failed",
              400
            );
          }
          if (config.onRegister) {
            await config.onRegister({ id: registeredUser.id, email: registeredUser.email });
          }
          let loginData;
          try {
            loginData = await sm.auth.login({ email, password }, { clientContext });
          } catch {
            return successResponse({ user: registeredUser, authenticated: false, message: "Registration successful" }, 201);
          }
          const registerResponse = withSession(loginData, sessionData(registeredUser, loginData.session_token), cookieOptions);
          if (config.enableAccountSwitcher) {
            const existingKnown = getKnownAccountsCookieRaw(request);
            appendKnownAccountCookie(
              registerResponse.headers,
              {
                userId: registeredUser.id,
                email: registeredUser.email,
                fullName: registeredUser.full_name ?? void 0,
                avatarUrl: registeredUser.avatar_url ?? void 0,
                provider: "email",
                lastActiveAt: (/* @__PURE__ */ new Date()).toISOString()
              },
              existingKnown,
              cookieOptions,
              config.accountSwitcherPrivacy
            );
          }
          return registerResponse;
        }
        case "handoff/exchange": {
          if (!config.handoffAudience) return errorResponse("HANDOFF_DISABLED", "Session transfer is not configured", 404);
          if (typeof body.code !== "string" || !body.code || body.code.length > 256) return errorResponse("INVALID_HANDOFF", "Invalid sign-in transfer", 400);
          const result = await sm.auth.exchangeSessionHandoff(body.code, config.handoffAudience);
          return withRefreshedSession(result.session_token, result.user_id, { authenticated: true, userId: result.user_id }, cookieOptions);
        }
        case "mfa/send-code": {
          const { pending_token, method } = body;
          if (!pending_token || !["email", "sms"].includes(method)) return errorResponse("VALIDATION_ERROR", "MFA token and method required", 400);
          return successResponse(await sm.auth.sendMfaCode(pending_token, method, { clientContext }));
        }
        case "mfa/verify": {
          const { pending_token, code, method } = body;
          if (!pending_token || !code || !["totp", "email", "sms", "backup_code"].includes(method)) return errorResponse("VALIDATION_ERROR", "MFA token, code, and valid method required", 400);
          const result = await sm.auth.completeMfa(pending_token, code, method, { clientContext });
          if (!result.session_token || !result.user) return errorResponse("MFA_FAILED", "Unable to complete sign-in", 400);
          await config.onLogin?.({ id: result.user.id, email: result.user.email });
          const response = withSession(result, sessionData(result.user, result.session_token), cookieOptions);
          if (config.enableAccountSwitcher) {
            appendKnownAccountCookie(response.headers, {
              userId: result.user.id,
              email: result.user.email,
              fullName: result.user.full_name ?? void 0,
              avatarUrl: result.user.avatar_url ?? void 0,
              provider: "email",
              lastActiveAt: (/* @__PURE__ */ new Date()).toISOString()
            }, getKnownAccountsCookieRaw(request), cookieOptions, config.accountSwitcherPrivacy);
          }
          return response;
        }
        // ==================== Login ====================
        case "login": {
          const { email, password, remember_me, device_fingerprint, challenge_token, challenge_code } = body;
          if (!email || !password) {
            return errorResponse("VALIDATION_ERROR", "Email and password required", 400);
          }
          let loginData;
          try {
            loginData = await sm.auth.login({ email, password, remember_me, device_fingerprint, challenge_token, challenge_code }, { clientContext });
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            const errorCode = apiErr?.code || "LOGIN_FAILED";
            let status = ["LOGIN_CHALLENGE_REQUIRED", "MFA_REQUIRED"].includes(errorCode) ? 403 : 400;
            if (errorCode === "CHALLENGE_RATE_LIMITED") status = 429;
            if (errorCode === "INVALID_CREDENTIALS" || errorCode === "UNAUTHORIZED") status = 401;
            if (["EMAIL_NOT_VERIFIED", "PHONE_NOT_VERIFIED", "ACCOUNT_LOCKED", "ACCOUNT_DISABLED"].includes(errorCode)) {
              status = 403;
            }
            return errorResponse(
              errorCode,
              apiErr?.message || "Login failed",
              status
            );
          }
          if (config.onLogin) {
            await config.onLogin({
              id: loginData.user.id,
              email: loginData.user.email
            });
          }
          const loginResponse = withSession(loginData, sessionData(loginData.user, loginData.session_token), cookieOptions);
          if (config.enableAccountSwitcher) {
            const existingKnown = getKnownAccountsCookieRaw(request);
            appendKnownAccountCookie(
              loginResponse.headers,
              {
                userId: loginData.user.id,
                email: loginData.user.email,
                fullName: loginData.user.full_name ?? void 0,
                avatarUrl: loginData.user.avatar_url ?? void 0,
                provider: "email",
                lastActiveAt: (/* @__PURE__ */ new Date()).toISOString()
              },
              existingKnown,
              cookieOptions,
              config.accountSwitcherPrivacy
            );
          }
          return loginResponse;
        }
        // ==================== Logout ====================
        case "logout": {
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          let rotated = null;
          if (session) {
            try {
              await sm.auth.logout(session.sessionToken, {
                onTokenRotated: (newToken) => {
                  rotated = newToken;
                }
              });
            } catch {
            }
          }
          if (config.onLogout) {
            await config.onLogout();
          }
          return clearSession({ message: "Logged out successfully" }, cookieOptions);
        }
        // ==================== Forgot Password ====================
        case "forgot-password": {
          const { email } = body;
          if (!email) {
            return errorResponse("VALIDATION_ERROR", "Email required", 400);
          }
          try {
            await sm.auth.forgotPassword(email, { clientContext });
          } catch (err) {
            return recoveryPolicyError(err) ?? errorResponse("RECOVERY_UNAVAILABLE", "Unable to request a reset. Please try again later.", 503);
          }
          return successResponse({ message: "If an account exists, a reset email has been sent" });
        }
        // ==================== Reset Password ====================
        case "reset-password": {
          const { token, new_password } = body;
          if (!token || !new_password) {
            return errorResponse("VALIDATION_ERROR", "Token and new password required", 400);
          }
          try {
            await sm.auth.resetPassword(token, new_password, { clientContext });
          } catch (err) {
            const policy = recoveryPolicyError(err);
            if (policy) return policy;
            const code = err instanceof ScaleMuleApiError ? err.code : void 0;
            if (code === "INVALID_TOKEN" || code === "TOKEN_EXPIRED") {
              return errorResponse(code, "Invalid or expired reset link.", 400);
            }
            if (code === "INVALID_INPUT" || code === "VALIDATION_ERROR") {
              return errorResponse(code, "Check the password requirements.", 400);
            }
            return errorResponse("RECOVERY_UNAVAILABLE", "Unable to reset the password. Please try again later.", 503);
          }
          return clearSession({ message: "Password reset successful" }, cookieOptions);
        }
        // ==================== Verify Email ====================
        case "verify-email": {
          const { token, email } = body;
          if (!token) {
            return errorResponse("VALIDATION_ERROR", "Token required", 400);
          }
          let verifyData;
          try {
            verifyData = await sm.auth.verifyEmail(token, typeof email === "string" && email ? email : void 0, { clientContext });
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            return errorResponse(
              apiErr?.code || "VERIFY_FAILED",
              apiErr?.message || "Email verification failed",
              400
            );
          }
          if (verifyData?.session_token && verifyData?.user) {
            return withSession(
              { session_token: verifyData.session_token, user: verifyData.user },
              { message: "Email verified successfully", verified: true, ...sessionData(verifyData.user, verifyData.session_token) },
              cookieOptions
            );
          }
          return successResponse({ message: "Email verified successfully" });
        }
        // ==================== Resend Verification ====================
        // Supports both authenticated (session-based) and unauthenticated (email-based) resend
        case "resend-verification": {
          const { email } = body;
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          let rotated = null;
          if (email) {
            try {
              await sm.auth.resendVerification(email);
            } catch (err) {
              const apiErr = err instanceof ScaleMuleApiError ? err : null;
              return errorResponse(
                apiErr?.code || "RESEND_FAILED",
                apiErr?.message || "Failed to resend verification",
                apiErr?.code === "RATE_LIMITED" ? 429 : 400
              );
            }
            return successResponse({ message: "Verification email sent" });
          }
          if (!session) {
            return errorResponse("UNAUTHORIZED", "Email or session required", 401);
          }
          try {
            await sm.auth.resendVerification(session.sessionToken, {
              onTokenRotated: (newToken) => {
                rotated = newToken;
              }
            });
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            return errorResponse(
              apiErr?.code || "RESEND_FAILED",
              apiErr?.message || "Failed to resend verification",
              400
            );
          }
          if (rotated) {
            return withRefreshedSession(
              rotated,
              session.userId,
              { success: true, data: { message: "Verification email sent" } },
              cookieOptions
            );
          }
          return successResponse({ message: "Verification email sent" });
        }
        // ==================== Refresh Session ====================
        case "refresh": {
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          if (!session) {
            return errorResponse("UNAUTHORIZED", "Authentication required", 401);
          }
          let refreshData;
          try {
            refreshData = await sm.auth.refresh(session.sessionToken);
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            if (isSessionEndedError(apiErr)) {
              return clearSessionWithError(
                { code: apiErr?.code || "SESSION_EXPIRED", message: apiErr?.message || "Session expired" },
                cookieOptions
              );
            }
            return errorResponse(
              apiErr?.code || "REFRESH_FAILED",
              apiErr?.message || "Session refresh failed",
              apiErr?.status && apiErr.status >= 400 ? apiErr.status : 503
            );
          }
          return withRefreshedSession(
            refreshData.session_token,
            session.userId,
            { message: "Session refreshed", ...config.sessionMode === "bearer" ? { sessionToken: refreshData.session_token, userId: session.userId } : {} },
            cookieOptions
          );
        }
        // These cookie-only operations never accept a user ID or credentials in a URL.
        case "export-data/start":
        case "export-data":
          return await accountExport(
            request,
            path === "export-data/start",
            sm,
            config.client?.apiKey || process.env.SCALEMULE_API_KEY,
            cookieOptions
          );
        case "change-password":
        case "change-email": {
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          if (!session) return errorResponse("UNAUTHORIZED", "Authentication required", 401);
          const password = path === "change-password" ? body?.current_password : body?.password;
          const value = path === "change-password" ? body?.new_password : body?.new_email;
          if (typeof password !== "string" || !password || typeof value !== "string" || !value.trim()) {
            return errorResponse("VALIDATION_ERROR", "Enter your current password and the new value.", 400);
          }
          let rotated;
          const options = { clientContext, onTokenRotated: (token) => {
            rotated = token;
          } };
          let response;
          try {
            if (path === "change-password") {
              const result = await sm.user.changePassword(session.sessionToken, password, value, options);
              if (!result?.message) throw new Error("Missing acknowledgement");
              response = successResponse({ message: "Password changed successfully" });
            } else {
              const result = await sm.user.changeEmail(session.sessionToken, value.trim(), password, options);
              if (!result?.message) throw new Error("Missing acknowledgement");
              response = successResponse({ message: "Check your new address to confirm the change." });
            }
          } catch (err) {
            const code = err instanceof ScaleMuleApiError ? err.code : "";
            if (code === "INVALID_PASSWORD") response = errorResponse(code, "Check your current password.", 400);
            else if (code === "NO_PASSWORD") response = errorResponse(code, "This account has no password. Use your sign-in provider.", 400);
            else if (err instanceof ScaleMuleApiError && err.status === 429) response = errorResponse("RATE_LIMITED", "Please wait and try again.", 429);
            else response = errorResponse("CHANGE_FAILED", "Could not confirm this change. Check the details and try again.", 400);
          }
          if (rotated) {
            const fresh = withRefreshedSession(rotated, session.userId, {}, cookieOptions);
            for (const cookie of fresh.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
          }
          return response;
        }
        // ==================== Switch Account ====================
        // Clears the active session so the user can re-authenticate as a different account.
        // The known accounts cookie is preserved — only the session cookie is cleared.
        case "switch-account": {
          if (!config.enableAccountSwitcher) {
            return errorResponse("NOT_FOUND", "Account switcher not enabled", 404);
          }
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          if (session) {
            try {
              await sm.auth.logout(session.sessionToken);
            } catch {
            }
          }
          const switchResponse = clearSession({ message: "Session cleared for account switch" }, cookieOptions);
          const knownAccounts = getKnownAccountsFromRequest(request);
          return new Response(
            JSON.stringify({ success: true, data: { message: "Session cleared for account switch", knownAccounts } }),
            { status: 200, headers: switchResponse.headers }
          );
        }
        // ==================== Forget Account ====================
        // Remove a specific account from the known accounts cookie.
        case "forget-account": {
          if (!config.enableAccountSwitcher) {
            return errorResponse("NOT_FOUND", "Account switcher not enabled", 404);
          }
          const { user_id } = body;
          if (!user_id) {
            return errorResponse("VALIDATION_ERROR", "user_id required", 400);
          }
          const headers2 = new Headers();
          headers2.set("Content-Type", "application/json");
          const existingKnown = getKnownAccountsCookieRaw(request);
          removeKnownAccountFromCookie(headers2, user_id, existingKnown, cookieOptions);
          return new Response(
            JSON.stringify({ success: true, data: { message: "Account forgotten" } }),
            { status: 200, headers: headers2 }
          );
        }
        // ==================== Forget All Accounts ====================
        case "forget-all-accounts": {
          if (!config.enableAccountSwitcher) {
            return errorResponse("NOT_FOUND", "Account switcher not enabled", 404);
          }
          const headers2 = new Headers();
          headers2.set("Content-Type", "application/json");
          clearKnownAccountsCookie(headers2, cookieOptions);
          return new Response(
            JSON.stringify({ success: true, data: { message: "All accounts forgotten" } }),
            { status: 200, headers: headers2 }
          );
        }
        default:
          return errorResponse("NOT_FOUND", `Unknown endpoint: ${path}`, 404);
      }
    } catch (err) {
      if (path === "handoff/exchange" && err instanceof ScaleMuleApiError) {
        return errorResponse(err.code, err.message, err.code === "HANDOFF_UNAVAILABLE" ? 503 : 401);
      }
      if (path.startsWith("mfa/") && err instanceof ScaleMuleApiError) {
        const status = ["CHALLENGE_RATE_LIMITED", "MFA_RATE_LIMITED", "MFA_MAX_ATTEMPTS"].includes(err.code) ? 429 : 400;
        return errorResponse(err.code, err.message, status);
      }
      console.error("[ScaleMule Auth] Error:", err);
      return errorResponse("SERVER_ERROR", "Internal server error", 500);
    }
  };
  const GET2 = async (request, context) => {
    const params = await context?.params;
    const path = params?.scalemule?.join("/") || "";
    try {
      switch (path) {
        // ==================== Get Current User ====================
        case "me": {
          const normCookie = config.enableAccountSwitcher ? normalizeKnownAccountsCookie(request, config.accountSwitcherPrivacy, cookieOptions) : null;
          const withNorm = (resp) => {
            if (normCookie) resp.headers.append("Set-Cookie", normCookie);
            return resp;
          };
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          if (!session) {
            return withNorm(errorResponse("UNAUTHORIZED", "Authentication required", 401));
          }
          let userData;
          let rotated = null;
          try {
            userData = await sm.auth.me(session.sessionToken, {
              onTokenRotated: (newToken) => {
                rotated = newToken;
              }
            });
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            if (isSessionEndedError(apiErr)) {
              return withNorm(clearSession(
                { error: { code: "SESSION_EXPIRED", message: "Session expired" } },
                cookieOptions
              ));
            }
            const failure = errorResponse(
              apiErr?.code || "SESSION_CHECK_FAILED",
              "The session could not be checked",
              apiErr?.status && apiErr.status >= 400 ? apiErr.status : 503
            );
            const refreshedToken = rotated;
            if (refreshedToken) {
              const carrier = withRefreshedSession(refreshedToken, session.userId, {}, cookieOptions);
              for (const cookie of carrier.headers.getSetCookie()) failure.headers.append("Set-Cookie", cookie);
            }
            return withNorm(failure);
          }
          if (rotated) {
            return withNorm(withRefreshedSession(
              rotated,
              session.userId,
              sessionData(userData, rotated),
              cookieOptions
            ));
          }
          return withNorm(successResponse(sessionData(userData, session.sessionToken)));
        }
        // ==================== Get Session Status ====================
        case "session": {
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          return successResponse({
            authenticated: !!session,
            userId: session?.userId || null
          });
        }
        // ==================== Get Known Accounts ====================
        case "known-accounts": {
          if (!config.enableAccountSwitcher) {
            return errorResponse("NOT_FOUND", "Account switcher not enabled", 404);
          }
          const knownAccounts = getKnownAccountsFromRequest(request);
          return successResponse({ knownAccounts });
        }
        default:
          return errorResponse("NOT_FOUND", `Unknown endpoint: ${path}`, 404);
      }
    } catch (err) {
      console.error("[ScaleMule Auth] Error:", err);
      return errorResponse("SERVER_ERROR", "Internal server error", 500);
    }
  };
  const DELETE2 = async (request, context) => {
    const params = await context?.params;
    const path = params?.scalemule?.join("/") || "";
    try {
      switch (path) {
        // ==================== Delete Account ====================
        case "me":
        case "account": {
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          if (!session) {
            return errorResponse("UNAUTHORIZED", "Authentication required", 401);
          }
          const body = await request.json().catch(() => ({}));
          const { password } = body;
          if (!password) {
            return errorResponse("VALIDATION_ERROR", "Password required", 400);
          }
          try {
            await sm.user.deleteAccount(session.sessionToken, password);
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            return errorResponse(
              apiErr?.code || "DELETE_FAILED",
              apiErr?.message || "Failed to delete account",
              400
            );
          }
          return clearSession({ message: "Account deleted successfully" }, cookieOptions);
        }
        default:
          return errorResponse("NOT_FOUND", `Unknown endpoint: ${path}`, 404);
      }
    } catch (err) {
      console.error("[ScaleMule Auth] Error:", err);
      return errorResponse("SERVER_ERROR", "Internal server error", 500);
    }
  };
  const PATCH2 = async (request, context) => {
    const params = await context?.params;
    const path = params?.scalemule?.join("/") || "";
    try {
      switch (path) {
        // ==================== Update Profile ====================
        case "me":
        case "profile": {
          const session = await getSession({ allowBearer: config.sessionMode === "bearer" });
          if (!session) {
            return errorResponse("UNAUTHORIZED", "Authentication required", 401);
          }
          const body = await request.json().catch(() => ({}));
          const { full_name, avatar_url } = body;
          let updatedUser;
          let rotated = null;
          try {
            updatedUser = await sm.user.update(session.sessionToken, { full_name, avatar_url }, {
              onTokenRotated: (newToken) => {
                rotated = newToken;
              }
            });
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            return errorResponse(
              apiErr?.code || "UPDATE_FAILED",
              apiErr?.message || "Failed to update profile",
              400
            );
          }
          if (rotated) {
            return withRefreshedSession(
              rotated,
              session.userId,
              { success: true, data: { user: updatedUser } },
              cookieOptions
            );
          }
          return successResponse({ user: updatedUser });
        }
        default:
          return errorResponse("NOT_FOUND", `Unknown endpoint: ${path}`, 404);
      }
    } catch (err) {
      console.error("[ScaleMule Auth] Error:", err);
      return errorResponse("SERVER_ERROR", "Internal server error", 500);
    }
  };
  const wrap = (handler) => async (request, context) => {
    const params = await context.params;
    const path = params.scalemule || [];
    let response;
    if (path[0] === "client") {
      response = await browserProxy(request, path.slice(1), config);
    } else if (!["GET", "HEAD"].includes(request.method) && (!isSameOriginRequest(request) || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))) {
      response = errorResponse("CSRF_ERROR", "Same-origin JSON request required", 403);
    } else {
      response = await handler(request, context);
    }
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Vary", "Cookie");
    return response;
  };
  return { GET: wrap(GET2), POST: wrap(POST2), DELETE: wrap(DELETE2), PATCH: wrap(PATCH2), PUT: wrap(async () => errorResponse("NOT_FOUND", "Unknown endpoint", 404)) };
}

// src/server/auth.ts
var cookieDomain = typeof process !== "undefined" ? process.env.SCALEMULE_COOKIE_DOMAIN : void 0;
var handlers = createAuthRoutes({
  cookies: cookieDomain ? { domain: cookieDomain } : void 0
});
var { GET, POST, DELETE, PATCH, PUT } = handlers;

exports.DELETE = DELETE;
exports.GET = GET;
exports.PATCH = PATCH;
exports.POST = POST;
exports.PUT = PUT;
