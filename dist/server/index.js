'use strict';

var sdk = require('@scalemule/sdk');
var money = require('@scalemule/money');
var headers = require('next/headers');
var server = require('next/server');
var ledvery = require('@scalemule/ledvery');
var ai = require('@scalemule/ai');
var crypto$1 = require('crypto');
var server$1 = require('@scalemule/sdk/flags/server');

// src/server/client.ts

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
  const headers3 = request.headers;
  let ip;
  ip = sdk.validateIP(headers3.get("x-real-ip"));
  const cfConnectingIp = headers3.get("cf-connecting-ip");
  if (!ip && cfConnectingIp) {
    ip = sdk.validateIP(cfConnectingIp);
  }
  if (!ip) {
    const doConnectingIp = headers3.get("do-connecting-ip");
    if (doConnectingIp) {
      ip = sdk.validateIP(doConnectingIp);
    }
  }
  if (!ip) {
    const realIp = headers3.get("x-real-ip");
    if (realIp) {
      ip = sdk.validateIP(realIp);
    }
  }
  if (!ip) {
    const forwardedFor = headers3.get("x-forwarded-for");
    if (forwardedFor) {
      const firstIp = forwardedFor.split(",")[0]?.trim();
      ip = sdk.validateIP(firstIp);
    }
  }
  if (!ip) {
    const vercelForwarded = headers3.get("x-vercel-forwarded-for");
    if (vercelForwarded) {
      const firstIp = vercelForwarded.split(",")[0]?.trim();
      ip = sdk.validateIP(firstIp);
    }
  }
  if (!ip) {
    const trueClientIp = headers3.get("true-client-ip");
    if (trueClientIp) {
      ip = sdk.validateIP(trueClientIp);
    }
  }
  if (!ip && request.ip) {
    ip = sdk.validateIP(request.ip);
  }
  if (options.trustedIpHeader) {
    const value = headers3.get(options.trustedIpHeader);
    const hop = options.trustedIpHeader === "x-forwarded-for" ? value?.split(",").at(-1)?.trim() : value;
    ip = sdk.validateIP(hop);
  }
  const userAgent = headers3.get("user-agent") || void 0;
  const deviceFingerprint = headers3.get("x-device-fingerprint") || void 0;
  const referrer = withoutAuthSecrets(headers3.get("referer") || void 0);
  const anonymousId = headers3.get("x-anonymous-id") || void 0;
  return {
    ip,
    userAgent,
    deviceFingerprint,
    referrer,
    anonymousId
  };
}
function extractClientContextFromReq(req) {
  const headers3 = req.headers;
  const getHeader = (name) => {
    const value = headers3[name.toLowerCase()];
    if (Array.isArray(value)) {
      return value[0];
    }
    return value;
  };
  let ip;
  ip = sdk.validateIP(getHeader("x-real-ip"));
  const cfConnectingIp = getHeader("cf-connecting-ip");
  if (!ip && cfConnectingIp) {
    ip = sdk.validateIP(cfConnectingIp);
  }
  if (!ip) {
    const doConnectingIp = getHeader("do-connecting-ip");
    if (doConnectingIp) {
      ip = sdk.validateIP(doConnectingIp);
    }
  }
  if (!ip) {
    const realIp = getHeader("x-real-ip");
    if (realIp) {
      ip = sdk.validateIP(realIp);
    }
  }
  if (!ip) {
    const forwardedFor = getHeader("x-forwarded-for");
    if (forwardedFor) {
      const firstIp = forwardedFor.split(",")[0]?.trim();
      ip = sdk.validateIP(firstIp);
    }
  }
  if (!ip) {
    const vercelForwarded = getHeader("x-vercel-forwarded-for");
    if (vercelForwarded) {
      const firstIp = vercelForwarded.split(",")[0]?.trim();
      ip = sdk.validateIP(firstIp);
    }
  }
  if (!ip) {
    const trueClientIp = getHeader("true-client-ip");
    if (trueClientIp) {
      ip = sdk.validateIP(trueClientIp);
    }
  }
  if (!ip && req.socket?.remoteAddress) {
    ip = sdk.validateIP(req.socket.remoteAddress);
  }
  const userAgent = getHeader("user-agent");
  const deviceFingerprint = getHeader("x-device-fingerprint");
  const referrer = withoutAuthSecrets(getHeader("referer"));
  const anonymousId = getHeader("x-anonymous-id");
  return {
    ip,
    userAgent,
    deviceFingerprint,
    referrer,
    anonymousId
  };
}
function buildClientContextHeaders(context) {
  const headers3 = {};
  if (!context) {
    return headers3;
  }
  if (context.ip) {
    headers3["x-sm-forwarded-client-ip"] = context.ip;
    headers3["X-Client-IP"] = context.ip;
  }
  if (context.userAgent) {
    headers3["X-Client-User-Agent"] = context.userAgent;
  }
  if (context.deviceFingerprint) {
    headers3["X-Client-Device-Fingerprint"] = context.deviceFingerprint;
  }
  if (context.referrer) {
    headers3["X-Client-Referrer"] = context.referrer;
  }
  if (context.anonymousId) {
    headers3["x-anonymous-id"] = context.anonymousId;
  }
  return headers3;
}
function buildFlagContext(clientContext, extraContext = {}) {
  const context = { ...extraContext };
  if (clientContext?.ip && context.ip_address === void 0) {
    context.ip_address = clientContext.ip;
  }
  return context;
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
function encodePathSegment(segment, name = "path segment") {
  if (!isSafePathSegment(segment)) {
    throw new Error(`Invalid ${name}`);
  }
  return encodeURIComponent(segment);
}
function hasUnsafePathSyntax(path) {
  const pathname = path.split(/[?#]/, 1)[0];
  if (pathname.includes("\\") || CONTROL.test(pathname) || /%5c/i.test(pathname)) return true;
  return pathname.split("/").some((part) => /^(?:\.|%2e){1,2}$/i.test(part));
}

// src/error-context.ts
function withErrorContext(error3, responseData, headers3) {
  const enriched = { ...error3 };
  const meta = responseData?.meta;
  const requestId = meta?.request_id ?? headers3?.get("x-request-id") ?? void 0;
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
function encodePathSegment2(value, name) {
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
        return this.request("GET", `/v1/storage/files/${encodePathSegment2(fileId, "file id")}/info`);
      },
      /**
       * Delete file
       */
      delete: async (userId, fileId) => {
        return this.request("DELETE", `/v1/storage/files/${encodePathSegment2(fileId, "file id")}`, { userId });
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
        const headers3 = {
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
            headers: headers3,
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
        return this.request("DELETE", `/v1/webhooks/${encodePathSegment2(id, "webhook id")}`);
      },
      /**
       * Update a webhook subscription
       */
      update: async (id, data) => {
        return this.request(
          "PATCH",
          `/v1/webhooks/${encodePathSegment2(id, "webhook id")}`,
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
    const headers3 = {
      "x-api-key": this.apiKey,
      "Content-Type": "application/json",
      // Forward client context headers if provided
      ...buildClientContextHeaders(options.clientContext)
    };
    if (options.sessionToken) {
      headers3["Authorization"] = `Bearer ${options.sessionToken}`;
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
        headers: headers3,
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
  const headers3 = new Headers();
  headers3.set("Content-Type", "application/json");
  if (options.partitioned) {
    headers3.append("Set-Cookie", createClearCookieHeader(SESSION_COOKIE_NAME, { ...options, partitioned: false }));
    headers3.append("Set-Cookie", createClearCookieHeader(USER_ID_COOKIE_NAME, { ...options, partitioned: false }));
  }
  headers3.append(
    "Set-Cookie",
    createCookieHeader(SESSION_COOKIE_NAME, loginResponse.session_token, options)
  );
  headers3.append(
    "Set-Cookie",
    createCookieHeader(USER_ID_COOKIE_NAME, loginResponse.user.id, options)
  );
  return new Response(JSON.stringify({ success: true, data: responseBody }), {
    status: 200,
    headers: headers3
  });
}
function withRefreshedSession(sessionToken, userId, responseBody, options = {}) {
  const headers3 = new Headers();
  headers3.set("Content-Type", "application/json");
  if (options.partitioned) {
    headers3.append("Set-Cookie", createClearCookieHeader(SESSION_COOKIE_NAME, { ...options, partitioned: false }));
    headers3.append("Set-Cookie", createClearCookieHeader(USER_ID_COOKIE_NAME, { ...options, partitioned: false }));
  }
  headers3.append(
    "Set-Cookie",
    createCookieHeader(SESSION_COOKIE_NAME, sessionToken, options)
  );
  headers3.append(
    "Set-Cookie",
    createCookieHeader(USER_ID_COOKIE_NAME, userId, options)
  );
  return new Response(JSON.stringify({ success: true, data: responseBody }), {
    status: 200,
    headers: headers3
  });
}
function clearSession(responseBody, options = {}, status = 200) {
  const headers3 = new Headers();
  headers3.set("Content-Type", "application/json");
  appendClearSessionCookies(headers3, options);
  return new Response(JSON.stringify({ success: status < 300, data: responseBody }), {
    status,
    headers: headers3
  });
}
function appendClearSessionCookies(headers3, options) {
  if (options.partitioned) {
    headers3.append("Set-Cookie", createClearCookieHeader(SESSION_COOKIE_NAME, { ...options, partitioned: false }));
    headers3.append("Set-Cookie", createClearCookieHeader(USER_ID_COOKIE_NAME, { ...options, partitioned: false }));
  }
  headers3.append("Set-Cookie", createClearCookieHeader(SESSION_COOKIE_NAME, options));
  headers3.append("Set-Cookie", createClearCookieHeader(USER_ID_COOKIE_NAME, options));
}
function clearSessionWithError(error3, options = {}, status = 401) {
  const headers3 = new Headers();
  headers3.set("Content-Type", "application/json");
  appendClearSessionCookies(headers3, options);
  return new Response(JSON.stringify({ success: false, error: error3 }), {
    status,
    headers: headers3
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
function getSessionFromRequest(request) {
  const cookieHeader = request.headers.get("cookie");
  if (cookieHeader) {
    const cookies4 = Object.fromEntries(
      cookieHeader.split(";").map((c) => {
        const [key, ...rest] = c.trim().split("=");
        return [key, decodeURIComponent(rest.join("="))];
      })
    );
    const sessionToken = cookies4[SESSION_COOKIE_NAME];
    const userId = cookies4[USER_ID_COOKIE_NAME];
    if (sessionToken && userId) {
      return {
        sessionToken,
        userId,
        expiresAt: /* @__PURE__ */ new Date()
      };
    }
  }
  return sessionFromAuthHeaders(
    request.headers.get("authorization"),
    request.headers.get("x-sm-user-id")
  );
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
function appendKnownAccountCookie(headers3, account, existingCookie, options = {}, privacy) {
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
  headers3.append("Set-Cookie", cookie);
}
function removeKnownAccountFromCookie(headers3, userId, existingCookie, options = {}) {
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
  headers3.append("Set-Cookie", cookie);
}
function clearKnownAccountsCookie(headers3, options = {}) {
  const path = options.path ?? "/";
  let cookie = `${KNOWN_ACCOUNTS_COOKIE_NAME}=; Path=${path}; Max-Age=0`;
  if (options.domain) {
    cookie += `; Domain=${options.domain}`;
  }
  headers3.append("Set-Cookie", cookie);
}
function getKnownAccountsFromRequest(request) {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return [];
  const cookies4 = Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const [key, ...rest] = c.trim().split("=");
      return [key, decodeURIComponent(rest.join("="))];
    })
  );
  const raw = cookies4[KNOWN_ACCOUNTS_COOKIE_NAME];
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
  const cookies4 = Object.fromEntries(
    cookieHeader.split(";").map((c) => {
      const [key, ...rest] = c.trim().split("=");
      return [key, decodeURIComponent(rest.join("="))];
    })
  );
  return cookies4[KNOWN_ACCOUNTS_COOKIE_NAME] || null;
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
async function requireSession() {
  const session = await getSession();
  if (!session) {
    throw new Response(
      JSON.stringify({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Authentication required" }
      }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" }
      }
    );
  }
  return session;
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
function generateCSRFToken() {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function withCSRFToken(response, token) {
  const csrfToken = token || generateCSRFToken();
  response.cookies.set(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    // Must be readable by JavaScript to include in requests
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24
    // 24 hours
  });
  return response;
}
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
async function validateCSRFTokenAsync(request, body) {
  const cookieToken = readCsrfCookie(request);
  if (!cookieToken) {
    return "Missing CSRF cookie";
  }
  let requestToken = request.headers.get(CSRF_HEADER_NAME);
  if (!requestToken && body) {
    requestToken = body.csrf_token ?? body._csrf ?? null;
  }
  if (!requestToken) {
    return "Missing CSRF token";
  }
  if (!constantTimeEqual(cookieToken, requestToken)) {
    return "CSRF token mismatch";
  }
  return void 0;
}
function withCSRFProtection(handler) {
  return async (request) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
      const error3 = validateCSRFToken(request);
      if (error3) {
        return server.NextResponse.json(
          { error: "CSRF validation failed", message: error3 },
          { status: 403 }
        );
      }
    }
    return handler(request);
  };
}
async function getCSRFToken() {
  const cookieStore = await headers.cookies();
  let token = cookieStore.get(CSRF_COOKIE_NAME)?.value;
  if (!token) {
    token = generateCSRFToken();
  }
  return token;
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
  const headers3 = new Headers({ "x-api-key": key });
  if (session) headers3.set("Authorization", `Bearer ${session.sessionToken}`);
  for (const name of ["x-anonymous-id", "origin", "content-type", "accept", "user-agent", "range", "if-none-match", "x-idempotency-key", "x-sm-workspace-id"]) {
    const value = request.headers.get(name);
    if (value) headers3.set(name, value);
  }
  try {
    const body = await boundedBody(request);
    const upstream = await fetch(target, { method: request.method, headers: headers3, body, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(6e4) });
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
  const POST = async (request, context) => {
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
          const headers3 = new Headers();
          headers3.set("Content-Type", "application/json");
          const existingKnown = getKnownAccountsCookieRaw(request);
          removeKnownAccountFromCookie(headers3, user_id, existingKnown, cookieOptions);
          return new Response(
            JSON.stringify({ success: true, data: { message: "Account forgotten" } }),
            { status: 200, headers: headers3 }
          );
        }
        // ==================== Forget All Accounts ====================
        case "forget-all-accounts": {
          if (!config.enableAccountSwitcher) {
            return errorResponse("NOT_FOUND", "Account switcher not enabled", 404);
          }
          const headers3 = new Headers();
          headers3.set("Content-Type", "application/json");
          clearKnownAccountsCookie(headers3, cookieOptions);
          return new Response(
            JSON.stringify({ success: true, data: { message: "All accounts forgotten" } }),
            { status: 200, headers: headers3 }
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
  const GET = async (request, context) => {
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
  const DELETE = async (request, context) => {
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
  const PATCH = async (request, context) => {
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
  return { GET: wrap(GET), POST: wrap(POST), DELETE: wrap(DELETE), PATCH: wrap(PATCH), PUT: wrap(async () => errorResponse("NOT_FOUND", "Unknown endpoint", 404)) };
}
function getPrimaryTrackingContextSource(body) {
  if (Array.isArray(body.events)) {
    const firstEvent = body.events.find((event) => event && typeof event === "object" && !Array.isArray(event));
    if (firstEvent && typeof firstEvent === "object" && !Array.isArray(firstEvent)) {
      return firstEvent;
    }
  }
  return body;
}
function buildDefaultTrackingGateContext(args) {
  const source = getPrimaryTrackingContextSource(args.body);
  const extraContext = {};
  for (const key of ["user_id", "anonymous_id", "session_id", "event_name", "page_url"]) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) {
      extraContext[key] = value;
    }
  }
  return buildFlagContext(args.clientContext, extraContext);
}
function createAnalyticsRoutes(config = {}) {
  const sm = createServerClient(config.client);
  const shouldSuppressTracking = async (body, clientContext, request) => {
    const gate = config.trackingGate;
    if (!gate) {
      return false;
    }
    try {
      const contextBuilder = gate.buildContext || ((args) => buildDefaultTrackingGateContext(args));
      const evaluation = await sm.flags.evaluate(
        gate.flagKey,
        contextBuilder({ body, clientContext, request }) || {},
        gate.environment || "prod",
        { clientContext }
      );
      return evaluation?.value === false;
    } catch (err) {
      if (gate.failOpen === false) {
        console.warn(`[ScaleMule Analytics] Tracking gate blocked "${gate.flagKey}" after evaluation failure`, err);
        return true;
      }
      return false;
    }
  };
  const handleTrackEvent = async (body, clientContext) => {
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
      timestamp
      // Legacy field
    } = body;
    if (!event_name) {
      return errorResponse("VALIDATION_ERROR", "event_name is required", 400);
    }
    let trackResult;
    try {
      trackResult = await sm.analytics.trackEvent(
        {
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
          client_timestamp: client_timestamp || timestamp
        },
        { clientContext }
      );
    } catch (err) {
      const apiErr = err instanceof ScaleMuleApiError ? err : null;
      return errorResponse(
        apiErr?.code || "TRACK_FAILED",
        apiErr?.message || "Failed to track event",
        400
      );
    }
    if (config.onEvent) {
      await config.onEvent({ event_name, session_id: trackResult?.session_id });
    }
    return successResponse({ tracked: trackResult?.tracked || 1, session_id: trackResult?.session_id });
  };
  const POST = async (request, context) => {
    try {
      const rawBody = await request.json().catch(() => ({}));
      const body = rawBody && typeof rawBody === "object" && !Array.isArray(rawBody) ? rawBody : {};
      const clientContext = extractClientContext(request, config.clientContext);
      if (await shouldSuppressTracking(body, clientContext, request)) {
        return successResponse({ tracked: 0, suppressed: true }, 202);
      }
      if (config.simpleProxy) {
        return handleTrackEvent(body, clientContext);
      }
      const params = await context?.params;
      const path = params?.scalemule?.join("/") || "";
      switch (path) {
        // ==================== Track Single Event ====================
        case "event":
        case "events":
        case "": {
          return handleTrackEvent(body, clientContext);
        }
        // ==================== Track Batch Events ====================
        case "batch": {
          const { events } = body;
          if (!Array.isArray(events) || events.length === 0) {
            return errorResponse("VALIDATION_ERROR", "events array is required", 400);
          }
          if (events.length > 100) {
            return errorResponse("VALIDATION_ERROR", "Maximum 100 events per batch", 400);
          }
          let batchResult;
          try {
            batchResult = await sm.analytics.trackBatch(events, { clientContext });
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            return errorResponse(
              apiErr?.code || "BATCH_FAILED",
              apiErr?.message || "Failed to track events",
              400
            );
          }
          return successResponse({ tracked: batchResult?.tracked || events.length });
        }
        // ==================== Track Page View ====================
        case "page-view":
        case "pageview": {
          const { page_url, page_title, referrer, session_id, user_id } = body;
          if (!page_url) {
            return errorResponse("VALIDATION_ERROR", "page_url is required", 400);
          }
          let pageViewResult;
          try {
            pageViewResult = await sm.analytics.trackPageView(
              {
                page_url,
                page_title,
                referrer,
                session_id,
                user_id
              },
              { clientContext }
            );
          } catch (err) {
            const apiErr = err instanceof ScaleMuleApiError ? err : null;
            return errorResponse(
              apiErr?.code || "TRACK_FAILED",
              apiErr?.message || "Failed to track page view",
              400
            );
          }
          if (config.onEvent) {
            await config.onEvent({ event_name: "page_viewed", session_id: pageViewResult?.session_id });
          }
          return successResponse({ tracked: pageViewResult?.tracked || 1, session_id: pageViewResult?.session_id });
        }
        default:
          return errorResponse("NOT_FOUND", `Unknown endpoint: ${path}`, 404);
      }
    } catch (err) {
      console.error("[ScaleMule Analytics] Error:", err);
      return successResponse({ tracked: 0 });
    }
  };
  return { POST };
}

// src/server/ledvery-cookies.ts
var SM_LEDVERY_STATE_COOKIE = "sm_ledvery_state";
var SM_LEDVERY_PKCE_VERIFIER_COOKIE = "sm_ledvery_pkce_verifier";
var SM_LEDVERY_NONCE_COOKIE = "sm_ledvery_nonce";
var SM_LEDVERY_ID_TOKEN_COOKIE = "sm_ledvery_id_token";
var SM_LEDVERY_ACCESS_TOKEN_COOKIE = "sm_ledvery_access_token";
var FLOW_COOKIE_MAX_AGE = 60 * 10;
var SESSION_COOKIE_MAX_AGE = 60 * 60;
function flowCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: FLOW_COOKIE_MAX_AGE
  };
}
function sessionCookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: maxAge ? Math.min(maxAge, SESSION_COOKIE_MAX_AGE) : SESSION_COOKIE_MAX_AGE
  };
}
function setLedveryFlowCookies(response, params) {
  const opts = flowCookieOptions();
  setCookie(response, SM_LEDVERY_STATE_COOKIE, params.state, opts);
  setCookie(response, SM_LEDVERY_PKCE_VERIFIER_COOKIE, params.codeVerifier, opts);
  setCookie(response, SM_LEDVERY_NONCE_COOKIE, params.nonce, opts);
}
function validateAndConsumeLedveryFlowCookies(request, callbackState) {
  const cookieState = getCookie(request, SM_LEDVERY_STATE_COOKIE);
  const codeVerifier = getCookie(request, SM_LEDVERY_PKCE_VERIFIER_COOKIE);
  const nonce = getCookie(request, SM_LEDVERY_NONCE_COOKIE);
  if (!cookieState) return "Missing Ledvery state cookie - session may have expired";
  if (!callbackState) return "Missing state parameter in callback";
  if (!constantTimeEqual(cookieState, callbackState)) return "Ledvery state mismatch - possible CSRF attack";
  if (!codeVerifier) return "Missing PKCE verifier cookie";
  if (!nonce) return "Missing nonce cookie";
  return { codeVerifier, nonce };
}
function setLedverySession(response, session, opts) {
  const cookieOpts = sessionCookieOptions(opts?.cookies?.maxAge);
  if (opts?.cookies?.domain) cookieOpts.domain = opts.cookies.domain;
  if (opts?.cookies?.path) cookieOpts.path = opts.cookies.path;
  if (opts?.cookies?.sameSite) cookieOpts.sameSite = opts.cookies.sameSite;
  if (opts?.cookies?.secure !== void 0) cookieOpts.secure = opts.cookies.secure;
  const sessionPayload = JSON.stringify({
    idToken: session.idToken,
    claims: session.claims,
    expiresAt: session.expiresAt
  });
  setCookie(response, SM_LEDVERY_ID_TOKEN_COOKIE, sessionPayload, cookieOpts);
  if (opts?.storeAccessToken && session.accessToken) {
    setCookie(response, SM_LEDVERY_ACCESS_TOKEN_COOKIE, session.accessToken, cookieOpts);
  }
}
function getLedverySession(request) {
  const raw = getCookie(request, SM_LEDVERY_ID_TOKEN_COOKIE);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return {
      idToken: parsed.idToken || "",
      claims: parsed.claims,
      expiresAt: parsed.expiresAt
    };
  } catch {
    return null;
  }
}
function clearLedverySession(response) {
  deleteCookie(response, SM_LEDVERY_ID_TOKEN_COOKIE);
  deleteCookie(response, SM_LEDVERY_ACCESS_TOKEN_COOKIE);
}
function clearLedveryFlowCookies(response) {
  deleteCookie(response, SM_LEDVERY_STATE_COOKIE);
  deleteCookie(response, SM_LEDVERY_PKCE_VERIFIER_COOKIE);
  deleteCookie(response, SM_LEDVERY_NONCE_COOKIE);
}
function getCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : void 0;
}
function setCookie(response, name, value, opts) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${opts.path}`,
    `Max-Age=${opts.maxAge}`,
    `SameSite=${opts.sameSite.charAt(0).toUpperCase() + opts.sameSite.slice(1)}`
  ];
  if (opts.httpOnly) parts.push("HttpOnly");
  if (opts.secure) parts.push("Secure");
  if (opts.domain) parts.push(`Domain=${opts.domain}`);
  response.headers.append("Set-Cookie", parts.join("; "));
}
function deleteCookie(response, name) {
  response.headers.append("Set-Cookie", `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`);
}

// src/server/redirect.ts
function normalizeOrigin(origin) {
  try {
    const u = new URL(origin);
    return `${u.protocol}//${u.host}`.toLowerCase();
  } catch {
    return null;
  }
}
function isSafeSchemeRelative(input) {
  return !(input.startsWith("//") || input.startsWith("\\"));
}
function validateSafeRedirect(input, opts = {}) {
  const defaultPath = opts.defaultPath ?? "/";
  if (!input || typeof input !== "string") return defaultPath;
  const trimmed = input.trim();
  if (!trimmed) return defaultPath;
  if (/[\u0000-\u001f\u007f\\]/.test(trimmed)) return defaultPath;
  if (!isSafeSchemeRelative(trimmed)) return defaultPath;
  const colon = trimmed.indexOf(":");
  if (colon > 0 && colon < 15) {
    const scheme = trimmed.slice(0, colon).toLowerCase();
    if (/^[a-z][a-z0-9+.-]*$/.test(scheme) && scheme !== "http" && scheme !== "https") {
      return defaultPath;
    }
  }
  if (trimmed.startsWith("/")) {
    if (trimmed.length > 1 && trimmed[1] === "\\") return defaultPath;
    return trimmed;
  }
  const allowed = (opts.allowedOrigins ?? []).map(normalizeOrigin).filter((o) => o !== null);
  try {
    const parsed = new URL(trimmed);
    const origin = `${parsed.protocol}//${parsed.host}`.toLowerCase();
    if (!allowed.includes(origin)) return defaultPath;
    if (opts.stripSameOriginHost !== false) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}` || "/";
    }
    return trimmed;
  } catch {
    return defaultPath;
  }
}
function isSafeRedirect(input, opts = {}) {
  if (!input || typeof input !== "string") return false;
  const defaultPath = `__unsafe_sentinel_${Math.random()}`;
  const resolved = validateSafeRedirect(input, { ...opts, defaultPath });
  return resolved !== defaultPath;
}

// src/server/ledvery.ts
function createLedveryRoutes(config) {
  const client = new ledvery.LedveryClient({
    issuer: config.issuer,
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    redirectUri: config.redirectUri,
    fetch: config.fetch
  });
  const postLoginRedirect = config.postLoginRedirect || "/";
  const postLogoutRedirect = config.postLogoutRedirect || "/";
  const defaultScope = config.defaultScope || "openid email profile";
  async function handleLogin(request) {
    const url = new URL(request.url);
    const returnTo = url.searchParams.get("returnTo");
    const validatedReturnTo = validateSafeRedirect(returnTo, { defaultPath: postLoginRedirect });
    const authResult = await client.createAuthorizationUrl({
      scope: defaultScope
    });
    const response = new Response(null, {
      status: 302,
      headers: { Location: authResult.url }
    });
    setLedveryFlowCookies(response, {
      state: authResult.state,
      codeVerifier: authResult.codeVerifier,
      nonce: authResult.nonce
    });
    if (validatedReturnTo !== postLoginRedirect) {
      response.headers.append(
        "Set-Cookie",
        `sm_ledvery_return_to=${encodeURIComponent(validatedReturnTo)}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${process.env.NODE_ENV === "production" ? "; Secure" : ""}`
      );
    }
    return response;
  }
  async function handleCallback(request) {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const callbackState = url.searchParams.get("state");
    if (!code) {
      const error3 = url.searchParams.get("error");
      const errorDesc = url.searchParams.get("error_description");
      return new Response(
        JSON.stringify({ error: error3 || "missing_code", message: errorDesc || "No authorization code in callback" }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
    const flowResult = validateAndConsumeLedveryFlowCookies(request, callbackState);
    if (typeof flowResult === "string") {
      return new Response(
        JSON.stringify({ error: "state_mismatch", message: flowResult }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
    let session;
    try {
      session = await client.exchangeCode({
        code,
        codeVerifier: flowResult.codeVerifier,
        receivedState: callbackState,
        expectedState: getCookieValue(request, "sm_ledvery_state"),
        expectedNonce: flowResult.nonce
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: "code_exchange_failed", message: err instanceof Error ? err.message : "Code exchange failed" }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
    const returnTo = getCookieValue(request, "sm_ledvery_return_to");
    const redirectTo = validateSafeRedirect(returnTo, { defaultPath: postLoginRedirect });
    const response = new Response(null, {
      status: 302,
      headers: { Location: redirectTo }
    });
    setLedverySession(response, {
      idToken: session.idToken,
      accessToken: session.accessToken,
      claims: session.claims,
      expiresAt: session.expiresAt.toISOString()
    }, {
      storeAccessToken: config.storeAccessToken,
      cookies: config.cookies
    });
    clearLedveryFlowCookies(response);
    response.headers.append("Set-Cookie", "sm_ledvery_return_to=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
    return response;
  }
  function handleSession(request) {
    const session = getLedverySession(request);
    if (!session) {
      return new Response(JSON.stringify({ session: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    const expiresAt = new Date(session.expiresAt);
    if (expiresAt <= /* @__PURE__ */ new Date()) {
      return new Response(JSON.stringify({ session: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    }
    return new Response(
      JSON.stringify({
        session: {
          sub: session.claims.sub,
          email: session.claims.email,
          email_verified: session.claims.email_verified,
          name: session.claims.name,
          idp: session.claims.idp,
          expiresAt: session.expiresAt
        }
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }
  function handleLogout(request) {
    const session = getLedverySession(request);
    const idToken = session?.idToken;
    if (config.gatewayUrl) {
      let rpLogoutUrl = `${config.gatewayUrl}/v1/auth/oauth/ledvery/logout?post_logout_redirect_uri=${encodeURIComponent(postLogoutRedirect)}`;
      if (idToken) {
        rpLogoutUrl += `&id_token_hint=${encodeURIComponent(idToken)}`;
      }
      const response2 = new Response(null, {
        status: 302,
        headers: { Location: rpLogoutUrl }
      });
      clearLedverySession(response2);
      return response2;
    }
    const response = new Response(null, {
      status: 302,
      headers: { Location: postLogoutRedirect }
    });
    clearLedverySession(response);
    return response;
  }
  async function handler(request, context) {
    const params = await context.params;
    const action = params.action?.[0] || "";
    switch (action) {
      case "login":
        return handleLogin(request);
      case "callback":
        return handleCallback(request);
      case "session":
        return handleSession(request);
      case "logout":
        return handleLogout(request);
      default:
        return new Response(
          JSON.stringify({ error: "not_found", message: `Unknown Ledvery route: ${action}` }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
    }
  }
  return {
    GET: handler,
    POST: handler
  };
}
function getCookieValue(request, name) {
  const header = request.headers.get("cookie") || "";
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : void 0;
}

// src/ledvery-methods.ts
var LEDVERY_SIGN_IN_METHODS = ["email", "facebook", "google", "apple"];
function orderLedverySignInMethods(values) {
  return LEDVERY_SIGN_IN_METHODS.filter((method) => values.includes(method));
}

// src/server/ledvery-sign-in-methods.ts
var LEDVERY_FALLBACK_SIGN_IN_METHODS = ["google", "email"];
var KEEP_MS = 3e4;
var TIMEOUT_MS = 1500;
var kept = /* @__PURE__ */ new Map();
var reported = /* @__PURE__ */ new Map();
var MethodsFailure = class extends Error {
  constructor(kind, detail) {
    super(detail);
    this.kind = kind;
    this.detail = detail;
  }
};
function report(key, clientId, failure) {
  const kinds = reported.get(key) ?? /* @__PURE__ */ new Set();
  reported.set(key, kinds);
  if (kinds.has(failure.kind)) return;
  kinds.add(failure.kind);
  console.warn(
    `[scalemule] Ledvery sign-in methods for client "${clientId}" are unavailable (${failure.detail}); showing ${LEDVERY_FALLBACK_SIGN_IN_METHODS.join(" and ")}. Reported once until Ledvery answers.`
  );
}
async function ask(issuer, clientId) {
  let response;
  try {
    response = await fetch(`${issuer}/clients/${encodeURIComponent(clientId)}/sign-in-methods`, {
      headers: { accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (error3) {
    const timedOut = error3 instanceof Error && (error3.name === "TimeoutError" || error3.name === "AbortError");
    throw new MethodsFailure("network", timedOut ? `no answer in ${TIMEOUT_MS} ms` : "network error");
  }
  if (!response.ok) throw new MethodsFailure("status", `HTTP ${response.status}`);
  let body;
  try {
    body = await response.json();
  } catch {
    throw new MethodsFailure("invalid", "the answer is not JSON");
  }
  const record = (value) => value && typeof value === "object" ? value : null;
  const answer = record(record(body)?.data) ?? record(body);
  if (!answer || !Array.isArray(answer.methods)) throw new MethodsFailure("invalid", "the answer has no method list");
  if (answer.client_id !== void 0 && answer.client_id !== clientId) {
    throw new MethodsFailure("invalid", "the answer is for another client");
  }
  const methods = orderLedverySignInMethods(answer.methods);
  if (!methods.length) throw new MethodsFailure("invalid", "the answer names no method the card knows");
  return methods;
}
async function getLedverySignInMethods(options) {
  const clientId = options.clientId;
  let issuer;
  try {
    issuer = new URL(options.issuer ?? process.env.SCALEMULE_LEDVERY_ISSUER ?? "https://api.ledvery.com").origin;
  } catch {
    report("invalid-issuer", clientId, new MethodsFailure("invalid", "the Ledvery issuer is not an address"));
    return [...LEDVERY_FALLBACK_SIGN_IN_METHODS];
  }
  const key = `${issuer} ${clientId}`;
  const now = Date.now();
  const known = kept.get(key);
  if (known && known.until > now) return [...await known.methods];
  const methods = ask(issuer, clientId).then(
    (answer) => {
      reported.delete(key);
      return answer;
    },
    (error3) => {
      report(key, clientId, error3 instanceof MethodsFailure ? error3 : new MethodsFailure("invalid", "unexpected error"));
      return [...LEDVERY_FALLBACK_SIGN_IN_METHODS];
    }
  );
  kept.set(key, { until: now + KEEP_MS, methods });
  return [...await methods];
}

// src/server/ledvery-native-sign-in.ts
var LEDVERY_NATIVE_SIGN_IN_OFF = Object.freeze({
  email: false,
  phone: false,
  phoneCountryCodes: []
});
var KEEP_MS2 = 3e4;
var TIMEOUT_MS2 = 1500;
var kept2 = /* @__PURE__ */ new Map();
var reported2 = /* @__PURE__ */ new Set();
function off() {
  return { ...LEDVERY_NATIVE_SIGN_IN_OFF, phoneCountryCodes: [] };
}
function readLedveryNativeSignIn(body) {
  const record = (value) => value && typeof value === "object" ? value : null;
  const answer = record(record(body)?.data) ?? record(body);
  if (!answer || typeof answer.email !== "boolean" || typeof answer.phone !== "boolean") return null;
  const codes = Array.isArray(answer.phone_country_codes) ? answer.phone_country_codes.filter(
    (code) => typeof code === "string" && /^[1-9][0-9]{0,3}$/.test(code)
  ) : [];
  return { email: answer.email, phone: answer.phone && codes.length > 0, phoneCountryCodes: answer.phone ? codes : [] };
}
async function ask2(gateway, apiKey) {
  const response = await fetch(`${gateway}/v1/auth/oauth/ledvery/native-sign-in`, {
    headers: { accept: "application/json", "x-api-key": apiKey },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS2)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const answer = readLedveryNativeSignIn(await response.json());
  if (!answer) throw new Error("unreadable answer");
  return answer;
}
async function getLedveryNativeSignIn(options = {}) {
  const apiKey = options.client?.apiKey ?? process.env.SCALEMULE_API_KEY;
  let gateway;
  try {
    if (!apiKey) throw new Error("Missing SCALEMULE_API_KEY");
    gateway = resolveGatewayUrl({ ...options.client, apiKey }).replace(/\/+$/, "");
  } catch (error3) {
    if (!reported2.has("config")) {
      reported2.add("config");
      console.warn(`[scalemule] In-card sign-in is off: ${error3 instanceof Error ? error3.message : "no gateway"}.`);
    }
    return off();
  }
  const key = gateway;
  const now = Date.now();
  const known = kept2.get(key);
  if (known && known.until > now) return { ...await known.answer };
  const answer = ask2(gateway, apiKey).then(
    (value) => {
      reported2.delete(key);
      return value;
    },
    (error3) => {
      if (!reported2.has(key)) {
        reported2.add(key);
        console.warn(
          `[scalemule] In-card sign-in settings are unavailable (${error3 instanceof Error ? error3.message : "error"}); the card sends email to Ledvery. Reported once until Auth answers.`
        );
      }
      return off();
    }
  );
  kept2.set(key, { until: now + KEEP_MS2, answer });
  return { ...await answer };
}

// src/ledvery-preferences.ts
var LAST = "__Host-sm-ledvery-last";
var MONTH = 30 * 86400;
function lastMethodCookie(value) {
  if (value !== "phone" && value !== "passkey" && !LEDVERY_SIGN_IN_METHODS.some((method) => method === value)) return;
  return LAST + "=" + value + "; Path=/; Secure; SameSite=Lax; Max-Age=" + MONTH;
}

// src/server/ledvery-sign-in.ts
var DEFAULT_PROVIDERS = {
  google: "google",
  apple: "apple_web",
  email: "scalemule_consumer"
};
var UPSTREAMS = ["google", "scalemule_consumer", "apple_web", "facebook"];
var FLOW_SECONDS = 600;
var UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
var VISITOR_ID = /^[A-Za-z0-9_-]{8,128}$/;
function readCookie(request, name) {
  const header = request.headers.get("cookie");
  if (!header) return void 0;
  for (const part of header.split(";")) {
    const at = part.indexOf("=");
    if (at < 0 || part.slice(0, at).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(at + 1).trim());
    } catch {
      return void 0;
    }
  }
  return void 0;
}
function sameText(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
function ledveryLinkPending(cookieStore) {
  if (cookieStore.has("__Host-sm-ledvery-link")) return true;
  return process.env.NODE_ENV !== "production" && cookieStore.has("sm-ledvery-link");
}
function createLedverySignInRoutes(config) {
  const origin = new URL(config.origin).origin;
  const secure = origin.startsWith("https://");
  const basePath = (config.basePath ?? "/api/auth/ledvery").replace(/\/+$/, "");
  const signInPath = config.signInPath ?? "/sign-in";
  const defaultReturn = config.defaultReturn ?? "/";
  const issuer = new URL(config.issuer ?? process.env.SCALEMULE_LEDVERY_ISSUER ?? "https://api.ledvery.com").origin;
  const callbackPath = config.callbackPath ?? basePath + "/callback";
  const linkPath = config.linkPath ?? signInPath;
  for (const path of [callbackPath, ...config.linkPath === void 0 ? [] : [linkPath]]) {
    if (!/^\/(?!\/)[a-zA-Z0-9._~/-]+$/.test(path) || new URL(path, origin).pathname !== path)
      throw new Error("Ledvery requires a same-origin path");
  }
  const callback = origin + callbackPath;
  const providers = config.providers ?? (config.discoverMethods ? { ...DEFAULT_PROVIDERS, facebook: "facebook" } : DEFAULT_PROVIDERS);
  for (const [name, upstream] of Object.entries(providers)) {
    if (!UPSTREAMS.includes(upstream)) throw new Error(`Unknown Ledvery upstream for "${name}": ${upstream}`);
  }
  const firstProvider = Object.keys(providers)[0];
  const prefix = secure ? "__Host-sm-ledvery-" : "sm-ledvery-";
  const STATE = prefix + "state";
  const NEXT = prefix + "return";
  const LINK = prefix + "link";
  const PROVIDER = prefix + "provider";
  const VISITOR = prefix + "visitor";
  const FRESH = prefix + "fresh";
  const FLOW = [STATE, NEXT, LINK, PROVIDER, VISITOR, FRESH];
  const returnTo = (value) => {
    const chosen = config.returnTo ? config.returnTo(value) : validateSafeRedirect(value, { defaultPath: defaultReturn });
    try {
      const target = new URL(chosen, origin);
      if (target.origin === origin && !target.pathname.startsWith("//")) {
        return target.pathname + target.search + target.hash;
      }
    } catch {
    }
    return defaultReturn;
  };
  function fromThisApplication(request) {
    const site = request.headers.get("sec-fetch-site");
    if (site) return site === "same-origin";
    const referer = request.headers.get("referer");
    if (!referer) return false;
    try {
      return new URL(referer).origin === origin;
    } catch {
      return false;
    }
  }
  function flowCookie(name, value, maxAge = FLOW_SECONDS) {
    return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
  }
  function privateHeaders(headers3) {
    headers3.set("Cache-Control", "private, no-store");
    headers3.set("Referrer-Policy", "no-referrer");
    return headers3;
  }
  function clearFlow(headers3) {
    for (const name of FLOW) headers3.append("Set-Cookie", flowCookie(name, "", 0));
    return privateHeaders(headers3);
  }
  function redirect(location, headers3 = new Headers()) {
    headers3.set("Location", typeof location === "string" ? new URL(location, origin).toString() : location.toString());
    return new Response(null, { status: 303, headers: headers3 });
  }
  function fail(code, next) {
    const target = new URL(signInPath, origin);
    target.search = new URLSearchParams({ error: code, next }).toString();
    return redirect(target, clearFlow(new Headers()));
  }
  function json2(body, status, headers3 = new Headers()) {
    headers3.set("Content-Type", "application/json");
    return new Response(JSON.stringify(body), { status, headers: privateHeaders(headers3) });
  }
  function apiKey() {
    const key = config.client?.apiKey ?? process.env.SCALEMULE_API_KEY;
    if (!key) throw new Error("Missing SCALEMULE_API_KEY");
    return key;
  }
  function gateway() {
    return resolveGatewayUrl({ ...config.client}).replace(/\/+$/, "");
  }
  async function auth(request, path, body, visitor) {
    const context = extractClientContext(request, config.clientContext);
    if (!context.anonymousId && visitor) context.anonymousId = visitor;
    const response = await fetch(`${gateway()}/v1/auth/oauth/ledvery/${path}`, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(2e4),
      headers: { ...buildClientContextHeaders(context), "x-api-key": apiKey(), "content-type": "application/json" },
      body: body ? JSON.stringify(body) : void 0
    });
    const result = await response.json().catch(() => ({}));
    return { response, result };
  }
  function sessionCookies(data) {
    if (!data?.session_token || !data.user?.id || !UUID.test(data.user.id)) return null;
    const session = withSession(
      { session_token: data.session_token, user: { id: data.user.id } },
      {},
      { secure, sameSite: "lax", ...config.cookies }
    );
    return session.headers.getSetCookie();
  }
  async function signedIn(data, provider, request, headers3) {
    const hint = lastMethodCookie(provider);
    if (hint) headers3.append("Set-Cookie", hint);
    if (!config.onSignedIn || !data?.user?.id) return;
    try {
      const extra = await config.onSignedIn(
        { userId: data.user.id, isNewUser: data.is_new_user === true, isNewLink: data.is_new_link === true, provider },
        request
      );
      for (const cookie of (extra && Array.isArray(extra.cookies) ? extra.cookies : []).slice(0, 8)) {
        if (typeof cookie !== "string" || cookie.length > 4096 || /[\r\n]/.test(cookie)) continue;
        const name = cookie.slice(0, Math.max(0, cookie.indexOf("="))).trim();
        if (!/^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/.test(name) || name.startsWith("sm_") || FLOW.includes(name)) continue;
        headers3.append("Set-Cookie", cookie);
      }
    } catch {
    }
  }
  async function hasActiveAccount(request) {
    const session = readCookie(request, SESSION_COOKIE_NAME);
    if (!session) return false;
    const response = await fetch(`${gateway()}/v1/auth/me`, {
      headers: { "x-api-key": apiKey(), authorization: "Bearer " + session },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(1e4)
    });
    if (response.status === 401) return false;
    if (!response.ok) throw new Error("Current account lookup failed");
    return true;
  }
  const GET = async (request, context) => {
    const { action } = await context.params;
    if (action === "methods" && config.discoverMethods) {
      const [available, inCard] = await Promise.all([
        getLedverySignInMethods({ clientId: config.clientId, issuer }),
        getLedveryNativeSignIn({ client: config.client })
      ]);
      const methods = available.filter((method) => Object.prototype.hasOwnProperty.call(providers, method));
      return json2({ methods, inCard }, 200);
    }
    if (action !== "start" && action !== "callback") return new Response(null, { status: 404 });
    const query = new URL(request.url).searchParams;
    const next = returnTo(action === "start" ? query.get("next") : readCookie(request, NEXT));
    try {
      if (await hasActiveAccount(request)) return redirect(next, clearFlow(new Headers()));
      if (action === "start") {
        const provider = query.get("provider") ?? firstProvider;
        const upstream = Object.prototype.hasOwnProperty.call(providers, provider) ? providers[provider] : void 0;
        if (!upstream) return fail("unavailable", next);
        const fresh = query.get("fresh") === "1";
        const { response: response2, result: result2 } = await auth(
          request,
          "authorize?" + new URLSearchParams({ redirect_uri: callback, upstream, ...fresh ? { prompt: "login" } : {} })
        );
        const { url, state: state2 } = result2.data ?? {};
        if (!response2.ok || !url || !state2 || state2.length > 1024) return fail("unavailable", next);
        let address;
        try {
          address = new URL(url);
        } catch {
          return fail("unavailable", next);
        }
        if (address.origin !== issuer || address.pathname !== "/authorize" || address.username || address.password || address.searchParams.get("state") !== state2 || address.searchParams.get("redirect_uri") !== callback || address.searchParams.get("client_id") !== config.clientId || address.searchParams.getAll("upstream").join() !== upstream) {
          return fail("unavailable", next);
        }
        const headers4 = clearFlow(new Headers());
        headers4.append("Set-Cookie", flowCookie(STATE, state2));
        headers4.append("Set-Cookie", flowCookie(NEXT, next));
        headers4.append("Set-Cookie", flowCookie(PROVIDER, provider));
        const named = fromThisApplication(request) ? query.get("visitor") ?? request.headers.get("x-anonymous-id") : null;
        const visitor2 = named && VISITOR_ID.test(named) ? named : readCookie(request, VISITOR);
        if (visitor2 && VISITOR_ID.test(visitor2)) headers4.append("Set-Cookie", flowCookie(VISITOR, visitor2));
        if (fresh) headers4.append("Set-Cookie", flowCookie(FRESH, "1"));
        return redirect(address, headers4);
      }
      const stored = readCookie(request, STATE);
      const state = query.get("state");
      if (!state || !stored || state.length > 1024 || !sameText(state, stored)) return fail("expired", next);
      if (query.has("error")) return fail("cancelled", next);
      const code = query.get("code");
      if (!code || code.length > 4096) return fail("expired", next);
      const visitor = readCookie(request, VISITOR);
      const { response, result } = await auth(
        request,
        "callback?" + new URLSearchParams({ code, state }),
        void 0,
        visitor && VISITOR_ID.test(visitor) ? visitor : void 0
      );
      const challenge = result.data?.challenge_id;
      if (response.status === 409 && result.error?.code === "LINK_REQUIRED" && challenge && UUID.test(challenge)) {
        const methods = Array.isArray(result.data?.methods) ? result.data.methods : [];
        const provider = readCookie(request, PROVIDER);
        if (methods.includes("sign_in_again") && readCookie(request, FRESH) !== "1" && provider && Object.prototype.hasOwnProperty.call(providers, provider)) {
          const again = new URL(basePath + "/start", origin);
          again.search = new URLSearchParams({ provider, next, fresh: "1" }).toString();
          const headers5 = clearFlow(new Headers());
          if (visitor && VISITOR_ID.test(visitor)) headers5.append("Set-Cookie", flowCookie(VISITOR, visitor));
          return redirect(again, headers5);
        }
        const target = new URL(linkPath, origin);
        target.search = new URLSearchParams({ link: "1" }).toString();
        const headers4 = clearFlow(new Headers());
        headers4.append("Set-Cookie", flowCookie(LINK, challenge));
        headers4.append("Set-Cookie", flowCookie(NEXT, next));
        return redirect(target, headers4);
      }
      if (result.error?.code === "MFA_REQUIRED" || result.error?.code === "MFA_SETUP_REQUIRED") {
        return fail("mfa_required", next);
      }
      if (!response.ok || result.success === false) return fail("denied", next);
      const cookies4 = sessionCookies(result.data);
      if (!cookies4) return fail("unavailable", next);
      const headers3 = clearFlow(new Headers());
      for (const cookie of cookies4) headers3.append("Set-Cookie", cookie);
      await signedIn(result.data, readCookie(request, PROVIDER), request, headers3);
      return redirect(next, headers3);
    } catch {
      return fail("unavailable", next);
    }
  };
  function fromOwnPage(request) {
    return request.headers.get("origin") === origin && request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
  }
  function refusal(result, status, fallback) {
    const code = typeof result.error?.code === "string" && result.error.code.length <= 64 ? result.error.code : fallback;
    const message = status >= 400 && status < 500 && typeof result.error?.message === "string" && result.error.message.length <= 300 ? result.error.message : void 0;
    return json2({ success: false, error: message ? { code, message } : { code } }, status >= 400 && status < 600 ? status : 502);
  }
  const NATIVE = {
    "email-start": { path: "email-native/start", field: "email", finish: false },
    "email-finish": { path: "email-native/finish", field: "email", finish: true },
    "phone-start": { path: "phone-native/start", field: "phone", finish: false },
    "phone-finish": { path: "phone-native/verify", field: "phone", finish: true }
  };
  async function native(request, action) {
    const step = NATIVE[action];
    const refuse = (code, status) => json2({ success: false, error: { code } }, status);
    if (!fromOwnPage(request)) return refuse("FORBIDDEN", 403);
    const input = await request.json().catch(() => null);
    const text = (value, max) => typeof value === "string" && value.trim() && value.length <= max ? value.trim() : void 0;
    const contact = text(input?.[step.field], step.field === "email" ? 320 : 40);
    if (!contact) return refuse(step.field === "email" ? "EMAIL_INVALID" : "PHONE_NUMBER_INVALID", 400);
    try {
      if (!step.finish) {
        const { response: response2, result: result2 } = await auth(request, step.path, { [step.field]: contact });
        if (!response2.ok || result2.success === false) return refusal(result2, response2.status, "UNAVAILABLE");
        const data = result2.data ?? {};
        return json2(
          {
            success: true,
            data: {
              [step.field]: typeof data[step.field] === "string" ? data[step.field] : contact,
              attempt_id: data.attempt_id,
              resend_after_seconds: data.resend_after_seconds,
              expires_in_seconds: data.expires_in_seconds
            }
          },
          200
        );
      }
      const code = text(input?.code, 16);
      const attempt = text(input?.attempt_id, 64);
      if (!code || !attempt) return refuse(step.field === "email" ? "EMAIL_CODE_INVALID" : "PHONE_CODE_INVALID", 400);
      const next = returnTo(text(input?.next, 2048));
      if (await hasActiveAccount(request)) return json2({ success: true, data: { next, is_new_user: false } }, 200);
      const enrolled = config.enrolledPhoneOnly && step.field === "phone";
      const { response, result } = await auth(request, enrolled ? "reader-methods" : step.path, {
        [step.field]: contact,
        code,
        attempt_id: attempt,
        ...enrolled ? { action: "phone_login" } : {}
      });
      if (response.status === 202 && result.error?.code === "MFA_REQUIRED" && config.onMfaRequired) {
        return config.onMfaRequired(result.error.message ?? "", step.field);
      }
      const challenge = result.data?.challenge_id;
      if (response.status === 409 && result.error?.code === "LINK_REQUIRED" && challenge && UUID.test(challenge)) {
        const target = new URL(linkPath, origin);
        target.search = new URLSearchParams({ link: "1" }).toString();
        const headers4 = clearFlow(new Headers());
        headers4.append("Set-Cookie", flowCookie(LINK, challenge));
        headers4.append("Set-Cookie", flowCookie(NEXT, next));
        return json2(
          { success: false, error: { code: "LINK_REQUIRED" }, data: { redirect: target.pathname + target.search } },
          409,
          headers4
        );
      }
      if (!response.ok || result.success === false) return refusal(result, response.status, "UNAVAILABLE");
      const cookies4 = sessionCookies(result.data);
      if (!cookies4) return refuse("UNAVAILABLE", 503);
      const headers3 = clearFlow(new Headers());
      for (const cookie of cookies4) headers3.append("Set-Cookie", cookie);
      await signedIn(result.data, step.field, request, headers3);
      return json2({ success: true, data: { next, is_new_user: result.data?.is_new_user === true } }, 200, headers3);
    } catch {
      return refuse("UNAVAILABLE", 503);
    }
  }
  async function updateProfile(request, action) {
    const refuse = (code, status) => json2({ success: false, error: { code } }, status);
    if (!fromOwnPage(request)) return refuse("FORBIDDEN", 403);
    const session = readCookie(request, SESSION_COOKIE_NAME);
    if (!session) return refuse("UNAUTHORIZED", 401);
    const input = await request.json().catch(() => null);
    const phone = typeof input?.phone === "string" && input.phone.length <= 40 ? input.phone.trim() : void 0;
    const fullName = typeof input?.full_name === "string" ? input.full_name.trim() : "";
    if (action === "profile-name") {
      if (!fullName || fullName.length > 100) return refuse("NAME_INVALID", 400);
    } else if (phone === void 0) return refuse("PHONE_NUMBER_INVALID", 400);
    try {
      const response = await fetch(`${gateway()}/v1/auth/profile`, {
        method: "PATCH",
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(1e4),
        headers: {
          ...buildClientContextHeaders(extractClientContext(request, config.clientContext)),
          "x-api-key": apiKey(),
          authorization: "Bearer " + session,
          "content-type": "application/json"
        },
        body: JSON.stringify(action === "profile-name" ? { full_name: fullName } : { phone })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) return refusal(result, response.status, "UNAVAILABLE");
      if (action === "profile-name") return json2({ success: true, data: {} }, 200);
      return json2({ success: true, data: { phone: typeof result.data?.phone === "string" ? result.data.phone : null } }, 200);
    } catch {
      return refuse("UNAVAILABLE", 503);
    }
  }
  const POST = async (request, context) => {
    const { action } = await context.params;
    if (action && Object.prototype.hasOwnProperty.call(NATIVE, action)) return native(request, action);
    if (action === "phone-number" || action === "profile-name") return updateProfile(request, action);
    if (action !== "link") return new Response(null, { status: 404 });
    const refuse = (code, status) => json2({ success: false, error: { code } }, status);
    if (!fromOwnPage(request)) {
      return refuse("FORBIDDEN", 403);
    }
    const challenge = readCookie(request, LINK);
    if (!challenge || !UUID.test(challenge)) return refuse("LINK_EXPIRED", 400);
    const input = await request.json().catch(() => null);
    if (!input || typeof input.password !== "string" || !input.password || input.password.length > 1024) {
      return refuse("INVALID_CREDENTIALS", 400);
    }
    const optional = (value) => typeof value === "string" && value.length <= 256 ? value : void 0;
    try {
      if (await hasActiveAccount(request)) return refuse("ACCOUNT_CHANGED", 409);
      const { response, result } = await auth(request, "link", {
        challenge_id: challenge,
        password: input.password,
        mfa_code: optional(input.mfa_code),
        challenge_code: optional(input.challenge_code),
        challenge_token: optional(input.challenge_token)
      });
      if (!response.ok || result.success === false) {
        const code = result.error?.code ?? "LINK_FAILED";
        if (code === "LOGIN_CHALLENGE_REQUIRED") {
          let token;
          try {
            token = JSON.parse(result.error?.message ?? "{}").challenge_token;
          } catch {
            token = void 0;
          }
          if (typeof token === "string" && token.length <= 256) {
            return json2({ success: false, code, challenge_token: token }, 409);
          }
        }
        return refuse(code, response.ok ? 400 : response.status);
      }
      const cookies4 = sessionCookies(result.data);
      if (!cookies4) return refuse("UNAVAILABLE", 503);
      const headers3 = clearFlow(new Headers());
      for (const cookie of cookies4) headers3.append("Set-Cookie", cookie);
      await signedIn(result.data, void 0, request, headers3);
      return json2({ success: true, data: { next: returnTo(readCookie(request, NEXT)) } }, 200, headers3);
    } catch {
      return refuse("UNAVAILABLE", 503);
    }
  };
  return { GET, POST };
}

// src/server/push.ts
var TOKEN_ID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
var MAX_BODY_BYTES2 = 64 * 1024;
function errorResponse2(code, message, status) {
  return new Response(
    JSON.stringify({ success: false, error: { code, message } }),
    { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
  );
}
function successResponse2(data, status = 200) {
  return new Response(
    JSON.stringify({ success: true, data }),
    { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
  );
}
function resolvePushTarget(method, segments) {
  if (!Array.isArray(segments) || segments.length === 0 || segments.length > 4) return null;
  if (!segments.every(isSafePathSegment)) return null;
  const s = segments;
  const key = `${method} ${s.join("/")}`;
  if (key === "GET settings/me") return { path: "settings/me", anonymous: true };
  if (key === "POST register") return { path: "register", anonymous: true };
  if (key === "GET preferences" || key === "PUT preferences") return { path: "preferences", anonymous: false };
  if (s[0] === "tokens" && s[1] === "by-id" && s.length >= 3 && TOKEN_ID.test(s[2])) {
    const id = encodeURIComponent(s[2]);
    if (s.length === 3 && method === "DELETE") return { path: `tokens/by-id/${id}`, anonymous: true };
    if (s.length === 4 && s[3] === "user" && (method === "PUT" || method === "DELETE")) {
      return { path: `tokens/by-id/${id}/user`, anonymous: false };
    }
    if (s.length === 4 && s[3] === "notifications" && method === "PUT") {
      return { path: `tokens/by-id/${id}/notifications`, anonymous: false };
    }
  }
  return null;
}
async function readCappedBody(request, limit) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all);
}
function defaultPublishableKey() {
  return typeof process !== "undefined" ? process.env?.NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY : void 0;
}
function createPushRoutes(config) {
  const { apiKey, gatewayUrl, csrf = true } = config;
  const doFetch = config.fetch ?? ((...args) => globalThis.fetch(...args));
  const gateway = gatewayUrl.replace(/\/+$/, "");
  async function handle(request, method, context) {
    let segments;
    try {
      segments = (await context?.params)?.action;
    } catch {
      return errorResponse2("NOT_FOUND", "Not found", 404);
    }
    const target = resolvePushTarget(method, segments);
    if (!target) return errorResponse2("NOT_FOUND", "Not found", 404);
    if (method !== "GET") {
      if (!isSameOriginRequest(request)) {
        return errorResponse2("CSRF_ERROR", "Cross-site request refused", 403);
      }
      if (csrf) {
        const csrfError = validateCSRFToken(request);
        if (csrfError) return errorResponse2("CSRF_ERROR", "CSRF validation failed", 403);
      }
    }
    const headers3 = {};
    const session = getSessionFromRequest(request);
    if (session?.sessionToken) {
      headers3["x-api-key"] = apiKey;
      headers3["Authorization"] = `Bearer ${session.sessionToken}`;
    } else {
      if (!target.anonymous) return errorResponse2("UNAUTHORIZED", "Authentication required", 401);
      const publishableKey = config.publishableKey ?? defaultPublishableKey();
      if (!publishableKey || !publishableKey.startsWith("sm_pb_")) {
        return errorResponse2("UNAUTHORIZED", "Authentication required", 401);
      }
      headers3["x-api-key"] = publishableKey;
      const origin = request.headers.get("origin");
      if (origin) headers3["origin"] = origin;
    }
    Object.assign(
      headers3,
      buildClientContextHeaders(
        extractClientContext(request)
      )
    );
    const init = { method, headers: headers3, redirect: "manual", cache: "no-store" };
    if (method === "POST" || method === "PUT") {
      const declared = Number(request.headers.get("content-length") ?? "0");
      if (declared > MAX_BODY_BYTES2) return errorResponse2("PAYLOAD_TOO_LARGE", "Request body too large", 413);
      const body = await readCappedBody(request, MAX_BODY_BYTES2);
      if (body === null) return errorResponse2("PAYLOAD_TOO_LARGE", "Request body too large", 413);
      if (body) {
        headers3["Content-Type"] = "application/json";
        init.body = body;
      }
    }
    let response;
    try {
      response = await doFetch(`${gateway}/v1/communication/push/${target.path}`, init);
    } catch {
      return errorResponse2("UPSTREAM_UNAVAILABLE", "Push service unavailable", 502);
    }
    if (response.status >= 300 && response.status < 400) {
      return errorResponse2("UPSTREAM_REDIRECT", "Unexpected upstream redirect", 502);
    }
    if (response.status === 204) return successResponse2(null);
    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      let json2;
      try {
        json2 = await response.json();
      } catch {
        return errorResponse2("PUSH_ERROR", "Invalid upstream response", 502);
      }
      if (response.ok) {
        return new Response(JSON.stringify(json2), {
          status: response.status,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
        });
      }
      const errMsg = json2?.error?.message || json2?.message || "Request failed";
      const errCode = json2?.error?.code || json2?.code || "PUSH_ERROR";
      return errorResponse2(errCode, errMsg, response.status);
    }
    const text = await response.text();
    if (response.ok) return successResponse2(text);
    return errorResponse2("PUSH_ERROR", "Request failed", response.status);
  }
  function wrap(method) {
    return async (request, context) => {
      try {
        return await handle(request, method, context);
      } catch {
        return errorResponse2("INTERNAL_ERROR", "Internal error", 500);
      }
    };
  }
  return { GET: wrap("GET"), POST: wrap("POST"), PUT: wrap("PUT"), DELETE: wrap("DELETE") };
}
var RUN_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
var MAX_BODY_BYTES3 = 1048576;
var IDEMPOTENCY_KEY = /^[\x21-\x7e]{1,200}$/;
var OPERATION_KEY = /^[a-z0-9_-]{1,100}$/;
function errorResponse3(code, message, status) {
  return new Response(JSON.stringify({ success: false, error: { code, message } }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
function resolveAiTarget(method, segments) {
  if (segments[0] === "operations") {
    if (segments.length === 1) return method === "GET" ? { kind: "operations" } : null;
    const operation = segments[1];
    if (!operation || !OPERATION_KEY.test(operation) || segments.length !== 3) return null;
    if (segments[2] === "preference" && (method === "PUT" || method === "DELETE")) return { kind: "preference", method, operation };
    if (segments[2] === "settings" && (method === "GET" || method === "PUT")) return { kind: "settings", method, operation };
    return null;
  }
  if (segments[0] !== "runs") return null;
  if (segments.length === 1) return method === "POST" ? { kind: "create" } : null;
  const runId = segments[1];
  if (!runId || !RUN_ID.test(runId)) return null;
  if (segments.length === 2) return method === "GET" ? { kind: "get", runId } : null;
  if (segments.length === 3 && segments[2] === "events" && method === "GET") return { kind: "events", runId };
  if (segments.length === 3 && segments[2] === "cancel" && method === "POST") return { kind: "cancel", runId };
  return null;
}
function hasSessionCookie(request) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  return cookieHeader.split(";").some((part) => {
    const [name, ...rest] = part.trim().split("=");
    return name === SESSION_COOKIE_NAME && rest.join("=").length > 0;
  });
}
function csrfRequestView(request) {
  const maybe = request;
  if (maybe.cookies && typeof maybe.cookies.get === "function") {
    return request;
  }
  const jar = /* @__PURE__ */ new Map();
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name) jar.set(name, decodeURIComponent(rest.join("=")));
  }
  return {
    headers: request.headers,
    cookies: { get: (name) => jar.has(name) ? { value: jar.get(name) } : void 0 }
  };
}
async function resolveAccount(config, request, session) {
  if (typeof config.accountId === "function") {
    const value = await config.accountId(request, session);
    return value ? String(value) : null;
  }
  return config.accountId ?? null;
}
function createAiRoutes(config) {
  const { apiKey, gatewayUrl, csrf = true } = config;
  const fetcher = config.fetch ?? globalThis.fetch;
  if (!apiKey) throw new Error("createAiRoutes: apiKey is required");
  if (!gatewayUrl) throw new Error("createAiRoutes: gatewayUrl is required");
  const base = gatewayUrl.replace(/\/+$/, "");
  async function readJsonBody(request) {
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES3) {
      return { error: errorResponse3("INPUT_INVALID", "Request body too large", 413) };
    }
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES3) {
      return { error: errorResponse3("INPUT_INVALID", "Request body too large", 413) };
    }
    if (!body) return { error: errorResponse3("INPUT_INVALID", "A JSON body is required", 400) };
    return { body };
  }
  async function proxy(request, method, segments) {
    const target = resolveAiTarget(method, segments);
    if (!target) return errorResponse3("NOT_FOUND", "Unknown AI route", 404);
    if (!hasSessionCookie(request)) {
      return errorResponse3("SESSION_REQUIRED", "Sign in to use AI features", 401);
    }
    const session = getSessionFromRequest(request);
    if (!session?.sessionToken) {
      return errorResponse3("SESSION_REQUIRED", "Sign in to use AI features", 401);
    }
    const headers3 = {
      "x-api-key": apiKey,
      authorization: `Bearer ${session.sessionToken}`,
      accept: target.kind === "events" ? "text/event-stream" : "application/json"
    };
    Object.assign(
      headers3,
      buildClientContextHeaders(
        extractClientContext(request)
      )
    );
    const accountId = await resolveAccount(config, request, session);
    if (accountId) headers3["x-requested-account-id"] = accountId;
    let path;
    const init = { method, headers: headers3, redirect: "error", signal: request.signal };
    switch (target.kind) {
      case "create": {
        const key = request.headers.get("x-idempotency-key")?.trim() ?? "";
        if (!IDEMPOTENCY_KEY.test(key)) {
          return errorResponse3(
            "IDEMPOTENCY_KEY_REQUIRED",
            "Send an x-idempotency-key header generated before the first attempt",
            400
          );
        }
        headers3["x-idempotency-key"] = key;
        const read = await readJsonBody(request);
        if ("error" in read) return read.error;
        headers3["content-type"] = "application/json";
        init.body = read.body;
        path = "/v1/ai/runs";
        break;
      }
      case "operations":
        path = "/v1/ai/operations";
        break;
      case "preference": {
        if (target.method === "PUT") {
          const read = await readJsonBody(request);
          if ("error" in read) return read.error;
          headers3["content-type"] = "application/json";
          init.body = read.body;
        }
        path = `/v1/ai/operations/${encodeURIComponent(target.operation)}/preference`;
        break;
      }
      case "settings": {
        if (target.method === "PUT") {
          const read = await readJsonBody(request);
          if ("error" in read) return read.error;
          headers3["content-type"] = "application/json";
          init.body = read.body;
        }
        path = `/v1/ai/operations/${encodeURIComponent(target.operation)}/settings`;
        break;
      }
      case "get":
        path = `/v1/ai/runs/${encodeURIComponent(target.runId)}`;
        break;
      case "cancel":
        path = `/v1/ai/runs/${encodeURIComponent(target.runId)}/cancel`;
        break;
      case "events": {
        const lastEventId = request.headers.get("last-event-id")?.trim();
        if (lastEventId && /^\d{1,10}$/.test(lastEventId)) headers3["last-event-id"] = lastEventId;
        const after = new URL(request.url).searchParams.get("after");
        path = `/v1/ai/runs/${encodeURIComponent(target.runId)}/events${after && /^\d{1,10}$/.test(after) ? `?after=${after}` : ""}`;
        break;
      }
    }
    let upstream;
    try {
      upstream = await fetcher(`${base}${path}`, init);
    } catch (error3) {
      if (request.signal?.aborted) return new Response(null, { status: 499 });
      return errorResponse3("UPSTREAM_UNAVAILABLE", `AI facade unreachable: ${String(error3)}`, 502);
    }
    if (target.kind === "events" && upstream.ok && upstream.body) {
      return new Response(upstream.body, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no"
        }
      });
    }
    const text = await upstream.text();
    const responseHeaders = {
      "Content-Type": upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store"
    };
    const requestId = upstream.headers.get("x-request-id");
    if (requestId) responseHeaders["x-request-id"] = requestId;
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) responseHeaders["Retry-After"] = retryAfter;
    return new Response(text, { status: upstream.status, headers: responseHeaders });
  }
  async function segmentsOf(context) {
    const params = await context?.params;
    return params?.action ?? [];
  }
  const GET = async (request, context) => {
    try {
      return await proxy(request, "GET", await segmentsOf(context));
    } catch (error3) {
      return errorResponse3("INTERNAL_ERROR", String(error3), 500);
    }
  };
  function mutating(method) {
    return async (request, context) => {
      if (csrf) {
        const csrfError = validateCSRFToken(csrfRequestView(request));
        if (csrfError) return errorResponse3("CSRF_ERROR", "CSRF validation failed", 403);
      }
      try {
        return await proxy(request, method, await segmentsOf(context));
      } catch (error3) {
        return errorResponse3("INTERNAL_ERROR", String(error3), 500);
      }
    };
  }
  return { GET, POST: mutating("POST"), PUT: mutating("PUT"), DELETE: mutating("DELETE") };
}
function createServiceAiClient(config) {
  if (!config.apiKey) throw new Error("createServiceAiClient: apiKey is required");
  const transport = config.transport ?? ai.createFetchTransport({
    baseUrl: config.gatewayUrl,
    fetch: config.fetch,
    headers: () => ({ "x-api-key": config.apiKey })
  });
  return new ai.ScaleMuleAi({ transport, accountId: config.accountId });
}

// src/server/notifications.ts
var NOTIFICATION_ID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
var LIST_QUERY_PARAMS = ["unread_only", "kind", "since", "limit", "cursor"];
var MAX_BODY_BYTES4 = 16 * 1024;
function errorResponse4(code, message, status) {
  return new Response(JSON.stringify({ success: false, error: { code, message } }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
function resolveNotificationTarget(method, segments) {
  const s = segments === void 0 ? [] : segments;
  if (!Array.isArray(s) || s.length > 2) return null;
  if (!s.every(isSafePathSegment)) return null;
  if (method === "GET") {
    if (s.length === 0) return "";
    if (s.length === 1 && s[0] === "unread-count") return "/unread-count";
    return null;
  }
  if (method === "PATCH") {
    if (s.length === 1 && s[0] === "read-all") return "/read-all";
    if (s.length === 2 && s[1] === "read" && NOTIFICATION_ID.test(s[0])) return `/${encodeURIComponent(s[0])}/read`;
    return null;
  }
  if (method === "DELETE") {
    if (s.length === 1 && s[0] !== "read-all" && s[0] !== "unread-count" && NOTIFICATION_ID.test(s[0])) {
      return `/${encodeURIComponent(s[0])}`;
    }
    return null;
  }
  return null;
}
function listQuery(requestUrl) {
  const incoming = new URL(requestUrl).searchParams;
  const out = new URLSearchParams();
  for (const name of LIST_QUERY_PARAMS) {
    const value = incoming.get(name);
    if (value !== null && value.length <= 256) out.set(name, value);
  }
  const query = out.toString();
  return query ? `?${query}` : "";
}
async function readCappedBody2(request, limit) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all);
}
function createNotificationRoutes(config) {
  const { apiKey, gatewayUrl } = config;
  const doFetch = config.fetch ?? ((...args) => globalThis.fetch(...args));
  const gateway = gatewayUrl.replace(/\/+$/, "");
  async function handle(request, method, context) {
    let segments;
    try {
      segments = (await context?.params)?.action;
    } catch {
      return errorResponse4("NOT_FOUND", "Not found", 404);
    }
    const path = resolveNotificationTarget(method, segments);
    if (path === null) return errorResponse4("NOT_FOUND", "Not found", 404);
    if (method !== "GET" && !isSameOriginRequest(request)) {
      return errorResponse4("CSRF_ERROR", "Cross-site request refused", 403);
    }
    const session = getSessionFromRequest(request);
    if (!session?.sessionToken) return errorResponse4("UNAUTHORIZED", "Authentication required", 401);
    const headers3 = {
      "x-api-key": apiKey,
      Authorization: `Bearer ${session.sessionToken}`,
      "Content-Type": "application/json"
    };
    Object.assign(
      headers3,
      buildClientContextHeaders(
        extractClientContext(request)
      )
    );
    const init = { method, headers: headers3, redirect: "manual", cache: "no-store" };
    if (method === "PATCH") {
      const body = await readCappedBody2(request, MAX_BODY_BYTES4);
      if (body === null) return errorResponse4("PAYLOAD_TOO_LARGE", "Request body too large", 413);
      if (body) init.body = body;
    }
    const query = method === "GET" && path === "" ? listQuery(request.url) : "";
    let response;
    try {
      response = await doFetch(`${gateway}/v1/notifications${path}${query}`, init);
    } catch {
      return errorResponse4("UPSTREAM_UNAVAILABLE", "Notification service unavailable", 502);
    }
    if (response.status >= 300 && response.status < 400) {
      return errorResponse4("UPSTREAM_REDIRECT", "Unexpected upstream redirect", 502);
    }
    if ([204, 205, 304].includes(response.status)) {
      return new Response(null, { status: response.status, headers: { "Cache-Control": "no-store" } });
    }
    return new Response(await response.text(), {
      status: response.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
    });
  }
  function wrap(method) {
    return async (request, context) => {
      try {
        return await handle(request, method, context);
      } catch {
        return errorResponse4("INTERNAL_ERROR", "Internal error", 500);
      }
    };
  }
  return { GET: wrap("GET"), PATCH: wrap("PATCH"), DELETE: wrap("DELETE") };
}

// src/server/newsletters.ts
var MAX_BODY_BYTES5 = 16 * 1024;
var SLUG = /^[a-z0-9][a-z0-9-]{0,78}[a-z0-9]$/;
function newsletterRoute(method, action) {
  const path = action.join("/");
  switch (method) {
    case "GET":
      return ["lists", "preferences", "me/subscriptions"].includes(path) ? path : null;
    case "PUT":
      return ["preferences", "me/subscriptions"].includes(path) ? path : null;
    case "POST":
      if (path === "subscriptions/confirm" || path === "unsubscribe") return path;
      if (action.length === 3 && action[0] === "lists" && action[2] === "subscriptions" && SLUG.test(action[1])) {
        return `lists/${action[1]}/subscriptions`;
      }
      return null;
    default:
      return null;
  }
}
async function readCapped(request, limit) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (; ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all);
}
function json(status, code, message) {
  return new Response(JSON.stringify({ success: false, error: { code, message } }), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}
function sameOrigin(request, allowedOrigins) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const publicHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host") || new URL(request.url).host;
  return originHost === publicHost;
}
function createNewsletterRoutes(config) {
  const { apiKey, gatewayUrl } = config;
  if (!config.clientContext?.trustedIpHeader) {
    throw new Error("createNewsletterRoutes: clientContext.trustedIpHeader is required");
  }
  const requireSameOrigin = config.requireSameOrigin ?? true;
  async function forward(request, method, action) {
    const route = newsletterRoute(method, action);
    if (!route) return json(404, "NOT_FOUND", "Not found");
    if (method !== "GET" && requireSameOrigin && !sameOrigin(request, config.allowedOrigins ?? [])) {
      return json(403, "FORBIDDEN", "Cross-site newsletter requests are not allowed");
    }
    const headers3 = { "x-api-key": apiKey, "Content-Type": "application/json" };
    const session = getSessionFromRequest(request);
    if (session?.sessionToken) headers3["Authorization"] = `Bearer ${session.sessionToken}`;
    Object.assign(
      headers3,
      buildClientContextHeaders(
        extractClientContext(request, config.clientContext)
      )
    );
    const init = { method, headers: headers3 };
    if (method !== "GET") {
      const declared = Number(request.headers.get("content-length") ?? "0");
      if (declared > MAX_BODY_BYTES5) return json(413, "PAYLOAD_TOO_LARGE", "Request body too large");
      const body = await readCapped(request, MAX_BODY_BYTES5);
      if (body === null) return json(413, "PAYLOAD_TOO_LARGE", "Request body too large");
      if (body) init.body = body;
    }
    const search = new URL(request.url).search;
    let response;
    try {
      response = await fetch(`${gatewayUrl}/v1/newsletters/${route}${search}`, init);
    } catch {
      return json(502, "UPSTREAM_UNAVAILABLE", "The newsletter service is temporarily unavailable");
    }
    const out = { "Content-Type": "application/json", "Cache-Control": "no-store" };
    for (const h of ["x-request-id", "retry-after"]) {
      const v = response.headers.get(h);
      if (v) out[h] = v;
    }
    return new Response(await response.text(), { status: response.status, headers: out });
  }
  const handler = (method) => async (request, context) => {
    const params = await context.params;
    return forward(request, method, params.action ?? []);
  };
  return { GET: handler("GET"), POST: handler("POST"), PUT: handler("PUT") };
}

// src/server/errors.ts
var ScaleMuleError = class extends Error {
  constructor(code, message, status = 400, details, requestId) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
    this.requestId = requestId;
    this.name = "ScaleMuleError";
  }
};
var CODE_TO_STATUS = {
  // Auth (401)
  unauthorized: 401,
  invalid_credentials: 401,
  session_expired: 401,
  token_expired: 401,
  token_invalid: 401,
  // Forbidden (403)
  forbidden: 403,
  email_not_verified: 403,
  phone_not_verified: 403,
  account_locked: 403,
  account_disabled: 403,
  mfa_required: 403,
  csrf_error: 403,
  origin_not_allowed: 403,
  // Not found (404)
  not_found: 404,
  // Conflict (409)
  conflict: 409,
  email_taken: 409,
  // Rate limiting (429)
  rate_limited: 429,
  quota_exceeded: 429,
  // Validation (400)
  validation_error: 400,
  weak_password: 400,
  invalid_email: 400,
  invalid_otp: 400,
  otp_expired: 400,
  // Server (500)
  internal_error: 500,
  // Network — SDK-generated (502/504)
  network_error: 502,
  timeout: 504
};
function errorCodeToStatus(code) {
  return CODE_TO_STATUS[code.toLowerCase()] || 400;
}
function unwrap(result) {
  if (result !== null && result !== void 0 && typeof result === "object" && ("success" in result || "error" in result) && "data" in result) {
    const envelope = result;
    if (envelope.error || envelope.success === false) {
      const err = envelope.error;
      const code = err?.code || "UNKNOWN_ERROR";
      const status = err?.status || errorCodeToStatus(code);
      throw new ScaleMuleError(
        code,
        err?.message || "An error occurred",
        status,
        err?.details,
        err?.requestId ?? envelope.meta?.request_id
      );
    }
    return envelope.data;
  }
  return result;
}

// src/server/handler.ts
function apiHandler(handler, options) {
  return async (request, routeContext) => {
    try {
      if (options?.csrf) {
        const csrfError = validateCSRFToken(request);
        if (csrfError) {
          throw new ScaleMuleError("CSRF_ERROR", csrfError, 403);
        }
      }
      let session;
      if (options?.auth) {
        session = await requireSession();
      }
      const rawParams = routeContext?.params ? await routeContext.params : {};
      const params = {};
      for (const [key, val] of Object.entries(rawParams)) {
        params[key] = Array.isArray(val) ? val.join("/") : val;
      }
      const context = {
        params,
        searchParams: request.nextUrl.searchParams,
        session
      };
      const result = await handler(request, context);
      if (result instanceof Response) return result;
      if (result !== void 0) {
        return Response.json({ success: true, data: result }, { status: 200 });
      }
      return new Response(null, { status: 204 });
    } catch (error3) {
      if (error3 instanceof ScaleMuleError) {
        if (options?.onError) {
          const custom = options.onError(error3);
          if (custom) return custom;
        }
        const safeMessage = error3.status >= 500 ? "An unexpected error occurred" : error3.message;
        if (error3.status >= 500) {
          console.error("Internal API error:", error3.message);
        }
        return Response.json(
          {
            success: false,
            error: { code: error3.code, message: safeMessage },
            ...error3.requestId ? { meta: { request_id: error3.requestId } } : {}
          },
          { status: error3.status }
        );
      }
      if (error3 instanceof Response) return error3;
      console.error("Unhandled API error:", error3);
      return Response.json(
        { success: false, error: { code: "INTERNAL_ERROR", message: "An unexpected error occurred" } },
        { status: 500 }
      );
    }
  };
}
function verifyWebhookSignature(payload, signature2, secret) {
  if (!signature2.startsWith("sha256=")) {
    return false;
  }
  const providedSig = signature2.slice(7);
  const expectedSig = crypto$1.createHmac("sha256", secret).update(payload).digest("hex");
  try {
    return crypto$1.timingSafeEqual(
      Buffer.from(providedSig, "hex"),
      Buffer.from(expectedSig, "hex")
    );
  } catch {
    return false;
  }
}
function parseWebhookEvent(payload) {
  return JSON.parse(payload);
}
async function registerVideoWebhook(url, options) {
  const sm = createServerClient(options?.clientConfig);
  const result = await sm.webhooks.create({
    webhook_name: options?.name || "Video Status Webhook",
    url,
    events: options?.events || ["video.ready", "video.failed"]
  });
  return {
    id: result.id,
    secret: result.secret
  };
}
function createWebhookRoutes(config = {}) {
  const POST = async (request) => {
    const signature2 = request.headers.get("x-webhook-signature");
    const body = await request.text();
    if (config.secret) {
      if (!signature2 || !verifyWebhookSignature(body, signature2, config.secret)) {
        return new Response(JSON.stringify({ error: "Invalid signature" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        });
      }
    }
    try {
      const event = parseWebhookEvent(body);
      switch (event.event) {
        case "video.ready":
          if (config.onVideoReady) {
            await config.onVideoReady(event.data);
          }
          break;
        case "video.failed":
          if (config.onVideoFailed) {
            await config.onVideoFailed(event.data);
          }
          break;
        case "video.uploaded":
          if (config.onVideoUploaded) {
            await config.onVideoUploaded(event.data);
          }
          break;
        case "video.transcoded":
          if (config.onVideoTranscoded) {
            await config.onVideoTranscoded(event.data);
          }
          break;
      }
      if (config.onEvent) {
        await config.onEvent(event);
      }
      return new Response(JSON.stringify({ received: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (error3) {
      console.error("Webhook handler error:", error3);
      return new Response(JSON.stringify({ error: "Handler failed" }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }
  };
  return { POST };
}

// src/server/webhook-handler.ts
function createWebhookHandler(config = {}) {
  return async (request) => {
    const signature2 = request.headers.get("x-webhook-signature");
    const body = await request.text();
    if (config.secret) {
      if (!signature2 || !verifyWebhookSignature(body, signature2, config.secret)) {
        return new Response(JSON.stringify({ error: "Invalid signature" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        });
      }
    }
    try {
      const event = parseWebhookEvent(body);
      if (config.onEvent && event.event && config.onEvent[event.event]) {
        await config.onEvent[event.event](event);
      }
      return new Response(JSON.stringify({ received: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (error3) {
      return new Response(JSON.stringify({ error: "Webhook processing failed" }), {
        status: 500,
        headers: { "Content-Type": "application/json" }
      });
    }
  };
}
var _clients = /* @__PURE__ */ new Map();
var _initPromises = /* @__PURE__ */ new Map();
var _serverClient = null;
function getServerClient() {
  if (!_serverClient) {
    _serverClient = createServerClient();
  }
  return _serverClient;
}
var GATEWAY_URLS2 = {
  dev: "https://api-dev.scalemule.com",
  prod: "https://api.scalemule.com"
};
function resolveGatewayUrl2() {
  if (process.env.SCALEMULE_API_URL) return process.env.SCALEMULE_API_URL;
  const env = process.env.SCALEMULE_ENV || "prod";
  return GATEWAY_URLS2[env] || GATEWAY_URLS2.prod;
}
async function getFlagClient(environment) {
  const apiKey = process.env.SCALEMULE_API_KEY;
  const gatewayUrl = resolveGatewayUrl2();
  const key = `${environment}:${gatewayUrl}`;
  const existing = _clients.get(key);
  if (existing) return existing;
  const pending = _initPromises.get(key);
  if (pending) return pending;
  const promise = (async () => {
    const client = new server$1.FlagClient({ apiKey, environment, gatewayUrl });
    await Promise.race([
      client.init(),
      new Promise(
        (_, reject) => setTimeout(() => reject(new Error("FlagClient init timeout")), 3e3)
      )
    ]);
    _clients.set(key, client);
    return client;
  })();
  _initPromises.set(key, promise);
  try {
    return await promise;
  } catch (e) {
    _initPromises.delete(key);
    throw e;
  }
}
var _shutdownRegistered = false;
function ensureShutdownHook() {
  if (_shutdownRegistered) return;
  _shutdownRegistered = true;
  if (typeof process !== "undefined" && typeof process.once === "function") {
    process.once("SIGTERM", async () => {
      const shutdowns = Array.from(_clients.values()).map((c) => c.shutdown());
      await Promise.allSettled(shutdowns);
    });
  }
}
function extractClientIp(hdrs) {
  const realIp = hdrs.get("x-real-ip") || hdrs.get("x-real-client-ip");
  const forwardedFor = hdrs.get("x-forwarded-for");
  return realIp || (forwardedFor ? forwardedFor.split(",")[0].trim() : void 0);
}
async function getBootstrapFlags(flagKeys, environment = "prod", extraContext = {}, cacheTtlMs = 0) {
  try {
    const client = await getFlagClient(environment);
    ensureShutdownHook();
    const hdrs = await headers.headers();
    const clientIp = extractClientIp(hdrs);
    const context = { ...extraContext };
    if (clientIp) context.ip_address = clientIp;
    return client.evaluateBatch(flagKeys, context);
  } catch {
    try {
      const hdrs = await headers.headers();
      const clientIp = extractClientIp(hdrs);
      const context = { ...extraContext };
      if (clientIp) context.ip_address = clientIp;
      const result = await getServerClient().flags.evaluateBatch(flagKeys, context, environment);
      return result || {};
    } catch {
      return {};
    }
  }
}
function globToRegex(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${escaped}$`);
}
function matchesPattern(pathname, patterns) {
  return patterns.some((pattern) => {
    if (pattern === pathname) return true;
    if (pattern.includes("*") || pattern.includes("?")) {
      return globToRegex(pattern).test(pathname);
    }
    if (pathname.startsWith(pattern + "/")) return true;
    return false;
  });
}
var SESSION_CHECK_UNAVAILABLE = "Sign-in could not be checked right now. Try again in a moment.";
function sessionCheckUnavailable(pathname) {
  const headers3 = { "Retry-After": "2", "Cache-Control": "no-store" };
  if (pathname.startsWith("/api/")) {
    return server.NextResponse.json(
      { success: false, error: { code: "AUTH_SERVICE_UNAVAILABLE", message: SESSION_CHECK_UNAVAILABLE } },
      { status: 503, headers: headers3 }
    );
  }
  return new server.NextResponse(SESSION_CHECK_UNAVAILABLE, {
    status: 503,
    headers: { ...headers3, "Content-Type": "text/plain; charset=utf-8" }
  });
}
function createAuthMiddleware(config = {}) {
  const {
    protectedRoutes = [],
    publicRoutes = [],
    authOnlyPublic = [],
    redirectTo = "/login",
    redirectAuthenticated,
    skipValidation = false,
    onUnauthorized
  } = config;
  return async function middleware(request) {
    const { pathname } = request.nextUrl;
    if (pathname.startsWith("/api/auth")) {
      return server.NextResponse.next();
    }
    if (publicRoutes.length > 0 && matchesPattern(pathname, publicRoutes)) {
      if (redirectAuthenticated && authOnlyPublic.length > 0 && matchesPattern(pathname, authOnlyPublic)) {
        const session2 = getSessionFromRequest(request);
        if (session2) {
          return server.NextResponse.redirect(new URL(redirectAuthenticated, request.url));
        }
      }
      return server.NextResponse.next();
    }
    const requiresAuth = protectedRoutes.length === 0 || matchesPattern(pathname, protectedRoutes);
    if (!requiresAuth) {
      return server.NextResponse.next();
    }
    const session = getSessionFromRequest(request);
    if (!session) {
      if (onUnauthorized) {
        return onUnauthorized(request);
      }
      const redirectUrl = new URL(redirectTo, request.url);
      redirectUrl.searchParams.set("callbackUrl", pathname);
      return server.NextResponse.redirect(redirectUrl);
    }
    if (!skipValidation) {
      try {
        const sm = createServerClient();
        await sm.auth.me(session.sessionToken);
      } catch (error3) {
        if (isSessionEndedError(error3)) {
          const response = server.NextResponse.redirect(new URL(redirectTo, request.url));
          response.cookies.delete(SESSION_COOKIE_NAME);
          response.cookies.delete(USER_ID_COOKIE_NAME);
          return response;
        }
        console.error("[ScaleMule Middleware] Session could not be checked, blocking request:", error3);
        return sessionCheckUnavailable(pathname);
      }
    }
    return server.NextResponse.next();
  };
}
function withAuth(config = {}) {
  const { redirectTo = "/login", onUnauthorized } = config;
  return function middleware(request) {
    const session = getSessionFromRequest(request);
    if (!session) {
      if (onUnauthorized) {
        return onUnauthorized(request);
      }
      const redirectUrl = new URL(redirectTo, request.url);
      redirectUrl.searchParams.set("callbackUrl", request.nextUrl.pathname);
      return server.NextResponse.redirect(redirectUrl);
    }
    return server.NextResponse.next();
  };
}
var OAUTH_STATE_COOKIE_NAME = "sm_oauth_state";
function setOAuthState(response, state) {
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    // Lax allows the cookie to be sent on OAuth redirects
    path: "/",
    maxAge: 60 * 10
    // 10 minutes - OAuth flows should complete quickly
  });
  return response;
}
function validateOAuthState(request, callbackState) {
  const cookieState = request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;
  if (!cookieState) {
    return "Missing OAuth state cookie - session may have expired";
  }
  if (!callbackState) {
    return "Missing OAuth state in callback";
  }
  if (!constantTimeEqual(cookieState, callbackState)) {
    return "OAuth state mismatch - possible CSRF attack";
  }
  return void 0;
}
async function validateOAuthStateAsync(callbackState) {
  const cookieStore = await headers.cookies();
  const cookieState = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value;
  if (!cookieState) {
    return "Missing OAuth state cookie - session may have expired";
  }
  if (!callbackState) {
    return "Missing OAuth state in callback";
  }
  if (!constantTimeEqual(cookieState, callbackState)) {
    return "OAuth state mismatch - possible CSRF attack";
  }
  return void 0;
}
function clearOAuthState(response) {
  response.cookies.delete(OAUTH_STATE_COOKIE_NAME);
  return response;
}

// src/server/secrets.ts
var DEFAULT_CACHE_TTL_MS = 5 * 60 * 1e3;
var secretsCache = {};
var globalConfig = {};
function configureSecrets(config) {
  globalConfig = { ...globalConfig, ...config };
}
async function getAppSecret(key) {
  const cacheTtl = globalConfig.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const noCache = globalConfig.noCache ?? false;
  if (!noCache) {
    const cached = secretsCache[key];
    if (cached && Date.now() - cached.cachedAt < cacheTtl) {
      return cached.value;
    }
  }
  try {
    const client = createServerClient();
    const result = await client.secrets.get(key);
    if (!noCache && result) {
      secretsCache[key] = {
        value: result.value,
        version: result.version,
        cachedAt: Date.now()
      };
    }
    return result?.value;
  } catch (error3) {
    if (error3 instanceof ScaleMuleApiError && error3.code === "SECRET_NOT_FOUND") {
      return void 0;
    }
    console.error(`[ScaleMule Secrets] Error fetching ${key}:`, error3);
    return void 0;
  }
}
async function requireAppSecret(key) {
  const value = await getAppSecret(key);
  if (value === void 0) {
    throw new Error(
      `Required secret '${key}' not found in ScaleMule vault. Configure it in the ScaleMule dashboard or use the SDK: scalemule.secrets.set('${key}', value)`
    );
  }
  return value;
}
async function getAppSecretOrDefault(key, fallback) {
  const value = await getAppSecret(key);
  return value ?? fallback;
}
function invalidateSecretCache(key) {
  if (key) {
    delete secretsCache[key];
  } else {
    Object.keys(secretsCache).forEach((k) => delete secretsCache[k]);
  }
}
async function prefetchSecrets(keys) {
  await Promise.all(keys.map((key) => getAppSecret(key)));
}

// src/server/bundles.ts
var DEFAULT_CACHE_TTL_MS2 = 5 * 60 * 1e3;
var bundlesCache = {};
var globalConfig2 = {};
function configureBundles(config) {
  globalConfig2 = { ...globalConfig2, ...config };
}
async function getBundle(key, resolve = true) {
  const cacheTtl = globalConfig2.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS2;
  const noCache = globalConfig2.noCache ?? false;
  if (!noCache) {
    const cached = bundlesCache[key];
    if (cached && Date.now() - cached.cachedAt < cacheTtl) {
      return cached.data;
    }
  }
  try {
    const client = createServerClient();
    const result = await client.bundles.get(key, resolve);
    if (!noCache && result) {
      bundlesCache[key] = {
        type: result.type,
        data: result.data,
        version: result.version,
        inheritsFrom: result.inherits_from,
        cachedAt: Date.now()
      };
    }
    return result?.data;
  } catch (error3) {
    if (error3 instanceof ScaleMuleApiError && error3.code === "BUNDLE_NOT_FOUND") {
      return void 0;
    }
    console.error(`[ScaleMule Bundles] Error fetching ${key}:`, error3);
    return void 0;
  }
}
async function requireBundle(key, resolve = true) {
  const value = await getBundle(key, resolve);
  if (value === void 0) {
    throw new Error(
      `Required bundle '${key}' not found in ScaleMule vault. Configure it in the ScaleMule dashboard`
    );
  }
  return value;
}
async function getMySqlBundle(key) {
  const bundle = await getBundle(key);
  if (!bundle) return void 0;
  const { host, port, username, password, database, ssl_mode } = bundle;
  const encodedPassword = encodeURIComponent(password);
  let connectionUrl = `mysql://${username}:${encodedPassword}@${host}:${port}/${database}`;
  if (ssl_mode) {
    connectionUrl += `?ssl_mode=${ssl_mode}`;
  }
  return { ...bundle, connectionUrl };
}
async function getPostgresBundle(key) {
  const bundle = await getBundle(key);
  if (!bundle) return void 0;
  const { host, port, username, password, database, ssl_mode } = bundle;
  const encodedPassword = encodeURIComponent(password);
  let connectionUrl = `postgresql://${username}:${encodedPassword}@${host}:${port}/${database}`;
  if (ssl_mode) {
    connectionUrl += `?sslmode=${ssl_mode}`;
  }
  return { ...bundle, connectionUrl };
}
async function getRedisBundle(key) {
  const bundle = await getBundle(key);
  if (!bundle) return void 0;
  const { host, port, password, database, ssl } = bundle;
  let connectionUrl = ssl ? "rediss://" : "redis://";
  if (password) {
    connectionUrl += `:${encodeURIComponent(password)}@`;
  }
  connectionUrl += `${host}:${port}`;
  if (database !== void 0) {
    connectionUrl += `/${database}`;
  }
  return { ...bundle, connectionUrl };
}
async function getS3Bundle(key) {
  return getBundle(key);
}
async function getOAuthBundle(key) {
  return getBundle(key);
}
async function getSmtpBundle(key) {
  return getBundle(key);
}
function invalidateBundleCache(key) {
  if (key) {
    delete bundlesCache[key];
  } else {
    Object.keys(bundlesCache).forEach((k) => delete bundlesCache[k]);
  }
}
async function prefetchBundles(keys) {
  await Promise.all(keys.map((key) => getBundle(key)));
}

// src/server/security-headers.ts
var DEFAULT_PERMISSIONS_POLICY = {
  // Conference track features — allow self-origin only.
  camera: "self",
  microphone: "self",
  "display-capture": "self",
  // Deny-by-default for features the SDK never uses.
  geolocation: "()",
  payment: "()",
  "publickey-credentials-get": "self",
  usb: "()",
  serial: "()",
  bluetooth: "()"
};
function formatPermissionsDirective(feature, value) {
  if (value === "*") return `${feature}=*`;
  if (value === "()" || Array.isArray(value) && value.length === 0) {
    return `${feature}=()`;
  }
  if (value === "self") return `${feature}=(self)`;
  const origins = value;
  const parts = origins.map((o) => o === "self" ? "self" : `"${o}"`);
  return `${feature}=(${parts.join(" ")})`;
}
function buildSecurityHeaders(opts = {}) {
  const headers3 = [];
  const includeHsts = opts.includeHsts ?? true;
  const hstsMaxAge = opts.hstsMaxAgeSeconds ?? 31536e3;
  if (includeHsts && hstsMaxAge > 0) {
    const parts = [`max-age=${hstsMaxAge}`];
    if (opts.hstsIncludeSubDomains ?? true) parts.push("includeSubDomains");
    if (opts.hstsPreload ?? false) parts.push("preload");
    headers3.push({
      key: "Strict-Transport-Security",
      value: parts.join("; ")
    });
  }
  const frameOptions = opts.frameOptions === void 0 ? "DENY" : opts.frameOptions;
  if (frameOptions !== null) {
    headers3.push({ key: "X-Frame-Options", value: frameOptions });
  }
  const contentTypeOptions = opts.contentTypeOptions === void 0 ? "nosniff" : opts.contentTypeOptions;
  if (contentTypeOptions !== null) {
    headers3.push({ key: "X-Content-Type-Options", value: contentTypeOptions });
  }
  headers3.push({
    key: "Referrer-Policy",
    value: opts.referrerPolicy ?? "strict-origin-when-cross-origin"
  });
  const xss = opts.xssProtection === void 0 ? "0" : opts.xssProtection;
  if (xss !== null) {
    headers3.push({ key: "X-XSS-Protection", value: xss });
  }
  const permissions = opts.permissionsPolicy === void 0 ? DEFAULT_PERMISSIONS_POLICY : opts.permissionsPolicy;
  if (permissions !== null) {
    const directives = Object.entries(permissions).map(([feature, value]) => formatPermissionsDirective(feature, value)).join(", ");
    headers3.push({ key: "Permissions-Policy", value: directives });
  }
  if (opts.extraHeaders?.length) {
    const byKey = new Map(headers3.map((h) => [h.key.toLowerCase(), h]));
    for (const extra of opts.extraHeaders) {
      byKey.set(extra.key.toLowerCase(), extra);
    }
    return Array.from(byKey.values());
  }
  return headers3;
}

exports.CSRF_COOKIE_NAME = CSRF_COOKIE_NAME;
exports.CSRF_HEADER_NAME = CSRF_HEADER_NAME;
exports.DEFAULT_PERMISSIONS_POLICY = DEFAULT_PERMISSIONS_POLICY;
exports.KNOWN_ACCOUNTS_COOKIE_NAME = KNOWN_ACCOUNTS_COOKIE_NAME;
exports.LEDVERY_FALLBACK_SIGN_IN_METHODS = LEDVERY_FALLBACK_SIGN_IN_METHODS;
exports.LEDVERY_NATIVE_SIGN_IN_OFF = LEDVERY_NATIVE_SIGN_IN_OFF;
exports.OAUTH_STATE_COOKIE_NAME = OAUTH_STATE_COOKIE_NAME;
exports.SESSION_COOKIE_NAME = SESSION_COOKIE_NAME;
exports.SM_LEDVERY_ACCESS_TOKEN_COOKIE = SM_LEDVERY_ACCESS_TOKEN_COOKIE;
exports.SM_LEDVERY_ID_TOKEN_COOKIE = SM_LEDVERY_ID_TOKEN_COOKIE;
exports.SM_LEDVERY_NONCE_COOKIE = SM_LEDVERY_NONCE_COOKIE;
exports.SM_LEDVERY_PKCE_VERIFIER_COOKIE = SM_LEDVERY_PKCE_VERIFIER_COOKIE;
exports.SM_LEDVERY_STATE_COOKIE = SM_LEDVERY_STATE_COOKIE;
exports.ScaleMuleError = ScaleMuleError;
exports.ScaleMuleServer = ScaleMuleServer;
exports.USER_ID_COOKIE_NAME = USER_ID_COOKIE_NAME;
exports.apiHandler = apiHandler;
exports.appendKnownAccountCookie = appendKnownAccountCookie;
exports.buildClientContextHeaders = buildClientContextHeaders;
exports.buildFlagContext = buildFlagContext;
exports.buildSecurityHeaders = buildSecurityHeaders;
exports.clearKnownAccountsCookie = clearKnownAccountsCookie;
exports.clearOAuthState = clearOAuthState;
exports.clearSession = clearSession;
exports.configureBundles = configureBundles;
exports.configureSecrets = configureSecrets;
exports.createAiRoutes = createAiRoutes;
exports.createAnalyticsRoutes = createAnalyticsRoutes;
exports.createAuthMiddleware = createAuthMiddleware;
exports.createAuthRoutes = createAuthRoutes;
exports.createLedveryRoutes = createLedveryRoutes;
exports.createLedverySignInRoutes = createLedverySignInRoutes;
exports.createNewsletterRoutes = createNewsletterRoutes;
exports.createNotificationRoutes = createNotificationRoutes;
exports.createPushRoutes = createPushRoutes;
exports.createServerClient = createServerClient;
exports.createServiceAiClient = createServiceAiClient;
exports.createWebhookHandler = createWebhookHandler;
exports.createWebhookRoutes = createWebhookRoutes;
exports.encodePathSegment = encodePathSegment;
exports.errorCodeToStatus = errorCodeToStatus;
exports.extractClientContext = extractClientContext;
exports.extractClientContextFromReq = extractClientContextFromReq;
exports.generateCSRFToken = generateCSRFToken;
exports.getAppSecret = getAppSecret;
exports.getAppSecretOrDefault = getAppSecretOrDefault;
exports.getBootstrapFlags = getBootstrapFlags;
exports.getBundle = getBundle;
exports.getCSRFToken = getCSRFToken;
exports.getKnownAccountsCookieRaw = getKnownAccountsCookieRaw;
exports.getKnownAccountsFromRequest = getKnownAccountsFromRequest;
exports.getLedveryNativeSignIn = getLedveryNativeSignIn;
exports.getLedverySession = getLedverySession;
exports.getLedverySignInMethods = getLedverySignInMethods;
exports.getMySqlBundle = getMySqlBundle;
exports.getOAuthBundle = getOAuthBundle;
exports.getPostgresBundle = getPostgresBundle;
exports.getRedisBundle = getRedisBundle;
exports.getS3Bundle = getS3Bundle;
exports.getSession = getSession;
exports.getSessionFromRequest = getSessionFromRequest;
exports.getSmtpBundle = getSmtpBundle;
exports.hasUnsafePathSyntax = hasUnsafePathSyntax;
exports.invalidateBundleCache = invalidateBundleCache;
exports.invalidateSecretCache = invalidateSecretCache;
exports.isSafePathSegment = isSafePathSegment;
exports.isSafeRedirect = isSafeRedirect;
exports.ledveryLinkPending = ledveryLinkPending;
exports.newsletterRoute = newsletterRoute;
exports.normalizeKnownAccountsCookie = normalizeKnownAccountsCookie;
exports.parseWebhookEvent = parseWebhookEvent;
exports.prefetchBundles = prefetchBundles;
exports.prefetchSecrets = prefetchSecrets;
exports.registerVideoWebhook = registerVideoWebhook;
exports.removeKnownAccountFromCookie = removeKnownAccountFromCookie;
exports.requireAppSecret = requireAppSecret;
exports.requireBundle = requireBundle;
exports.requireSession = requireSession;
exports.resolveGatewayUrl = resolveGatewayUrl;
exports.resolveNotificationTarget = resolveNotificationTarget;
exports.resolvePushTarget = resolvePushTarget;
exports.setOAuthState = setOAuthState;
exports.unwrap = unwrap;
exports.validateCSRFToken = validateCSRFToken;
exports.validateCSRFTokenAsync = validateCSRFTokenAsync;
exports.validateOAuthState = validateOAuthState;
exports.validateOAuthStateAsync = validateOAuthStateAsync;
exports.validateSafeRedirect = validateSafeRedirect;
exports.verifyWebhookSignature = verifyWebhookSignature;
exports.withAuth = withAuth;
exports.withCSRFProtection = withCSRFProtection;
exports.withCSRFToken = withCSRFToken;
exports.withSession = withSession;
