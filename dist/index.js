'use strict';

var React = require('react');
var jsxRuntime = require('react/jsx-runtime');
var money = require('@scalemule/money');
var sdk = require('@scalemule/sdk');
var react = require('@scalemule/signals/react');

function _interopNamespace(e) {
  if (e && e.__esModule) return e;
  var n = Object.create(null);
  if (e) {
    Object.keys(e).forEach(function (k) {
      if (k !== 'default') {
        var d = Object.getOwnPropertyDescriptor(e, k);
        Object.defineProperty(n, k, d.get ? d : {
          enumerable: true,
          get: function () { return e[k]; }
        });
      }
    });
  }
  n.default = e;
  return Object.freeze(n);
}

var React__namespace = /*#__PURE__*/_interopNamespace(React);

// src/security-challenge.tsx
function useSecurityChallenge(recoveryUrl) {
  const [challenge, setChallenge] = React.useState(null);
  const [code, setCode] = React.useState("");
  const resolve = React.useRef(null);
  const dialog = React.useRef(null);
  const answer = React.useCallback((value) => {
    const pending = resolve.current;
    resolve.current = null;
    setChallenge(null);
    setCode("");
    pending?.(value);
  }, []);
  const prompt = React.useCallback((next) => {
    resolve.current?.(null);
    return new Promise((done) => {
      resolve.current = done;
      setCode("");
      setChallenge(next);
    });
  }, []);
  React.useEffect(() => () => {
    resolve.current?.(null);
    resolve.current = null;
  }, []);
  React.useEffect(() => {
    if (challenge && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [challenge]);
  const element = challenge ? /* @__PURE__ */ jsxRuntime.jsx(
    "dialog",
    {
      ref: dialog,
      "aria-labelledby": "sm-security-title",
      "aria-describedby": "sm-security-description",
      onCancel: (event) => {
        event.preventDefault();
        answer(null);
      },
      style: { border: "1px solid var(--sm-security-border, var(--site-hairline, #d1d5db))", borderRadius: 16, padding: 28, maxWidth: 420, width: "calc(100% - 48px)", color: "var(--sm-security-text, var(--site-ink, CanvasText))", background: "var(--sm-security-background, var(--site-bg-elevated, Canvas))", colorScheme: "light dark", boxSizing: "border-box" },
      children: /* @__PURE__ */ jsxRuntime.jsxs("form", { onSubmit: (event) => {
        event.preventDefault();
        if (code.trim()) answer(code.trim());
      }, children: [
        /* @__PURE__ */ jsxRuntime.jsx("h2", { id: "sm-security-title", style: { marginTop: 0 }, children: "Confirm your sign-in" }),
        /* @__PURE__ */ jsxRuntime.jsx("p", { id: "sm-security-description", children: challenge.method === "totp" ? "Enter a code from your authenticator app." : "Enter the verification code sent to your " + (challenge.method === "sms" ? "phone." : "email.") }),
        challenge.error && /* @__PURE__ */ jsxRuntime.jsx("p", { role: "alert", style: { color: "#b91c1c" }, children: challenge.error }),
        /* @__PURE__ */ jsxRuntime.jsx("label", { htmlFor: "sm-security-code", children: "Verification code" }),
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            id: "sm-security-code",
            autoFocus: true,
            autoComplete: "one-time-code",
            inputMode: "numeric",
            value: code,
            onChange: (event) => setCode(event.target.value),
            maxLength: 32,
            required: true,
            style: { display: "block", boxSizing: "border-box", width: "100%", margin: "8px 0 20px", padding: 12, fontSize: 22, border: "1px solid var(--sm-security-border, var(--site-hairline-strong, #9ca3af))", background: "inherit", color: "inherit", borderRadius: 8 }
          }
        ),
        /* @__PURE__ */ jsxRuntime.jsx("button", { type: "submit", style: { padding: "10px 20px", borderRadius: 8, border: 0, background: "var(--sm-security-accent, var(--site-accent, #2563eb))", color: "#fff", cursor: "pointer" }, children: "Continue" }),
        /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", onClick: () => answer(null), style: { marginLeft: 12 }, children: "Cancel" }),
        challenge.method !== "totp" && /* @__PURE__ */ jsxRuntime.jsxs("p", { children: [
          /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", onClick: () => answer("resend"), children: "Send a new code" }),
          " ",
          /* @__PURE__ */ jsxRuntime.jsx("small", { children: "(wait 60 seconds between requests)" })
        ] }),
        /* @__PURE__ */ jsxRuntime.jsx("p", { children: /* @__PURE__ */ jsxRuntime.jsx("a", { href: recoveryUrl, onClick: () => answer(null), children: "Reset your password" }) })
      ] })
    }
  ) : null;
  return { prompt, element };
}
async function withAdaptiveChallenge(attempt, prompt, mfa) {
  let proof = {};
  let challengeToken;
  let message;
  for (; ; ) {
    try {
      return await attempt(proof);
    } catch (error) {
      const err = error;
      if (err.code === "MFA_REQUIRED" && mfa) {
        const details = JSON.parse(err.message || "{}");
        const token = details.pending_token;
        const method = details.mfa_method;
        if (!token || !["totp", "email", "sms"].includes(method || "")) throw error;
        let mfaError;
        if (method !== "totp") {
          try {
            await mfa.send(token, method);
          } catch (failure) {
            const failed = failure;
            if (failed.code !== "CHALLENGE_RATE_LIMITED") throw failure;
            mfaError = failed.message;
          }
        }
        for (; ; ) {
          const code2 = await prompt({ method, error: mfaError });
          if (code2 === null) throw { code: "LOGIN_CANCELLED", message: "Sign-in was cancelled." };
          try {
            if (code2 === "resend") {
              await mfa.send(token, method);
              mfaError = void 0;
              continue;
            }
            return await mfa.verify(token, code2, method);
          } catch (failure) {
            const failed = failure;
            if (!["INVALID_MFA_CODE", "CHALLENGE_RATE_LIMITED"].includes(failed.code || "")) throw failure;
            mfaError = failed.message;
          }
        }
      }
      if (err.code === "LOGIN_CHALLENGE_REQUIRED") {
        const details = JSON.parse(err.message || "{}");
        if (!details.challenge_token) throw error;
        challengeToken = details.challenge_token;
        message = void 0;
      } else if (challengeToken && ["LOGIN_CHALLENGE_INVALID", "CHALLENGE_RATE_LIMITED"].includes(err.code || "")) {
        message = err.message;
      } else {
        throw error;
      }
      const code = await prompt({ method: "email", error: message });
      if (code === null) throw { code: "LOGIN_CANCELLED", message: "Sign-in was cancelled." };
      proof = code === "resend" ? {} : { challenge_token: challengeToken, challenge_code: code };
    }
  }
}

// src/experiments.ts
var KEY = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
var VARIANT = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;
var MAX = 10;
function normalizeExperiments(input) {
  const result = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return result;
  let count = 0;
  for (const [key, value] of Object.entries(input)) {
    if (count >= MAX) break;
    if (KEY.test(key) && typeof value === "string" && VARIANT.test(value)) {
      result[key] = value;
      count++;
    }
  }
  return result;
}
function withExperiments(properties, experiments) {
  const merged = normalizeExperiments({ ...normalizeExperiments(properties?.experiments), ...experiments ?? {} });
  if (Object.keys(merged).length === 0) return properties;
  return { ...properties ?? {}, experiments: merged };
}

// src/types/index.ts
var ScaleMuleApiError = class extends Error {
  constructor(error, status) {
    super(error.message);
    this.name = "ScaleMuleApiError";
    this.code = error.code;
    this.field = error.field;
    this.status = status;
    this.requestId = error.requestId;
    this.traceId = error.traceId;
    this.problem = error.problem;
  }
};

// src/error-context.ts
function withErrorContext(error, responseData, headers) {
  const enriched = { ...error };
  const meta = responseData?.meta;
  const requestId = meta?.request_id ?? headers?.get("x-request-id") ?? void 0;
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

// src/client.ts
var GATEWAY_URLS = {
  dev: "https://api-dev.scalemule.com",
  prod: "https://api.scalemule.com"
};
var SESSION_STORAGE_KEY = sdk.STORAGE_KEYS.SESSION;
var USER_ID_STORAGE_KEY = sdk.STORAGE_KEYS.USER_ID;
var WORKSPACE_STORAGE_KEY = sdk.STORAGE_KEYS.WORKSPACE_ID;
var RETRYABLE_STATUS_CODES = /* @__PURE__ */ new Set([408, 429, 500, 502, 503, 504]);
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function getBackoffDelay(attempt, baseDelay = 1e3) {
  const exponentialDelay = baseDelay * Math.pow(2, attempt);
  const jitter = Math.random() * 0.3 * exponentialDelay;
  return Math.min(exponentialDelay + jitter, 3e4);
}
function sanitizeFilename(filename) {
  let sanitized = filename.replace(/[\x00-\x1f\x7f]/g, "");
  sanitized = sanitized.replace(/["\\/\n\r]/g, "_").normalize("NFC").replace(/[\u200b-\u200f\ufeff\u2028\u2029]/g, "");
  if (!sanitized || sanitized.trim() === "") {
    sanitized = "unnamed";
  }
  if (sanitized.length > 200) {
    const ext = sanitized.split(".").pop();
    const base = sanitized.substring(0, 190);
    sanitized = ext ? `${base}.${ext}` : base;
  }
  return sanitized.trim();
}
var RateLimitQueue = class {
  constructor() {
    this.queue = [];
    this.processing = false;
    this.rateLimitedUntil = 0;
    this.requestsInWindow = 0;
    this.windowStart = Date.now();
    this.maxRequestsPerWindow = 100;
    this.windowDurationMs = 6e4;
  }
  // 1 minute
  /**
   * Add request to queue
   */
  enqueue(execute, priority = 0) {
    return new Promise((resolve, reject) => {
      this.queue.push({
        execute,
        resolve,
        reject,
        priority
      });
      this.queue.sort((a, b) => b.priority - a.priority);
      this.processQueue();
    });
  }
  /**
   * Process queued requests
   */
  async processQueue() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;
    while (this.queue.length > 0) {
      const now = Date.now();
      if (now < this.rateLimitedUntil) {
        const waitTime = this.rateLimitedUntil - now;
        await sleep(waitTime);
      }
      if (now - this.windowStart >= this.windowDurationMs) {
        this.windowStart = now;
        this.requestsInWindow = 0;
      }
      if (this.requestsInWindow >= this.maxRequestsPerWindow) {
        const waitTime = this.windowDurationMs - (now - this.windowStart);
        await sleep(waitTime);
        this.windowStart = Date.now();
        this.requestsInWindow = 0;
      }
      const request = this.queue.shift();
      if (!request) continue;
      try {
        this.requestsInWindow++;
        const result = await request.execute();
        request.resolve(result);
      } catch (error) {
        if (error instanceof ScaleMuleApiError && error.code === "RATE_LIMITED") {
          this.queue.unshift(request);
          this.rateLimitedUntil = Date.now() + 6e4;
        } else {
          request.reject(error);
        }
      }
    }
    this.processing = false;
  }
  /**
   * Update rate limit from response headers
   */
  updateFromHeaders(headers) {
    const retryAfter = headers.get("Retry-After");
    if (retryAfter) {
      const seconds = parseInt(retryAfter, 10);
      if (!isNaN(seconds)) {
        this.rateLimitedUntil = Date.now() + seconds * 1e3;
      }
    }
    const remaining = headers.get("X-RateLimit-Remaining");
    if (remaining) {
      const count = parseInt(remaining, 10);
      if (!isNaN(count) && count === 0) {
        const reset = headers.get("X-RateLimit-Reset");
        if (reset) {
          const resetTime = parseInt(reset, 10) * 1e3;
          if (!isNaN(resetTime)) {
            this.rateLimitedUntil = resetTime;
          }
        }
      }
    }
  }
  /**
   * Get queue length
   */
  get length() {
    return this.queue.length;
  }
  /**
   * Check if rate limited
   */
  get isRateLimited() {
    return Date.now() < this.rateLimitedUntil;
  }
};
var OfflineQueue = class {
  constructor(storage) {
    this.queue = [];
    this.storageKey = "scalemule_offline_queue";
    this.isOnline = true;
    this.onOnline = null;
    this.storage = storage;
    this.loadFromStorage();
    this.setupOnlineListener();
  }
  /**
   * Setup online/offline event listeners
   */
  setupOnlineListener() {
    if (typeof window === "undefined") return;
    this.isOnline = navigator.onLine;
    window.addEventListener("online", () => {
      this.isOnline = true;
      if (this.onOnline) this.onOnline();
    });
    window.addEventListener("offline", () => {
      this.isOnline = false;
    });
  }
  /**
   * Load queue from storage
   */
  async loadFromStorage() {
    try {
      const data = await this.storage.getItem(this.storageKey);
      if (data) {
        this.queue = JSON.parse(data);
      }
    } catch {
    }
  }
  /**
   * Save queue to storage
   */
  async saveToStorage() {
    try {
      await this.storage.setItem(this.storageKey, JSON.stringify(this.queue));
    } catch {
    }
  }
  /**
   * Add request to offline queue
   */
  async add(method, path, body) {
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      method,
      path,
      body: body ? JSON.stringify(body) : void 0,
      timestamp: Date.now()
    };
    this.queue.push(item);
    await this.saveToStorage();
  }
  /**
   * Get all queued requests
   */
  getAll() {
    return [...this.queue];
  }
  /**
   * Remove a request from queue
   */
  async remove(id) {
    this.queue = this.queue.filter((item) => item.id !== id);
    await this.saveToStorage();
  }
  /**
   * Clear all queued requests
   */
  async clear() {
    this.queue = [];
    await this.saveToStorage();
  }
  /**
   * Set callback for when coming back online
   */
  setOnlineCallback(callback) {
    this.onOnline = callback;
  }
  /**
   * Check if currently online
   */
  get online() {
    return this.isOnline;
  }
  /**
   * Get queue length
   */
  get length() {
    return this.queue.length;
  }
};
function resolveGatewayUrl(config) {
  if (config.gatewayUrl) {
    return config.gatewayUrl;
  }
  const env = config.environment || "prod";
  return GATEWAY_URLS[env];
}
function createDefaultStorage() {
  if (typeof window !== "undefined" && window.localStorage) {
    return {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
      removeItem: (key) => localStorage.removeItem(key)
    };
  }
  const memoryStorage = /* @__PURE__ */ new Map();
  return {
    getItem: (key) => memoryStorage.get(key) ?? null,
    setItem: (key, value) => {
      memoryStorage.set(key, value);
    },
    removeItem: (key) => {
      memoryStorage.delete(key);
    }
  };
}
var ScaleMuleClient = class {
  constructor(config) {
    this.applicationId = null;
    this.sessionToken = null;
    this.userId = null;
    this.rateLimitQueue = null;
    this.offlineQueue = null;
    this.sessionGate = null;
    this.resolveSessionGate = null;
    this.workspaceId = null;
    // Anonymous visitor ID for identity linking. See `@scalemule/sdk/anonymous-id`
    // for the contract. The base SDK and this client share the same canonical
    // localStorage key so a visitor has exactly one ID across all packages.
    this.anonymousId = null;
    // Per-client single-flight cache for the lazy mint. Concurrent first-use
    // callers receive the same promise — without this, two simultaneous
    // unauthenticated requests on a fresh visitor could mint different IDs.
    // The shared helper also single-flights at the storage-adapter level.
    this.anonymousIdPromise = null;
    this.refreshPromise = null;
    this.cookieSession = config.cookieSession === true;
    this.apiKey = config.apiKey;
    this.applicationId = config.applicationId || null;
    this.gatewayUrl = resolveGatewayUrl(config);
    this.debug = config.debug || false;
    this.storage = config.storage || createDefaultStorage();
    this.enableRateLimitQueue = config.enableRateLimitQueue || false;
    this.enableOfflineQueue = config.enableOfflineQueue || false;
    this.onRefreshStart = config.onRefreshStart;
    this.onRefreshEnd = config.onRefreshEnd;
    this.onAutoRefreshFailed = config.onAutoRefreshFailed;
    if (this.enableRateLimitQueue) {
      this.rateLimitQueue = new RateLimitQueue();
    }
    if (this.enableOfflineQueue) {
      this.offlineQueue = new OfflineQueue(this.storage);
      this.offlineQueue.setOnlineCallback(() => this.syncOfflineQueue());
    }
    if (config.pendingSessionInit) {
      this.setSessionPending();
    }
  }
  /**
   * Sync offline queue when coming back online
   */
  async syncOfflineQueue() {
    if (!this.offlineQueue) return;
    const items = this.offlineQueue.getAll();
    if (this.debug && items.length > 0) {
      console.log(`[ScaleMule] Syncing ${items.length} offline requests`);
    }
    for (const item of items) {
      try {
        await this.request(item.path, {
          method: item.method,
          body: item.body,
          skipRetry: true
        });
        await this.offlineQueue.remove(item.id);
      } catch (err) {
        if (this.debug) {
          console.error("[ScaleMule] Failed to sync offline request:", err);
        }
        break;
      }
    }
  }
  /**
   * Check if client is online
   */
  isOnline() {
    if (this.offlineQueue) {
      return this.offlineQueue.online;
    }
    return typeof navigator === "undefined" || navigator.onLine;
  }
  /**
   * Get number of pending offline requests
   */
  getOfflineQueueLength() {
    return this.offlineQueue?.length || 0;
  }
  /**
   * Get number of pending rate-limited requests
   */
  getRateLimitQueueLength() {
    return this.rateLimitQueue?.length || 0;
  }
  /**
   * Check if currently rate limited
   */
  isRateLimited() {
    return this.rateLimitQueue?.isRateLimited || false;
  }
  /**
   * Set the active workspace context. All subsequent requests will include
   * x-sm-workspace-id header. Pass null to clear.
   */
  setWorkspaceContext(id) {
    this.workspaceId = id;
    if (id) {
      this.storage.setItem(WORKSPACE_STORAGE_KEY, id);
    } else {
      this.storage.removeItem(WORKSPACE_STORAGE_KEY);
    }
  }
  /**
   * Get the current workspace ID
   */
  getWorkspaceId() {
    return this.workspaceId;
  }
  /**
   * Get the gateway URL
   */
  getGatewayUrl() {
    return this.gatewayUrl;
  }
  /**
   * Get the application ID (required for realtime features)
   */
  getApplicationId() {
    return this.applicationId;
  }
  /**
   * Signal that a session is being established asynchronously.
   * API requests will wait until resolveSessionPending() is called.
   */
  setSessionPending() {
    if (!this.sessionGate) {
      this.sessionGate = new Promise((resolve) => {
        this.resolveSessionGate = resolve;
      });
    }
  }
  /**
   * Resolve the pending session gate, allowing queued API requests to proceed.
   * Must be called after setSessionPending(), whether session was established or not.
   */
  resolveSessionPending() {
    if (this.resolveSessionGate) {
      this.resolveSessionGate();
      this.resolveSessionGate = null;
      this.sessionGate = null;
    }
  }
  /**
   * Initialize client by loading persisted session
   */
  async initialize() {
    if (this.cookieSession) {
      await this.storage.removeItem(SESSION_STORAGE_KEY);
      await this.storage.removeItem(sdk.STORAGE_KEYS.SESSION_POOL);
      await this.storage.removeItem(sdk.STORAGE_KEYS.ACTIVE_ACCOUNT);
    }
    const token = this.cookieSession ? null : await this.storage.getItem(SESSION_STORAGE_KEY);
    const userId = this.cookieSession ? null : await this.storage.getItem(USER_ID_STORAGE_KEY);
    if (token) this.sessionToken = token;
    if (userId) this.userId = userId;
    const wsId = await this.storage.getItem(WORKSPACE_STORAGE_KEY);
    if (wsId) this.workspaceId = wsId;
    try {
      await this.ensureAnonymousId();
    } catch {
    }
    if (token) {
      this.resolveSessionPending();
    }
    if (this.debug) {
      console.log("[ScaleMule] Initialized with session:", !!token);
    }
  }
  /**
   * Sync accessor for the cached anonymous ID. Returns `null` until either
   * `initialize()` has run or `ensureAnonymousId()` has been awaited at
   * least once. Use `ensureAnonymousId()` if you need a guaranteed value.
   */
  getAnonymousId() {
    return this.anonymousId;
  }
  /**
   * Lazy-mint or cache-then-return the anonymous ID via the shared
   * `@scalemule/sdk` helper. Concurrent callers receive the same in-flight
   * promise, so a burst of simultaneous first-use requests all see the
   * same minted value.
   */
  async ensureAnonymousId() {
    if (this.anonymousId) return this.anonymousId;
    if (!this.anonymousIdPromise) {
      this.anonymousIdPromise = sdk.ensureAnonymousId(this.storage).then((id) => {
        this.anonymousId = id;
        return id;
      }).finally(() => {
        this.anonymousIdPromise = null;
      });
    }
    return this.anonymousIdPromise;
  }
  /**
   * Set session after login
   */
  async setSession(token, userId) {
    if (this.cookieSession) {
      this.setCookieSession(userId);
      await this.storage.removeItem(SESSION_STORAGE_KEY);
      return;
    }
    this.sessionToken = token;
    this.userId = userId;
    await this.storage.setItem(SESSION_STORAGE_KEY, token);
    await this.storage.setItem(USER_ID_STORAGE_KEY, userId);
    if (this.debug) {
      console.log("[ScaleMule] Session set for user:", userId);
    }
  }
  /**
   * Token-only setter for member-auth surfaces.
   *
   * Unlike `setSession(token, userId)`, this does NOT persist a userId or
   * write to local storage — useful when the host platform owns identity
   * (e.g. ScaleMule's member dashboards use `MemberAuthProvider` and the
   * token comes from a `${env}_member_access_token` cookie). The token is
   * applied in-memory and used as a `Bearer` Authorization header on
   * subsequent requests.
   *
   * Pass `null` to clear without touching userId/storage.
   */
  setCookieSession(userId) {
    if (!this.cookieSession) return;
    this.sessionToken = null;
    this.userId = userId;
    this.resolveSessionPending();
  }
  usesCookieSession() {
    return this.cookieSession;
  }
  setSessionToken(token) {
    this.sessionToken = this.cookieSession ? null : token;
    if (this.debug) {
      console.log("[ScaleMule] Session token", token ? "set (token-only)" : "cleared (token-only)");
    }
  }
  /**
   * Clear session on logout
   */
  async clearSession() {
    this.sessionToken = null;
    this.userId = null;
    this.workspaceId = null;
    await this.storage.removeItem(SESSION_STORAGE_KEY);
    await this.storage.removeItem(USER_ID_STORAGE_KEY);
    await this.storage.removeItem(WORKSPACE_STORAGE_KEY);
    if (this.debug) {
      console.log("[ScaleMule] Session cleared");
    }
  }
  /**
   * Get current session token
   */
  getSessionToken() {
    return this.sessionToken;
  }
  /**
   * Get current user ID
   */
  getUserId() {
    return this.userId;
  }
  /**
   * Check if client has an active session
   */
  isAuthenticated() {
    return (this.cookieSession || this.sessionToken !== null) && this.userId !== null;
  }
  /**
   * Build headers for a request
   */
  buildHeaders(options) {
    const headers = new Headers(options?.headers);
    headers.set("x-api-key", this.apiKey);
    if (!options?.skipAuth && this.sessionToken) {
      headers.set("Authorization", `Bearer ${this.sessionToken}`);
    }
    if (this.workspaceId) {
      headers.set("x-sm-workspace-id", this.workspaceId);
    }
    if (!options?.skipAuth && !this.sessionToken && this.anonymousId) {
      headers.set("x-anonymous-id", this.anonymousId);
    }
    if (!headers.has("Content-Type") && options?.body && typeof options.body === "string") {
      headers.set("Content-Type", "application/json");
    }
    return headers;
  }
  /**
   * Make an HTTP request to the ScaleMule API
   */
  async request(path, options = {}) {
    if (this.sessionGate) {
      await this.sessionGate;
    }
    if (!options.skipAuth && !this.sessionToken && !this.anonymousId) {
      try {
        await this.ensureAnonymousId();
      } catch {
      }
    }
    const url = `${this.gatewayUrl}${path}`;
    const headers = this.buildHeaders(options);
    const maxRetries = options.skipRetry ? 0 : options.retries ?? 2;
    const timeout = options.timeout || 3e4;
    if (this.debug) {
      console.log(`[ScaleMule] ${options.method || "GET"} ${path}`);
    }
    let lastError = null;
    const MAX_REFRESH_ATTEMPTS = 1;
    let refreshAttempts = 0;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);
      try {
        const response = await fetch(url, {
          ...options,
          headers,
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        const rotatedToken = response.headers.get("x-rotated-session-token");
        if (rotatedToken && this.sessionToken && this.userId) {
          this.setSession(rotatedToken, this.userId);
        }
        const text = await response.text();
        let responseData = null;
        try {
          responseData = text ? JSON.parse(text) : null;
        } catch {
        }
        if (!response.ok || responseData?.success === false) {
          const rawError = responseData?.error;
          const baseError = rawError && typeof rawError === "object" ? rawError : { code: `HTTP_${response.status}`, message: typeof rawError === "string" ? rawError : responseData?.message || text || response.statusText };
          const error = withErrorContext(baseError, responseData, response.headers);
          if (response.status === 401 && this.sessionToken && !options.isAutoRefresh && refreshAttempts < MAX_REFRESH_ATTEMPTS) {
            refreshAttempts++;
            if (this.debug) console.log("[ScaleMule] 401 received, attempting auto-refresh...");
            if (!this.refreshPromise) {
              this.onRefreshStart?.();
              this.refreshPromise = this.post("/api/auth/refresh", {}, { isAutoRefresh: true });
            }
            try {
              await this.refreshPromise;
              if (this.debug) console.log("[ScaleMule] Auto-refresh succeeded, retrying original request...");
              attempt--;
              if (this.sessionToken) {
                headers.set("Authorization", `Bearer ${this.sessionToken}`);
              }
              continue;
            } catch (refreshErr) {
              if (this.debug) console.error("[ScaleMule] Auto-refresh failed:", refreshErr);
              const refreshApiError = refreshErr instanceof ScaleMuleApiError ? { code: refreshErr.code, message: refreshErr.message, field: refreshErr.field } : { code: "REFRESH_FAILED", message: "Auto-refresh failed" };
              this.onAutoRefreshFailed?.(refreshApiError);
              throw new ScaleMuleApiError(error);
            } finally {
              this.refreshPromise = null;
              this.onRefreshEnd?.();
            }
          }
          if (attempt < maxRetries && RETRYABLE_STATUS_CODES.has(response.status)) {
            lastError = error;
            const delay = getBackoffDelay(attempt);
            if (this.debug) {
              console.log(`[ScaleMule] Retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`);
            }
            await sleep(delay);
            continue;
          }
          if (this.debug) {
            console.error("[ScaleMule] Request failed:", ["LOGIN_CHALLENGE_REQUIRED", "MFA_REQUIRED"].includes(error.code) ? error.code : error);
          }
          throw new ScaleMuleApiError(error);
        }
        const data = responseData?.data !== void 0 ? responseData.data : responseData;
        return data;
      } catch (err) {
        clearTimeout(timeoutId);
        if (err instanceof ScaleMuleApiError) {
          throw err;
        }
        const error = {
          code: err instanceof Error && err.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR",
          message: err instanceof Error ? err.message : "Network request failed"
        };
        if (attempt < maxRetries) {
          lastError = error;
          const delay = getBackoffDelay(attempt);
          if (this.debug) {
            console.log(`[ScaleMule] Retrying after error in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`);
          }
          await sleep(delay);
          continue;
        }
        if (this.debug) {
          console.error("[ScaleMule] Network error:", err);
        }
        throw new ScaleMuleApiError(error);
      }
    }
    throw new ScaleMuleApiError(lastError || { code: "UNKNOWN", message: "Request failed" });
  }
  /**
   * GET request
   */
  async get(path, options) {
    return this.request(path, { ...options, method: "GET" });
  }
  /**
   * POST request with JSON body
   */
  async post(path, body, options) {
    return this.request(path, {
      ...options,
      method: "POST",
      body: body ? JSON.stringify(body) : void 0
    });
  }
  /**
   * PUT request with JSON body
   */
  async put(path, body, options) {
    return this.request(path, {
      ...options,
      method: "PUT",
      body: body ? JSON.stringify(body) : void 0
    });
  }
  /**
   * PATCH request with JSON body
   */
  async patch(path, body, options) {
    return this.request(path, {
      ...options,
      method: "PATCH",
      body: body ? JSON.stringify(body) : void 0
    });
  }
  /**
   * DELETE request
   */
  async delete(path, options) {
    return this.request(path, { ...options, method: "DELETE" });
  }
  /**
   * Upload a file using multipart/form-data
   *
   * Automatically includes Authorization: Bearer header for user identity.
   * Supports progress callback via XMLHttpRequest when onProgress is provided.
   */
  async upload(path, file, additionalFields, options) {
    const sanitizedName = sanitizeFilename(file.name);
    const sanitizedFile = sanitizedName !== file.name ? new File([file], sanitizedName, { type: file.type }) : file;
    const formData = new FormData();
    formData.append("file", sanitizedFile);
    if (this.userId) {
      formData.append("sm_user_id", this.userId);
    }
    if (additionalFields) {
      for (const [key, value] of Object.entries(additionalFields)) {
        formData.append(key, value);
      }
    }
    const url = `${this.gatewayUrl}${path}`;
    if (this.debug) {
      console.log(`[ScaleMule] UPLOAD ${path}`);
    }
    if (options?.onProgress && typeof XMLHttpRequest !== "undefined") {
      return this.uploadWithProgress(url, formData, options.onProgress);
    }
    const maxRetries = options?.retries ?? 2;
    const headers = new Headers();
    headers.set("x-api-key", this.apiKey);
    if (this.sessionToken) {
      headers.set("Authorization", `Bearer ${this.sessionToken}`);
    }
    if (this.workspaceId) {
      headers.set("x-sm-workspace-id", this.workspaceId);
    }
    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const retryFormData = attempt === 0 ? formData : new FormData();
        if (attempt > 0) {
          retryFormData.append("file", sanitizedFile);
          if (this.userId) {
            retryFormData.append("sm_user_id", this.userId);
          }
          if (additionalFields) {
            for (const [key, value] of Object.entries(additionalFields)) {
              retryFormData.append(key, value);
            }
          }
        }
        const response = await fetch(url, {
          method: "POST",
          headers,
          body: retryFormData
        });
        const uploadText = await response.text();
        let responseData = null;
        try {
          responseData = uploadText ? JSON.parse(uploadText) : null;
        } catch {
        }
        if (!response.ok) {
          const error = responseData?.error || {
            code: `HTTP_${response.status}`,
            message: responseData?.message || uploadText || response.statusText
          };
          if (attempt < maxRetries && RETRYABLE_STATUS_CODES.has(response.status)) {
            lastError = error;
            const delay = getBackoffDelay(attempt);
            if (this.debug) {
              console.log(`[ScaleMule] Upload retry ${attempt + 1}/${maxRetries} after ${delay}ms`);
            }
            await sleep(delay);
            continue;
          }
          throw new ScaleMuleApiError(error);
        }
        const data = responseData?.data !== void 0 ? responseData.data : responseData;
        return data;
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          throw err;
        }
        lastError = {
          code: "UPLOAD_ERROR",
          message: err instanceof Error ? err.message : "Upload failed"
        };
        if (attempt < maxRetries) {
          const delay = getBackoffDelay(attempt);
          if (this.debug) {
            console.log(`[ScaleMule] Upload retry ${attempt + 1}/${maxRetries} after ${delay}ms (network error)`);
          }
          await sleep(delay);
          continue;
        }
      }
    }
    throw new ScaleMuleApiError(lastError || { code: "UPLOAD_ERROR", message: "Upload failed after retries" });
  }
  /**
   * Upload with progress using XMLHttpRequest (with retry)
   */
  async uploadWithProgress(url, formData, onProgress, maxRetries = 2) {
    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this.singleUploadWithProgress(url, formData, onProgress);
      } catch (err) {
        if (!(err instanceof ScaleMuleApiError)) {
          throw err;
        }
        const errorCode = err.code;
        const isNetworkError = errorCode === "UPLOAD_ERROR" || errorCode === "NETWORK_ERROR";
        const isRetryableHttp = errorCode.startsWith("HTTP_") && RETRYABLE_STATUS_CODES.has(parseInt(errorCode.replace("HTTP_", ""), 10));
        if (attempt < maxRetries && (isNetworkError || isRetryableHttp)) {
          lastError = { code: err.code, message: err.message };
          const delay = getBackoffDelay(attempt);
          if (this.debug) {
            console.log(`[ScaleMule] Upload retry ${attempt + 1}/${maxRetries} after ${delay}ms`);
          }
          await sleep(delay);
          onProgress(0);
          continue;
        }
        throw err;
      }
    }
    throw new ScaleMuleApiError(lastError || { code: "UPLOAD_ERROR", message: "Upload failed after retries" });
  }
  /**
   * Single upload attempt with progress using XMLHttpRequest
   */
  singleUploadWithProgress(url, formData, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable) {
          const progress = Math.round(event.loaded / event.total * 100);
          onProgress(progress);
        }
      });
      xhr.addEventListener("load", () => {
        try {
          let data = null;
          try {
            data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
          } catch {
          }
          if (xhr.status >= 200 && xhr.status < 300) {
            const unwrapped = data?.data !== void 0 ? data.data : data;
            resolve(unwrapped);
          } else {
            const uploadError = data?.error || {
              code: `HTTP_${xhr.status}`,
              message: data?.message || xhr.responseText || "Upload failed"
            };
            reject(
              new ScaleMuleApiError(
                withErrorContext(uploadError, data, {
                  get: (name) => xhr.getResponseHeader(name)
                })
              )
            );
          }
        } catch {
          reject(new ScaleMuleApiError({ code: "PARSE_ERROR", message: "Failed to parse response" }));
        }
      });
      xhr.addEventListener("error", () => {
        reject(new ScaleMuleApiError({ code: "UPLOAD_ERROR", message: "Upload failed" }));
      });
      xhr.addEventListener("abort", () => {
        reject(new ScaleMuleApiError({ code: "UPLOAD_ABORTED", message: "Upload cancelled" }));
      });
      xhr.open("POST", url);
      xhr.setRequestHeader("x-api-key", this.apiKey);
      if (this.sessionToken) {
        xhr.setRequestHeader("Authorization", `Bearer ${this.sessionToken}`);
      }
      if (this.workspaceId) {
        xhr.setRequestHeader("x-sm-workspace-id", this.workspaceId);
      }
      xhr.send(formData);
    });
  }
};
function createClient(config) {
  return new ScaleMuleClient(config);
}

// src/sdk-telemetry.ts
var endpoint;
function setSdkTelemetryEndpoint(url) {
  endpoint = url;
}
function reportSdkError(payload) {
  if (["LOGIN_CHALLENGE_REQUIRED", "MFA_REQUIRED"].includes(payload.code)) return;
  if (!endpoint) return;
  if (typeof fetch === "undefined") return;
  const body = JSON.stringify({
    logs: [
      {
        message: `${payload.code}: ${payload.message}`,
        metadata: {
          name: payload.code,
          source: "scalemule-sdk",
          kind: "sdk",
          op: payload.op,
          status: payload.status ?? null,
          path: payload.path ?? null,
          field: payload.field ?? null,
          route: typeof window !== "undefined" ? window.location.pathname : null
        },
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      }
    ]
  });
  try {
    void fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      credentials: "same-origin"
    }).catch(() => {
    });
  } catch {
  }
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
function isSessionEndedError(error) {
  if (!error || typeof error !== "object") return false;
  const { status, code } = error;
  if (status === 401) return true;
  return typeof code === "string" && SESSION_ENDED_CODES.has(code);
}
var USER_CACHE_KEY = "scalemule_user";
function getCachedUser() {
  if (typeof window === "undefined") return null;
  try {
    const cached = localStorage.getItem(USER_CACHE_KEY);
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
}
function setCachedUser(user) {
  if (typeof window === "undefined") return;
  try {
    if (user) {
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_CACHE_KEY);
    }
  } catch {
  }
}
var PROXY_SESSION_RETRY_DELAYS_MS = [1e3, 3e3];
var PROXY_SESSION_CHECK_TIMEOUT_MS = 1e4;
async function checkProxySession(authProxyUrl) {
  let response;
  let body;
  try {
    const timeout = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(PROXY_SESSION_CHECK_TIMEOUT_MS) : void 0;
    response = await fetch(`${authProxyUrl}/me`, { credentials: "include", signal: timeout });
    body = await response.json().catch(() => null);
  } catch {
    return { kind: "failed" };
  }
  if (body?.success && body.data?.user) {
    return { kind: "user", data: body.data };
  }
  if (response.status === 401 || isSessionEndedError(body?.error) || isSessionEndedError(body?.data?.error) || response.ok && body?.success === true) {
    return { kind: "ended" };
  }
  return { kind: "failed" };
}
var ScaleMuleContext = React.createContext(null);
function ScaleMuleProvider({
  apiKey,
  applicationId,
  environment,
  gatewayUrl,
  debug,
  storage,
  analyticsProxyUrl,
  authProxyUrl,
  sessionMode,
  telemetryEndpoint,
  publishableKey,
  enableAccountSwitcher,
  accountSwitcherPrivacy,
  children,
  onLogin,
  onLogout,
  onAuthError,
  bootstrapFlags,
  initialExperiments,
  mediaPolicy,
  getToken,
  userResolver,
  memberTokenPollMs,
  passwordRecoveryUrl = "/auth/forgot-password",
  onSecurityChallenge
}) {
  const security = useSecurityChallenge(passwordRecoveryUrl);
  const requestSecurityCode = onSecurityChallenge || security.prompt;
  const memberMode = typeof getToken === "function";
  const cookieSession = !!authProxyUrl && !memberMode && sessionMode !== "bearer";
  const browserKey = cookieSession ? publishableKey || process.env.NEXT_PUBLIC_SCALEMULE_PUBLISHABLE_KEY || apiKey : apiKey;
  const browserGateway = cookieSession ? `${authProxyUrl.replace(/\/$/, "")}/client` : void 0;
  const [user, setUser] = React.useState(null);
  const [experiments, setExperiments] = React.useState(() => normalizeExperiments(initialExperiments));
  const registerExperiment = React.useCallback((flagKey, variant) => {
    setExperiments((current) => {
      const next = { ...current };
      if (variant === null) delete next[flagKey];
      else Object.assign(next, normalizeExperiments({ [flagKey]: variant }));
      const same = Object.keys(next).length === Object.keys(current).length && Object.entries(next).every(([k, v]) => current[k] === v);
      return same ? current : next;
    });
  }, []);
  const [initializing, setInitializing] = React.useState(true);
  const [error, setError] = React.useState(null);
  React.useEffect(() => {
    setSdkTelemetryEndpoint(telemetryEndpoint);
    return () => setSdkTelemetryEndpoint(void 0);
  }, [telemetryEndpoint]);
  const resolvedGatewayUrl = gatewayUrl || (environment === "dev" ? "https://api-dev.scalemule.com" : "https://api.scalemule.com");
  const client = React.useMemo(
    () => createClient({
      apiKey: browserKey,
      applicationId,
      environment,
      gatewayUrl: browserGateway || resolvedGatewayUrl,
      cookieSession,
      debug,
      storage,
      // Make outbound API calls wait for the first token to land in any
      // mode where the provider is responsible for populating the
      // session asynchronously: auth-proxy fetch, or member-mode
      // getToken() callback. Resolved in the init effect below.
      pendingSessionInit: !!authProxyUrl || memberMode
    }),
    [browserKey, applicationId, environment, resolvedGatewayUrl, browserGateway, cookieSession, debug, storage, authProxyUrl, memberMode]
  );
  const money$1 = React.useMemo(
    () => money.createMoneyClient({
      apiKey: browserKey,
      gatewayUrl: browserGateway || resolvedGatewayUrl,
      environment,
      accessToken: client.getSessionToken() || void 0,
      fetch: globalThis.fetch.bind(globalThis)
    }),
    [browserKey, resolvedGatewayUrl, browserGateway, environment, client]
  );
  const baseClient = React.useMemo(() => {
    return new sdk.ScaleMule({
      apiKey: browserKey,
      applicationId,
      baseUrl: browserGateway || resolvedGatewayUrl,
      realtimeUrl: cookieSession ? resolvedGatewayUrl : void 0,
      environment,
      debug
    });
  }, [browserKey, applicationId, environment, resolvedGatewayUrl, browserGateway, cookieSession, debug]);
  const [fetchedPolicy, setFetchedPolicy] = React.useState(void 0);
  const [tokenVersion, setTokenVersion] = React.useState(0);
  React.useEffect(() => {
    if (mediaPolicy) return;
    if (memberMode && tokenVersion === 0) return;
    let mounted = true;
    void (async () => {
      try {
        const fn = baseClient.storage.getPolicy;
        if (typeof fn !== "function") return;
        const r = await fn.call(baseClient.storage);
        if (!mounted) return;
        const v = r?.data?.media_policy;
        if (v === "fast_trusted" || v === "safe_visible" || v === "safe_public" || v === "moderated" || v === "compliance") {
          setFetchedPolicy(v);
        }
      } catch {
      }
    })();
    return () => {
      mounted = false;
    };
  }, [baseClient, mediaPolicy, memberMode, tokenVersion]);
  const effectiveMediaPolicy = mediaPolicy ?? fetchedPolicy;
  React.useEffect(() => {
    const token = client.getSessionToken();
    if (token) {
      baseClient.setAccessToken(token);
      money$1.setAccessToken(token);
    } else {
      baseClient.clearAccessToken();
      money$1.setAccessToken(void 0);
    }
  }, [client, baseClient, money$1, user]);
  React.useEffect(() => {
    let mounted = true;
    async function initialize() {
      try {
        await client.initialize();
        const cachedUser = getCachedUser();
        if (memberMode) {
          try {
            const token = await Promise.resolve(getToken()) ?? null;
            if (mounted) {
              if (token) {
                client.setSessionToken(token);
                baseClient.setAccessToken(token);
                money$1.setAccessToken(token);
              } else {
                client.setSessionToken(null);
                baseClient.clearAccessToken();
                money$1.setAccessToken(void 0);
              }
              setTokenVersion((v) => v + 1);
            }
            if (userResolver) {
              try {
                const resolvedUser = await userResolver();
                if (mounted) {
                  setUser(resolvedUser);
                  setCachedUser(resolvedUser);
                }
              } catch (resolveErr) {
                if (mounted && debug) {
                  console.debug("[ScaleMule] userResolver() failed:", resolveErr);
                }
              }
            }
          } catch (memberErr) {
            if (mounted && debug) {
              console.debug("[ScaleMule] getToken() failed:", memberErr);
            }
          } finally {
            client.resolveSessionPending();
          }
          return;
        }
        if (authProxyUrl) {
          if (cachedUser && mounted) {
            setUser(cachedUser);
            setInitializing(false);
          }
          try {
            let check = await checkProxySession(authProxyUrl);
            for (const delay of PROXY_SESSION_RETRY_DELAYS_MS) {
              if (check.kind !== "failed" || !mounted) break;
              await new Promise((resolve) => setTimeout(resolve, delay));
              check = await checkProxySession(authProxyUrl);
            }
            if (mounted) {
              if (check.kind === "user") {
                const data = check.data;
                client.setCookieSession(data.user.id);
                setUser(data.user);
                setCachedUser(data.user);
                if (data.sessionToken) {
                  await client.setSession(data.sessionToken, data.userId || "");
                }
              } else if (check.kind === "failed" && cachedUser) {
                client.setCookieSession(cachedUser.id);
                if (debug) {
                  console.debug("[ScaleMule] Auth proxy session check failed; keeping the signed-in user");
                }
              } else {
                client.setCookieSession(null);
                setUser(null);
                setCachedUser(null);
              }
            }
          } finally {
            client.resolveSessionPending();
          }
        } else if (client.isAuthenticated()) {
          if (cachedUser && mounted) {
            setUser(cachedUser);
            setInitializing(false);
          }
          try {
            const userData = await client.get("/v1/auth/me");
            if (mounted) {
              setUser(userData);
              setCachedUser(userData);
            }
          } catch (authErr) {
            if (mounted) {
              setUser(null);
              setCachedUser(null);
              await client.clearSession();
              if (onAuthError && authErr && typeof authErr === "object" && "code" in authErr) {
                onAuthError(authErr);
              }
            }
          }
        } else if (cachedUser) {
          setCachedUser(null);
        }
      } catch (err) {
        if (mounted && debug) {
          console.error("[ScaleMule] Initialization error:", err);
        }
      } finally {
        if (mounted) {
          setInitializing(false);
        }
      }
    }
    initialize();
    return () => {
      mounted = false;
    };
  }, [client, baseClient, money$1, debug, onAuthError, authProxyUrl, memberMode, getToken, userResolver]);
  React.useEffect(() => {
    if (!memberMode) return;
    if (memberTokenPollMs === null) return;
    const interval = memberTokenPollMs ?? 6e4;
    if (interval <= 0) return;
    let cancelled = false;
    const id = setInterval(async () => {
      try {
        const token = await Promise.resolve(getToken()) ?? null;
        if (cancelled) return;
        const current = client.getSessionToken();
        if (token === current) return;
        if (token) {
          client.setSessionToken(token);
          baseClient.setAccessToken(token);
          money$1.setAccessToken(token);
        } else {
          client.setSessionToken(null);
          baseClient.clearAccessToken();
          money$1.setAccessToken(void 0);
          if (debug) {
            console.debug("[ScaleMule] Member token cleared on refresh");
          }
        }
        setTokenVersion((v) => v + 1);
      } catch (err) {
        if (debug) {
          console.debug("[ScaleMule] Member token refresh failed:", err);
        }
      }
    }, interval);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [memberMode, memberTokenPollMs, getToken, client, baseClient, money$1, debug]);
  const handleSetUser = React.useCallback(
    (newUser) => {
      client.setCookieSession(newUser?.id || null);
      if (!newUser) baseClient.realtime.disconnect();
      setUser(newUser);
      setCachedUser(newUser);
      if (newUser === null && onLogout) {
        onLogout();
      }
    },
    [onLogout, client, baseClient]
  );
  const value = React.useMemo(
    () => ({
      requestSecurityCode,
      client,
      money: money$1,
      realtime: baseClient.realtime,
      storage: baseClient.storage,
      photo: baseClient.photo,
      video: baseClient.video,
      audio: baseClient.audio,
      media: baseClient.media,
      tts: baseClient.tts,
      social: baseClient.social,
      socialPolicy: baseClient.socialPolicy,
      mediaPolicy: effectiveMediaPolicy,
      user,
      setUser: handleSetUser,
      initializing,
      error,
      setError,
      analyticsProxyUrl,
      authProxyUrl,
      publishableKey: cookieSession ? browserKey : publishableKey,
      apiKey,
      gatewayUrl: resolvedGatewayUrl,
      environment: environment || void 0,
      enableAccountSwitcher,
      accountSwitcherPrivacy,
      bootstrapFlags,
      experiments,
      registerExperiment
    }),
    [requestSecurityCode, client, money$1, baseClient, user, handleSetUser, initializing, error, analyticsProxyUrl, authProxyUrl, publishableKey, browserKey, cookieSession, apiKey, resolvedGatewayUrl, environment, enableAccountSwitcher, accountSwitcherPrivacy, bootstrapFlags, effectiveMediaPolicy, experiments, registerExperiment]
  );
  return /* @__PURE__ */ jsxRuntime.jsxs(ScaleMuleContext.Provider, { value, children: [
    children,
    security.element
  ] });
}
function useScaleMule() {
  const context = React.useContext(ScaleMuleContext);
  if (!context) {
    throw new Error(
      "useScaleMule must be used within a ScaleMuleProvider. Make sure to wrap your app with <ScaleMuleProvider>."
    );
  }
  return context;
}
function useScaleMuleClient() {
  const { client } = useScaleMule();
  return client;
}
function useMoneyClient() {
  const { money } = useScaleMule();
  return money;
}
function cookieLoginResult(user) {
  return { authenticated: true, userId: user.id, user };
}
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
function applyClientPrivacy(entry, privacy) {
  if (!privacy || privacy === "full") return entry;
  if (privacy === "masked") {
    return {
      userId: entry.userId,
      email: entry.email ? maskEmail(entry.email) : void 0,
      fullName: entry.fullName ? `${entry.fullName[0].toUpperCase()}.` : void 0,
      provider: entry.provider,
      lastActiveAt: entry.lastActiveAt,
      colorIndex: stableColorIndex(entry.userId)
    };
  }
  return {
    userId: entry.userId,
    provider: entry.provider,
    lastActiveAt: entry.lastActiveAt,
    displayLabel: "Account",
    colorIndex: stableColorIndex(entry.userId)
  };
}
function getCookie(name) {
  if (typeof document === "undefined") return void 0;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : void 0;
}
var browserStorage = typeof window !== "undefined" && typeof window.localStorage !== "undefined" ? {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key)
} : null;
var pageClient = null;
async function getProxyAnonymousId() {
  const held = pageClient;
  if (held && typeof held.ensureAnonymousId === "function") {
    try {
      return await held.ensureAnonymousId();
    } catch {
    }
  }
  if (!browserStorage) return void 0;
  try {
    return await sdk.ensureAnonymousId(browserStorage);
  } catch {
    return void 0;
  }
}
async function ledverySignInUrl(provider, options = {}) {
  const query = new URLSearchParams({ provider });
  if (options.next) query.set("next", options.next);
  const visitor = await getProxyAnonymousId();
  if (visitor) query.set("visitor", visitor);
  return `${(options.basePath ?? "/api/auth/ledvery").replace(/\/+$/, "")}/start?${query}`;
}
async function startLedverySignIn(provider, options = {}) {
  window.location.assign(await ledverySignInUrl(provider, options));
}
async function connectLedveryAccount(input, options = {}) {
  const basePath = (options.basePath ?? "/api/auth/ledvery").replace(/\/+$/, "");
  let response;
  try {
    response = await fetch(basePath + "/link", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        password: input.password,
        mfa_code: input.mfaCode || void 0,
        challenge_code: input.emailCode || void 0,
        challenge_token: input.emailCodeToken || void 0
      })
    });
  } catch {
    return { status: "unavailable" };
  }
  const answer = await response.json().catch(() => ({}));
  if (response.ok && answer.success !== false && typeof answer.data?.next === "string") {
    return { status: "signed_in", next: answer.data.next };
  }
  const code = answer.code ?? answer.error?.code;
  if (code === "LOGIN_CHALLENGE_REQUIRED" && typeof answer.challenge_token === "string") {
    return { status: "code_required", emailCodeToken: answer.challenge_token };
  }
  if (code === "MFA_REQUIRED") return { status: "mfa_required" };
  if (code === "LINK_EXPIRED") return { status: "expired" };
  if (code === "ACCOUNT_CHANGED") return { status: "account_changed" };
  if (response.status === 429) return { status: "rate_limited" };
  if (code === "UNAVAILABLE" || response.status >= 500) return { status: "unavailable" };
  return { status: "refused" };
}
async function proxyFetch(proxyUrl, path, options = {}) {
  const method = options.method || "POST";
  const headers = { "Content-Type": "application/json" };
  if (options.body) {
    headers["Content-Type"] = "application/json";
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    const csrfToken = getCookie("sm_csrf");
    if (csrfToken) {
      headers["x-csrf-token"] = csrfToken;
    }
  }
  const anonymousId = await getProxyAnonymousId();
  if (anonymousId) {
    headers["x-anonymous-id"] = anonymousId;
  }
  const response = await fetch(`${proxyUrl}/${path}`, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : void 0,
    credentials: "include"
    // Include cookies for session management
  });
  const data = await response.json();
  if (data && data.error && !(data.error instanceof ScaleMuleApiError)) {
    data.error = new ScaleMuleApiError(data.error, response.status);
  }
  if (data && data.success === false && data.error) {
    reportSdkError({
      code: data.error.code,
      message: data.error.message,
      status: response.status,
      op: path,
      path: `${proxyUrl}/${path}`,
      field: data.error.field
    });
  }
  return data;
}
function useAuth() {
  const { client, user, setUser, initializing, error, setError, authProxyUrl, enableAccountSwitcher, accountSwitcherPrivacy, requestSecurityCode } = useScaleMule();
  pageClient = client;
  const register = React.useCallback(
    async (data) => {
      setError(null);
      if (authProxyUrl) {
        const response = await proxyFetch(
          authProxyUrl,
          "register",
          { body: data }
        );
        if (!response.success || !response.data) {
          const err = response.error || {
            code: "REGISTER_FAILED",
            message: "Registration failed"
          };
          setError(err);
          throw err;
        }
        if (response.data.sessionToken) {
          await client.setSession(response.data.sessionToken, response.data.userId || response.data.user?.id || "");
        }
        if (response.data.user && response.data.authenticated !== false) {
          setUser(response.data.user);
        }
        return response.data.user;
      }
      try {
        return await client.post("/v1/auth/register", data);
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
    },
    [client, setUser, setError, authProxyUrl]
  );
  const login = React.useCallback(
    async (data) => {
      setError(null);
      if (authProxyUrl) {
        const response = await withAdaptiveChallenge(async (proof) => {
          const result = await proxyFetch(
            authProxyUrl,
            "login",
            { body: { ...data, ...proof } }
          );
          if (!result.success || !result.data) {
            throw result.error || { code: "LOGIN_FAILED", message: "Login failed" };
          }
          return { ...result, data: result.data };
        }, requestSecurityCode, {
          send: async (pending_token, method) => {
            const result = await proxyFetch(authProxyUrl, "mfa/send-code", { body: { pending_token, method } });
            if (!result.success) throw result.error;
            return result;
          },
          verify: async (pending_token, code, method) => {
            const result = await proxyFetch(authProxyUrl, "mfa/verify", { body: { pending_token, code, method } });
            if (!result.success || !result.data) throw result.error;
            return { ...result, data: result.data };
          }
        }).catch((err) => {
          setError(err);
          throw err;
        });
        if ("requires_mfa" in response.data && response.data.requires_mfa) {
          return response.data;
        }
        const loginData2 = response.data;
        const responseUser = "user" in loginData2 ? loginData2.user : null;
        if (!responseUser) throw new ScaleMuleApiError({ code: "LOGIN_FAILED", message: "Sign-in did not return a user" });
        setUser(responseUser);
        if (client.usesCookieSession()) {
          client.setCookieSession(responseUser.id);
          return cookieLoginResult(responseUser);
        }
        const sessionToken = loginData2.sessionToken || loginData2.session_token;
        if (!sessionToken) throw new ScaleMuleApiError({ code: "LOGIN_FAILED", message: "Sign-in did not return a session" });
        await client.setSession(sessionToken, loginData2.userId || responseUser.id);
        return { ...loginData2, session_token: sessionToken };
      }
      let loginResult;
      try {
        loginResult = await withAdaptiveChallenge((proof) => client.post("/v1/auth/login", { ...data, ...proof }), requestSecurityCode, {
          send: (pending_token, method) => client.post("/v1/auth/mfa/send-code", { pending_token, method }),
          verify: (pending_token, code, method) => client.post("/v1/auth/mfa/verify", { pending_token, code, method })
        });
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
      if ("requires_mfa" in loginResult && loginResult.requires_mfa) {
        return loginResult;
      }
      const loginData = loginResult;
      await client.setSession(loginData.session_token, loginData.user.id);
      setUser(loginData.user);
      return loginData;
    },
    [client, setUser, setError, authProxyUrl, requestSecurityCode]
  );
  const logout = React.useCallback(async () => {
    setError(null);
    if (authProxyUrl) {
      try {
        await proxyFetch(authProxyUrl, "logout");
      } catch {
      }
      await client.clearSession();
      setUser(null);
      return;
    }
    const sessionToken = client.getSessionToken();
    if (sessionToken) {
      try {
        await client.post("/v1/auth/logout", { session_token: sessionToken });
      } catch {
      }
    }
    await client.clearSession();
    setUser(null);
  }, [client, setUser, setError, authProxyUrl]);
  const forgotPassword = React.useCallback(
    async (email) => {
      setError(null);
      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, "forgot-password", { body: { email } });
        if (!response.success) {
          const err = response.error || {
            code: "FORGOT_PASSWORD_FAILED",
            message: "Failed to send password reset email"
          };
          setError(err);
          throw err;
        }
      } else {
        try {
          await client.post("/v1/auth/forgot-password", { email });
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err);
          }
          throw err;
        }
      }
    },
    [client, setError, authProxyUrl]
  );
  const resetPassword = React.useCallback(
    async (token, newPassword) => {
      setError(null);
      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, "reset-password", { body: { token, new_password: newPassword } });
        if (!response.success) {
          const err = response.error || {
            code: "RESET_PASSWORD_FAILED",
            message: "Failed to reset password"
          };
          setError(err);
          throw err;
        }
      } else {
        try {
          await client.post("/v1/auth/reset-password", { token, new_password: newPassword });
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err);
          }
          throw err;
        }
      }
      await client.clearSession();
      setUser(null);
      if (typeof window !== "undefined") {
        const current = new URL(window.location.href);
        if (current.searchParams.get("token") === token) {
          current.searchParams.delete("token");
          window.history.replaceState(window.history.state, "", current.toString());
        }
      }
    },
    [client, setUser, setError, authProxyUrl]
  );
  const verifyEmail = React.useCallback(
    async (token, email) => {
      setError(null);
      const body = email ? { token, email } : { token };
      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, "verify-email", { body });
        if (!response.success) {
          const err = response.error || {
            code: "VERIFY_EMAIL_FAILED",
            message: "Failed to verify email"
          };
          setError(err);
          throw err;
        }
      } else {
        try {
          const result = await client.post("/v1/auth/verify-email", body);
          if (result?.session_token && result?.user) {
            await client.setSession(result.session_token, result.user.id);
            setUser(result.user);
          }
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err);
          }
          throw err;
        }
      }
      if (authProxyUrl) {
        const userResponse = await proxyFetch(
          authProxyUrl,
          "me",
          { method: "GET" }
        );
        if (userResponse.success && userResponse.data?.user) {
          setUser(userResponse.data.user);
          if (userResponse.data.sessionToken) {
            await client.setSession(userResponse.data.sessionToken, userResponse.data.userId || userResponse.data.user.id);
          }
        }
      } else {
        try {
          const userData = await client.get("/v1/auth/me");
          setUser(userData);
        } catch {
        }
      }
    },
    [client, setUser, setError, authProxyUrl]
  );
  const resendVerification = React.useCallback(async (email) => {
    setError(null);
    if (authProxyUrl) {
      const body = email ? { email } : user ? {} : void 0;
      const response = await proxyFetch(authProxyUrl, "resend-verification", { body });
      if (!response.success) {
        const err = response.error || {
          code: "RESEND_FAILED",
          message: "Failed to resend verification email"
        };
        setError(err);
        throw err;
      }
    } else {
      if (!user && !email) {
        const err = {
          code: "NOT_AUTHENTICATED",
          message: "Must be logged in or provide email to resend verification"
        };
        throw err;
      }
      try {
        if (email && !user) {
          await client.post("/v1/auth/resend-verification", { email });
        } else {
          await client.post("/v1/auth/resend-verification");
        }
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
    }
  }, [client, user, setError, authProxyUrl]);
  const refreshSession = React.useCallback(async () => {
    setError(null);
    if (authProxyUrl) {
      const response = await proxyFetch(
        authProxyUrl,
        "refresh"
      );
      if (!response.success) {
        const err = response.error || {
          code: "REFRESH_FAILED",
          message: "Session refresh failed"
        };
        if (isSessionEndedError(err)) {
          setUser(null);
        }
        setError(err);
        throw err;
      }
      if (!client.usesCookieSession() && response.data?.sessionToken && response.data.userId) {
        await client.setSession(response.data.sessionToken, response.data.userId);
      }
      if (response.data?.user) {
        setUser(response.data.user);
      }
      return;
    }
    const sessionToken = client.getSessionToken();
    if (!sessionToken) {
      const err = {
        code: "NO_SESSION",
        message: "No active session to refresh"
      };
      setError(err);
      throw err;
    }
    try {
      const refreshData = await client.post(
        "/v1/auth/refresh",
        { session_token: sessionToken }
      );
      const userId = client.getUserId();
      if (userId) {
        await client.setSession(refreshData.session_token, userId);
      }
    } catch (err) {
      if (isSessionEndedError(err)) {
        await client.clearSession();
        setUser(null);
      }
      if (err instanceof ScaleMuleApiError) {
        setError(err);
      }
      throw err;
    }
  }, [client, setUser, setError, authProxyUrl]);
  const startOAuth = React.useCallback(
    async (config) => {
      setError(null);
      let oauthData;
      try {
        oauthData = await client.post("/v1/auth/oauth/start", {
          provider: config.provider,
          redirect_url: config.redirectUrl,
          scopes: config.scopes,
          state: config.state
        });
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.setItem("scalemule_oauth_state", oauthData.state);
      }
      return oauthData;
    },
    [client, setError]
  );
  const completeOAuth = React.useCallback(
    async (request) => {
      setError(null);
      if (typeof sessionStorage !== "undefined") {
        const storedState = sessionStorage.getItem("scalemule_oauth_state");
        if (storedState && storedState !== request.state) {
          const err = {
            code: "OAUTH_STATE_MISMATCH",
            message: "OAuth state mismatch - possible CSRF attack"
          };
          setError(err);
          throw err;
        }
        sessionStorage.removeItem("scalemule_oauth_state");
      }
      let callbackData;
      try {
        callbackData = await client.post("/v1/auth/oauth/callback", request);
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
      if (client.usesCookieSession()) client.setCookieSession(callbackData.user.id);
      else if ("session_token" in callbackData) await client.setSession(callbackData.session_token, callbackData.user.id);
      setUser(callbackData.user);
      return callbackData;
    },
    [client, setUser, setError]
  );
  const getLinkedAccounts = React.useCallback(async () => {
    setError(null);
    try {
      const data = await client.get("/v1/auth/oauth/providers");
      return data.providers;
    } catch (err) {
      if (err instanceof ScaleMuleApiError) {
        setError(err);
      }
      throw err;
    }
  }, [client, setError]);
  const linkAccount = React.useCallback(
    async (_config) => {
      setError(null);
      if (!user) {
        const err2 = {
          code: "NOT_AUTHENTICATED",
          message: "Must be logged in to link accounts"
        };
        setError(err2);
        throw err2;
      }
      const err = {
        code: "NOT_IMPLEMENTED",
        message: "OAuth account linking from a logged-in session is not yet supported. Use the standard OAuth sign-in flow instead."
      };
      setError(err);
      throw err;
    },
    [user, setError]
  );
  const unlinkAccount = React.useCallback(
    async (provider) => {
      setError(null);
      try {
        await client.delete(`/v1/auth/oauth/providers/${encodeURIComponent(provider)}`);
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
    },
    [client, setError]
  );
  const getMFAStatus = React.useCallback(async () => {
    setError(null);
    try {
      return await client.get("/v1/auth/mfa/status");
    } catch (err) {
      if (err instanceof ScaleMuleApiError) {
        setError(err);
      }
      throw err;
    }
  }, [client, setError]);
  const setupMFA = React.useCallback(
    async (request) => {
      setError(null);
      try {
        return await client.post(
          "/v1/auth/mfa/setup",
          request
        );
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
    },
    [client, setError]
  );
  const verifyMFA = React.useCallback(
    async (request) => {
      setError(null);
      try {
        await client.post("/v1/auth/mfa/verify", request);
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
    },
    [client, setError]
  );
  const completeMFAChallenge = React.useCallback(
    async (challengeToken, code, method) => {
      setError(null);
      let mfaResult;
      try {
        if (authProxyUrl) {
          const result = await proxyFetch(authProxyUrl, "mfa/verify", { body: { pending_token: challengeToken, code, method } });
          if (!result.success || !result.data) throw result.error;
          const sessionToken = result.data.sessionToken || result.data.session_token;
          if (client.usesCookieSession() && result.data.user) {
            client.setCookieSession(result.data.user.id);
            setUser(result.data.user);
            return cookieLoginResult(result.data.user);
          }
          if (!sessionToken) throw new ScaleMuleApiError({ code: "MFA_FAILED", message: "Sign-in did not return a session" });
          await client.setSession(sessionToken, result.data.user.id);
          setUser(result.data.user);
          return { ...result.data, session_token: sessionToken };
        } else {
          mfaResult = await client.post("/v1/auth/mfa/verify", { pending_token: challengeToken, code, method });
        }
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
      await client.setSession(mfaResult.session_token, mfaResult.user.id);
      setUser(mfaResult.user);
      return mfaResult;
    },
    [client, setUser, setError, authProxyUrl]
  );
  const disableMFA = React.useCallback(
    async (password) => {
      setError(null);
      try {
        await client.post("/v1/auth/mfa/disable", { password });
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
    },
    [client, setError]
  );
  const regenerateBackupCodes = React.useCallback(
    async (password) => {
      setError(null);
      try {
        const data = await client.post("/v1/auth/mfa/backup-codes", {
          password
        });
        return data.backup_codes;
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
    },
    [client, setError]
  );
  const sendPhoneCode = React.useCallback(
    async (request) => {
      setError(null);
      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, "phone/send-code", { body: request });
        if (!response.success) {
          const err = response.error || {
            code: "SEND_CODE_FAILED",
            message: "Failed to send verification code"
          };
          setError(err);
          throw err;
        }
      } else {
        try {
          await client.post("/v1/auth/phone/send-code", request);
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err);
          }
          throw err;
        }
      }
    },
    [client, setError, authProxyUrl]
  );
  const verifyPhone = React.useCallback(
    async (request) => {
      setError(null);
      if (authProxyUrl) {
        const response = await proxyFetch(authProxyUrl, "phone/verify", { body: request });
        if (!response.success) {
          const err = response.error || {
            code: "VERIFY_PHONE_FAILED",
            message: "Failed to verify phone number"
          };
          setError(err);
          throw err;
        }
      } else {
        try {
          await client.post("/v1/auth/phone/verify", request);
        } catch (err) {
          if (err instanceof ScaleMuleApiError) {
            setError(err);
          }
          throw err;
        }
      }
      if (user) {
        if (authProxyUrl) {
          const userResponse = await proxyFetch(authProxyUrl, "me", { method: "GET" });
          if (userResponse.success && userResponse.data?.user) {
            setUser(userResponse.data.user);
          }
        } else {
          try {
            const userData = await client.get("/v1/auth/me");
            setUser(userData);
          } catch {
          }
        }
      }
    },
    [client, user, setUser, setError, authProxyUrl]
  );
  const loginWithPhone = React.useCallback(
    async (request) => {
      setError(null);
      if (authProxyUrl) {
        const response = await proxyFetch(
          authProxyUrl,
          "phone/login",
          { body: request }
        );
        if (!response.success || !response.data) {
          const err = response.error || {
            code: "PHONE_LOGIN_FAILED",
            message: "Failed to login with phone"
          };
          setError(err);
          throw err;
        }
        const loginData = response.data;
        const responseUser = "user" in loginData ? loginData.user : null;
        if (!responseUser) throw new ScaleMuleApiError({ code: "LOGIN_FAILED", message: "Sign-in did not return a user" });
        setUser(responseUser);
        if (client.usesCookieSession()) {
          client.setCookieSession(responseUser.id);
          return cookieLoginResult(responseUser);
        }
        const sessionToken = loginData.sessionToken || loginData.session_token;
        if (!sessionToken) throw new ScaleMuleApiError({ code: "LOGIN_FAILED", message: "Sign-in did not return a session" });
        await client.setSession(sessionToken, loginData.userId || responseUser.id);
        return { ...loginData, session_token: sessionToken };
      }
      let phoneLoginData;
      try {
        phoneLoginData = await client.post("/v1/auth/phone/login", request);
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      }
      await client.setSession(phoneLoginData.session_token, phoneLoginData.user.id);
      setUser(phoneLoginData.user);
      return phoneLoginData;
    },
    [client, setUser, setError, authProxyUrl]
  );
  const readKnownAccountsCookie = React.useCallback(() => {
    if (!enableAccountSwitcher) return [];
    if (typeof document === "undefined") return [];
    const match = document.cookie.match(/(?:^|; )sm_known_accounts=([^;]*)/);
    if (!match) return [];
    try {
      const decoded = decodeURIComponent(match[1]);
      const accounts = JSON.parse(decoded);
      let entries = Object.values(accounts);
      if (accountSwitcherPrivacy && accountSwitcherPrivacy !== "full") {
        entries = entries.map((e) => applyClientPrivacy(e, accountSwitcherPrivacy));
      }
      return entries;
    } catch {
      return [];
    }
  }, [enableAccountSwitcher, accountSwitcherPrivacy]);
  const [knownAccounts, setKnownAccounts] = React.useState([]);
  React.useEffect(() => {
    setKnownAccounts(readKnownAccountsCookie());
  }, [readKnownAccountsCookie, user]);
  const switchAccount = React.useCallback(
    async (userId) => {
      const target = knownAccounts.find((a) => a.userId === userId) || null;
      if (!target) return null;
      if (authProxyUrl) {
        await proxyFetch(authProxyUrl, "switch-account");
        await client.clearSession();
      } else {
        const sessionToken = client.getSessionToken();
        if (sessionToken) {
          try {
            await client.post("/v1/auth/logout", { session_token: sessionToken });
          } catch {
          }
        }
        await client.clearSession();
      }
      setUser(null);
      return target;
    },
    [client, setUser, knownAccounts, authProxyUrl]
  );
  const removeKnownAccount = React.useCallback(
    async (userId) => {
      if (authProxyUrl) {
        await proxyFetch(authProxyUrl, "forget-account", { body: { user_id: userId } });
      }
      setKnownAccounts((prev) => prev.filter((a) => a.userId !== userId));
    },
    [authProxyUrl]
  );
  const clearKnownAccounts = React.useCallback(async () => {
    if (authProxyUrl) {
      await proxyFetch(authProxyUrl, "forget-all-accounts");
    }
    setKnownAccounts([]);
  }, [authProxyUrl]);
  return React.useMemo(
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
      clearKnownAccounts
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
      clearKnownAccounts
    ]
  );
}
function retiredBillingRouteError(route) {
  return {
    code: "MONEY_BILLING_ROUTE_RETIRED",
    message: `${route} was retired after the money-services cutover. Use @scalemule/money for subscriptions, pricing, and asset operations.`
  };
}
function useBilling() {
  const { client } = useScaleMule();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);
  const createConnectedAccount = React.useCallback(
    async (data) => {
      setError(null);
      setLoading(true);
      try {
        return await client.post("/v1/money/billing/connected-accounts", data);
      } catch (err) {
        const apiError = err instanceof ScaleMuleApiError ? err : { code: "UNKNOWN", message: err instanceof Error ? err.message : "Unknown error" };
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const getMyConnectedAccount = React.useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      return await client.get("/v1/money/billing/connected-accounts/me");
    } catch (err) {
      const apiError = err instanceof ScaleMuleApiError ? err : { code: "UNKNOWN", message: err instanceof Error ? err.message : "Unknown error" };
      setError(apiError);
      return null;
    } finally {
      setLoading(false);
    }
  }, [client]);
  const getConnectedAccount = React.useCallback(
    async (id) => {
      setError(null);
      setLoading(true);
      try {
        return await client.get(`/v1/money/billing/connected-accounts/${id}`);
      } catch (err) {
        const apiError = err instanceof ScaleMuleApiError ? err : { code: "UNKNOWN", message: err instanceof Error ? err.message : "Unknown error" };
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const createOnboardingLink = React.useCallback(
    async (id, data) => {
      setError(null);
      setLoading(true);
      try {
        const result = await client.post(
          `/v1/money/billing/connected-accounts/${id}/onboarding-link`,
          data
        );
        return result.url;
      } catch (err) {
        const apiError = err instanceof ScaleMuleApiError ? err : { code: "UNKNOWN", message: err instanceof Error ? err.message : "Unknown error" };
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const getAccountBalance = React.useCallback(
    async (id) => {
      setError(null);
      setLoading(true);
      try {
        const apiError = retiredBillingRouteError(`/v1/money/billing/connected-accounts/${id}/balance`);
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const createPayment = React.useCallback(
    async (data) => {
      setError(null);
      setLoading(true);
      try {
        void data;
        const apiError = retiredBillingRouteError("/v1/money/billing/payments");
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const getPayment = React.useCallback(
    async (id) => {
      setError(null);
      setLoading(true);
      try {
        const apiError = retiredBillingRouteError(`/v1/money/billing/payments/${id}`);
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const listPayments = React.useCallback(
    async (params) => {
      setError(null);
      setLoading(true);
      try {
        void params;
        const apiError = retiredBillingRouteError("/v1/money/billing/payments");
        setError(apiError);
        return [];
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const refundPayment = React.useCallback(
    async (id, data) => {
      setError(null);
      setLoading(true);
      try {
        void data;
        const apiError = retiredBillingRouteError(`/v1/money/billing/payments/${id}/refund`);
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const getPayoutHistory = React.useCallback(
    async (accountId, params) => {
      setError(null);
      setLoading(true);
      try {
        void params;
        const apiError = retiredBillingRouteError(`/v1/money/billing/connected-accounts/${accountId}/payouts`);
        setError(apiError);
        return [];
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const getPayoutSchedule = React.useCallback(
    async (accountId) => {
      setError(null);
      setLoading(true);
      try {
        return await client.get(
          `/v1/money/billing/connected-accounts/${accountId}/payout-schedule`
        );
      } catch (err) {
        const apiError = err instanceof ScaleMuleApiError ? err : { code: "UNKNOWN", message: err instanceof Error ? err.message : "Unknown error" };
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const setPayoutSchedule = React.useCallback(
    async (accountId, data) => {
      setError(null);
      setLoading(true);
      try {
        return await client.put(
          `/v1/money/billing/connected-accounts/${accountId}/payout-schedule`,
          data
        );
      } catch (err) {
        const apiError = err instanceof ScaleMuleApiError ? err : { code: "UNKNOWN", message: err instanceof Error ? err.message : "Unknown error" };
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const getTransactions = React.useCallback(
    async (params) => {
      setError(null);
      setLoading(true);
      try {
        void params;
        const apiError = retiredBillingRouteError("/v1/money/billing/transactions");
        setError(apiError);
        return [];
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const getTransactionSummary = React.useCallback(
    async (params) => {
      setError(null);
      setLoading(true);
      try {
        void params;
        const apiError = retiredBillingRouteError("/v1/money/billing/transactions/summary");
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const createSetupSession = React.useCallback(
    async (data) => {
      setError(null);
      setLoading(true);
      try {
        const result = await client.post(
          "/v1/money/billing/setup-sessions",
          data
        );
        return result.client_secret;
      } catch (err) {
        const apiError = err instanceof ScaleMuleApiError ? err : { code: "UNKNOWN", message: err instanceof Error ? err.message : "Unknown error" };
        setError(apiError);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  return React.useMemo(
    () => ({
      loading,
      error,
      createConnectedAccount,
      getMyConnectedAccount,
      getConnectedAccount,
      createOnboardingLink,
      getAccountBalance,
      createPayment,
      getPayment,
      listPayments,
      refundPayment,
      getPayoutHistory,
      getPayoutSchedule,
      setPayoutSchedule,
      getTransactions,
      getTransactionSummary,
      createSetupSession
    }),
    [
      loading,
      error,
      createConnectedAccount,
      getMyConnectedAccount,
      getConnectedAccount,
      createOnboardingLink,
      getAccountBalance,
      createPayment,
      getPayment,
      listPayments,
      refundPayment,
      getPayoutHistory,
      getPayoutSchedule,
      setPayoutSchedule,
      getTransactions,
      getTransactionSummary,
      createSetupSession
    ]
  );
}
function useContent(options = {}) {
  const { autoFetch = false, initialParams } = options;
  const { client, user, setError } = useScaleMule();
  const [files, setFiles] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(null);
  const [error, setLocalError] = React.useState(null);
  const list = React.useCallback(
    async (params) => {
      setLocalError(null);
      setLoading(true);
      try {
        const queryParams = new URLSearchParams();
        const p = params || initialParams || {};
        if (p.content_type) queryParams.set("content_type", p.content_type);
        if (p.search) queryParams.set("search", p.search);
        if (p.limit) queryParams.set("limit", p.limit.toString());
        if (p.offset) queryParams.set("offset", p.offset.toString());
        const query = queryParams.toString();
        const path = `/v1/storage/my-files${query ? `?${query}` : ""}`;
        const data = await client.get(path);
        setFiles(data.files);
        return data;
      } finally {
        setLoading(false);
      }
    },
    [client, initialParams]
  );
  const upload = React.useCallback(
    async (file, options2) => {
      setLocalError(null);
      setLoading(true);
      setUploadProgress(0);
      try {
        const additionalFields = {};
        if (options2?.is_public !== void 0) {
          additionalFields.is_public = options2.is_public ? "true" : "false";
        }
        if (options2?.filename) {
          additionalFields.filename = options2.filename;
        }
        if (options2?.category) {
          additionalFields.category = options2.category;
        }
        const onProgress = (progress) => {
          setUploadProgress(progress);
          options2?.onProgress?.(progress);
        };
        const data = await client.upload(
          "/v1/storage/upload",
          file,
          additionalFields,
          { onProgress }
        );
        await list();
        return data;
      } finally {
        setLoading(false);
        setUploadProgress(null);
      }
    },
    [client, list]
  );
  const remove = React.useCallback(
    async (fileId) => {
      setLocalError(null);
      setLoading(true);
      try {
        await client.delete(`/v1/storage/files/${fileId}`);
        setFiles((prev) => prev.filter((f) => f.id !== fileId));
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  const get = React.useCallback(
    async (fileId) => {
      setLocalError(null);
      return await client.get(`/v1/storage/files/${fileId}/info`);
    },
    [client]
  );
  const refresh = React.useCallback(async () => {
    await list(initialParams);
  }, [list, initialParams]);
  const getSignedUploadUrl = React.useCallback(
    async (request) => {
      setLocalError(null);
      return await client.post("/v1/storage/signed-upload", request);
    },
    [client]
  );
  const uploadToSignedUrl = React.useCallback(
    async (signedUrl, file, headers, onProgress) => {
      setLocalError(null);
      setLoading(true);
      setUploadProgress(0);
      try {
        await new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.upload.addEventListener("progress", (event) => {
            if (event.lengthComputable) {
              const progress = Math.round(event.loaded / event.total * 100);
              setUploadProgress(progress);
              onProgress?.(progress);
            }
          });
          xhr.addEventListener("load", () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve();
            } else {
              reject(new Error(`Upload failed with status ${xhr.status}`));
            }
          });
          xhr.addEventListener("error", () => {
            reject(new Error("Upload failed"));
          });
          xhr.addEventListener("abort", () => {
            reject(new Error("Upload cancelled"));
          });
          xhr.open("PUT", signedUrl);
          for (const [key, value] of Object.entries(headers)) {
            xhr.setRequestHeader(key, value);
          }
          xhr.send(file);
        });
      } catch (err) {
        const error2 = {
          code: "SIGNED_UPLOAD_FAILED",
          message: err instanceof Error ? err.message : "Upload failed"
        };
        setLocalError(error2);
        throw error2;
      } finally {
        setLoading(false);
        setUploadProgress(null);
      }
    },
    []
  );
  const completeSignedUpload = React.useCallback(
    async (fileId) => {
      setLocalError(null);
      const data = await client.post(`/v1/storage/signed-upload/${fileId}/complete`);
      await list();
      return data;
    },
    [client, list]
  );
  React.useEffect(() => {
    if (autoFetch && user) {
      list(initialParams);
    }
  }, [autoFetch, user, list, initialParams]);
  return React.useMemo(
    () => ({
      files,
      loading,
      uploadProgress,
      error,
      upload,
      list,
      remove,
      get,
      refresh,
      getSignedUploadUrl,
      uploadToSignedUrl,
      completeSignedUpload
    }),
    [
      files,
      loading,
      uploadProgress,
      error,
      upload,
      list,
      remove,
      get,
      refresh,
      getSignedUploadUrl,
      uploadToSignedUrl,
      completeSignedUpload
    ]
  );
}
var AUDIO_POLL_INTERVAL_MS = 1e3;
var AUDIO_POLL_MAX_ATTEMPTS = 30;
function isAudioFile(file) {
  return file.content_type.startsWith("audio/");
}
function toStorageBackedAudioFile(file) {
  return {
    audio_id: file.id,
    file_id: file.id,
    filename: file.filename,
    mime_type: file.content_type,
    size_bytes: file.size_bytes,
    status: "pending_transcode",
    codec: null,
    bit_rate_kbps: null,
    duration_ms: null,
    created_at: file.created_at,
    original_view_url: file.url ?? null,
    transcoded_url: null
  };
}
function isNotFoundError(error) {
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error;
  return candidate.status === 404 || candidate.statusCode === 404 || candidate.response?.status === 404 || candidate.code === "not_found" || candidate.message?.toLowerCase().includes("not found") === true;
}
function isAbortError(error) {
  return error instanceof DOMException && error.name === "AbortError" || !!error && typeof error === "object" && "name" in error && error.name === "AbortError";
}
async function waitForPollInterval(signal) {
  if (signal?.aborted) {
    return false;
  }
  return new Promise((resolve) => {
    const timeoutId = window.setTimeout(() => {
      cleanup();
      resolve(true);
    }, AUDIO_POLL_INTERVAL_MS);
    const onAbort = () => {
      cleanup();
      resolve(false);
    };
    const cleanup = () => {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onAbort);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
function useAudio() {
  const { client, audio } = useScaleMule();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);
  const pollTranscodedUrl = React.useCallback(
    async (audioId, signal) => {
      for (let attempt = 0; attempt < AUDIO_POLL_MAX_ATTEMPTS; attempt++) {
        if (signal?.aborted) {
          return null;
        }
        try {
          const details = await client.get(`/v1/audio/${audioId}`);
          if (details.status === "ready" && details.url) {
            return details.url;
          }
          if (details.status === "failed") {
            return null;
          }
        } catch (err) {
          if (isAbortError(err) || signal?.aborted) {
            return null;
          }
          if (!isNotFoundError(err)) {
            throw err;
          }
        }
        if (!await waitForPollInterval(signal)) {
          return null;
        }
      }
      return null;
    },
    [client]
  );
  const upload = React.useCallback(
    async (file, opts) => {
      setLoading(true);
      setError(null);
      try {
        const result = await audio.uploadViaStorage(file, {
          filename: opts?.filename,
          metadata: opts?.metadata,
          onProgress: opts?.onProgress,
          signal: opts?.signal
        });
        if (result.error || !result.data) {
          throw result.error ?? { code: "upload_error", message: "Audio upload failed" };
        }
        return {
          file_id: result.data.file_id,
          audio_id: result.data.audio_id,
          original_view_url: result.data.original_view_url,
          transcoded_url_promise: result.data.audio_id ? pollTranscodedUrl(result.data.audio_id, opts?.signal) : Promise.resolve(null)
        };
      } catch (err) {
        const apiError = err;
        setError(apiError);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [audio, pollTranscodedUrl]
  );
  const list = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await client.get("/v1/storage/my-files");
      const audioFiles = response.files.filter(isAudioFile);
      const enriched = await Promise.all(
        audioFiles.map(async (file) => {
          try {
            const details = await client.get(`/v1/audio/${file.id}`);
            return {
              audio_id: details.id,
              file_id: file.id,
              filename: file.filename,
              mime_type: file.content_type,
              size_bytes: details.size_bytes ?? file.size_bytes,
              status: details.status,
              codec: details.codec,
              bit_rate_kbps: details.bit_rate_kbps ?? null,
              duration_ms: details.duration_ms ?? null,
              created_at: details.created_at,
              original_view_url: file.url ?? null,
              transcoded_url: details.url ?? null,
              waveform_peaks: details.waveform_peaks
            };
          } catch {
            return toStorageBackedAudioFile(file);
          }
        })
      );
      return enriched;
    } catch (err) {
      const apiError = err;
      setError(apiError);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [client]);
  const remove = React.useCallback(
    async (fileId) => {
      setLoading(true);
      setError(null);
      try {
        const [audioDeleteResult, storageDeleteResult] = await Promise.allSettled([
          client.delete(`/v1/audio/${fileId}`),
          client.delete(`/v1/storage/files/${fileId}`)
        ]);
        if (storageDeleteResult.status === "rejected" && !isNotFoundError(storageDeleteResult.reason)) {
          throw storageDeleteResult.reason ?? new Error("Storage delete failed");
        }
        if (audioDeleteResult.status === "rejected" && !isNotFoundError(audioDeleteResult.reason)) {
          console.warn("Audio record delete failed after storage delete", audioDeleteResult.reason);
        }
      } catch (err) {
        const apiError = err;
        setError(apiError);
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [client]
  );
  return {
    upload,
    list,
    remove,
    error,
    loading
  };
}
var DEFAULT_POLL_INTERVAL_MS = 2e3;
var TERMINAL_STATUSES = /* @__PURE__ */ new Set(["ready", "failed"]);
function useTtsJob(jobId, options) {
  const { tts } = useScaleMule();
  const [job, setJob] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);
  const refresh = React.useCallback(async () => {
    if (!jobId) {
      setJob(null);
      return null;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await tts.getJob(jobId);
      if (!result) {
        const apiError = { code: "tts_job_error", message: "Failed to load TTS job", status: 500 };
        setError(apiError);
        return null;
      }
      if (result.error || !result.data) {
        const apiError = result.error ?? { code: "tts_job_error", message: "Failed to load TTS job", status: 500 };
        setError(apiError);
        return null;
      }
      setJob(result.data);
      return result.data;
    } finally {
      setLoading(false);
    }
  }, [jobId, tts]);
  React.useEffect(() => {
    if (!jobId || options?.enabled === false) {
      setJob(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    let timeoutId = null;
    const poll = async () => {
      const next = await refresh();
      if (cancelled || !next || TERMINAL_STATUSES.has(next.status)) {
        return;
      }
      timeoutId = window.setTimeout(poll, options?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS);
    };
    poll();
    return () => {
      cancelled = true;
      if (timeoutId != null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [jobId, options?.enabled, options?.pollIntervalMs, refresh]);
  return { job, loading, error, refresh };
}
var SPEEDS = [1, 1.25, 1.5, 2];
var EXPIRY_REFRESH_WINDOW_MS = 3e4;
function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const wholeSeconds = Math.floor(seconds);
  const minutes = Math.floor(wholeSeconds / 60);
  const remainder = wholeSeconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}
function getNextSpeed(currentSpeed) {
  const currentIndex = SPEEDS.findIndex((speed) => speed === currentSpeed);
  if (currentIndex === -1) return SPEEDS[0];
  return SPEEDS[(currentIndex + 1) % SPEEDS.length];
}
var styles = {
  root: {
    borderRadius: "1.75rem",
    border: "1px solid rgba(226, 232, 240, 0.8)",
    background: "linear-gradient(180deg, #f8fbff 0%, #edf4ff 100%)",
    padding: "1rem",
    color: "#0f172b",
    boxShadow: "0 22px 70px rgba(4, 12, 24, 0.28)"
  },
  layout: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "1rem"
  },
  playButton: {
    display: "flex",
    height: "4.5rem",
    width: "4.5rem",
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: "9999px",
    border: "none",
    backgroundColor: "#020618",
    color: "#ffffff",
    boxShadow: "0 10px 28px rgba(15, 23, 42, 0.25)",
    cursor: "pointer"
  },
  playIcon: { display: "block", width: "1.75rem", height: "1.75rem", fill: "currentColor" },
  playIconOffset: { marginLeft: "0.25rem" },
  content: { minWidth: "16rem", flex: "1 1 18rem" },
  metaRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "0.75rem",
    fontSize: "0.8rem",
    fontWeight: 500,
    color: "#62748e"
  },
  metaRight: { display: "flex", alignItems: "center", gap: "0.75rem" },
  badge: {
    borderRadius: "9999px",
    backgroundColor: "#dbeafe",
    padding: "0.25rem 0.75rem",
    fontSize: "0.65rem",
    fontWeight: 600,
    letterSpacing: "0.24em",
    textTransform: "uppercase",
    color: "#1447e6"
  },
  scrubber: {
    position: "relative",
    marginTop: "1rem",
    height: "3rem",
    cursor: "pointer",
    overflow: "hidden",
    borderRadius: "1rem",
    backgroundColor: "rgba(226, 232, 240, 0.9)",
    paddingInline: "0.25rem"
  },
  waveform: {
    pointerEvents: "none",
    position: "absolute",
    inset: 0,
    height: "100%",
    width: "100%"
  },
  fallbackTrack: { position: "absolute", inset: 0, backgroundColor: "rgba(226, 232, 240, 0.9)" },
  fallbackProgress: {
    position: "absolute",
    insetBlock: 0,
    left: 0,
    backgroundColor: "#155dfc"
  },
  chipsRow: {
    marginTop: "1rem",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0.5rem",
    fontSize: "0.72rem",
    fontWeight: 500,
    color: "#62748e"
  },
  chipStrong: {
    borderRadius: "9999px",
    border: "1px solid #e2e8f0",
    backgroundColor: "rgba(255, 255, 255, 0.85)",
    padding: "0.25rem 0.75rem",
    color: "#334155"
  },
  chipMuted: {
    borderRadius: "9999px",
    border: "1px solid #e2e8f0",
    backgroundColor: "rgba(255, 255, 255, 0.65)",
    padding: "0.25rem 0.75rem"
  },
  controls: {
    display: "flex",
    flexShrink: 0,
    alignItems: "center",
    gap: "0.5rem",
    alignSelf: "flex-start"
  },
  secondaryButton: {
    borderRadius: "9999px",
    border: "1px solid #cad5e2",
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    padding: "0.5rem 1rem",
    fontSize: "1rem",
    fontWeight: 600,
    color: "#334155",
    boxShadow: "0 1px 3px rgba(15, 23, 42, 0.08)",
    cursor: "pointer"
  }};
function NarrationPlayer({
  audio,
  className,
  providerLabel = "ScaleMule",
  narrationLabel = "AI-Narrated",
  refreshing = false,
  onRefresh,
  onPlaybackError
}) {
  const audioRef = React.useRef(null);
  const scrubRef = React.useRef(null);
  const pendingResumeRef = React.useRef(false);
  const pendingResumeTimeRef = React.useRef(null);
  const recoveredUrlRef = React.useRef(null);
  const [playing, setPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(
    audio.duration_ms ? audio.duration_ms / 1e3 : 0
  );
  const [speed, setSpeed] = React.useState(1.5);
  const peaks = React.useMemo(() => {
    if (!Array.isArray(audio.waveform_peaks)) return [];
    const sampled = audio.waveform_peaks.filter((_, index) => index % 3 === 0).slice(0, 220);
    return sampled.length > 0 ? sampled : audio.waveform_peaks.slice(0, 220);
  }, [audio.waveform_peaks]);
  React.useEffect(() => {
    const element = audioRef.current;
    if (!element) return;
    recoveredUrlRef.current = null;
    const resumeTime = pendingResumeTimeRef.current;
    setCurrentTime(resumeTime ?? 0);
    setPlaying(false);
    element.pause();
    try {
      element.currentTime = resumeTime ?? 0;
    } catch {
      element.currentTime = 0;
    }
    if (pendingResumeRef.current) {
      pendingResumeRef.current = false;
      pendingResumeTimeRef.current = null;
      element.play().catch(() => {
        setPlaying(false);
        onPlaybackError?.();
      });
      return;
    }
    pendingResumeTimeRef.current = null;
  }, [audio.url]);
  React.useEffect(() => {
    const element = audioRef.current;
    if (!element) return;
    element.playbackRate = speed;
    element.preservesPitch = true;
  }, [speed]);
  function isUrlExpiringSoon() {
    if (!audio.expires_at) return false;
    const expiresAtMs = Date.parse(audio.expires_at);
    if (!Number.isFinite(expiresAtMs)) return false;
    return expiresAtMs - Date.now() <= EXPIRY_REFRESH_WINDOW_MS;
  }
  function seekToTime(nextTime) {
    const element = audioRef.current;
    if (!element || !duration) return;
    const clampedTime = Math.max(0, Math.min(duration, nextTime));
    element.currentTime = clampedTime;
    setCurrentTime(clampedTime);
  }
  async function refreshAndResume() {
    if (!onRefresh || refreshing) return false;
    if (recoveredUrlRef.current === (audio.url ?? null)) return false;
    recoveredUrlRef.current = audio.url ?? null;
    pendingResumeRef.current = true;
    pendingResumeTimeRef.current = currentTime;
    try {
      await Promise.resolve(onRefresh());
      return true;
    } catch {
      recoveredUrlRef.current = null;
      pendingResumeRef.current = false;
      pendingResumeTimeRef.current = null;
      onPlaybackError?.();
      return false;
    }
  }
  function togglePlayback() {
    const element = audioRef.current;
    if (!element) return;
    if (element.paused) {
      if (refreshing) {
        pendingResumeRef.current = true;
        pendingResumeTimeRef.current = currentTime;
        return;
      }
      if (onRefresh && isUrlExpiringSoon()) {
        void refreshAndResume();
        return;
      }
      element.play().catch(() => {
        setPlaying(false);
        onPlaybackError?.();
      });
      return;
    }
    element.pause();
  }
  function seekTo(clientX) {
    const scrubber = scrubRef.current;
    if (!scrubber || !duration) return;
    const bounds = scrubber.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - bounds.left) / bounds.width));
    seekToTime(ratio * duration);
  }
  function handleScrubberKeyDown(event) {
    if (!duration) return;
    const step = Math.max(5, duration / 20);
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowDown":
        event.preventDefault();
        seekToTime(currentTime - step);
        break;
      case "ArrowRight":
      case "ArrowUp":
        event.preventDefault();
        seekToTime(currentTime + step);
        break;
      case "Home":
        event.preventDefault();
        seekToTime(0);
        break;
      case "End":
        event.preventDefault();
        seekToTime(duration);
        break;
    }
  }
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const expiresLabel = audio.expires_at ? new Date(audio.expires_at).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit"
  }) : null;
  if (!audio.url) return null;
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className, style: styles.root, children: [
    /* @__PURE__ */ jsxRuntime.jsx(
      "audio",
      {
        ref: audioRef,
        src: audio.url ?? void 0,
        preload: "metadata",
        onLoadedMetadata: (event) => {
          setDuration(event.currentTarget.duration || 0);
        },
        onTimeUpdate: (event) => {
          setCurrentTime(event.currentTarget.currentTime);
        },
        onPlay: () => setPlaying(true),
        onPause: () => setPlaying(false),
        onEnded: () => setPlaying(false),
        onError: () => {
          if (onRefresh) {
            void refreshAndResume().then((didRefresh) => {
              if (!didRefresh) onPlaybackError?.();
            });
            return;
          }
          onPlaybackError?.();
        }
      }
    ),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { style: styles.layout, children: [
      /* @__PURE__ */ jsxRuntime.jsx(
        "button",
        {
          type: "button",
          onClick: togglePlayback,
          "aria-label": playing ? "Pause narration" : "Play narration",
          style: styles.playButton,
          children: playing ? /* @__PURE__ */ jsxRuntime.jsxs("svg", { viewBox: "0 0 24 24", style: styles.playIcon, "aria-hidden": "true", children: [
            /* @__PURE__ */ jsxRuntime.jsx("rect", { x: "6", y: "5", width: "4", height: "14", rx: "1.2" }),
            /* @__PURE__ */ jsxRuntime.jsx("rect", { x: "14", y: "5", width: "4", height: "14", rx: "1.2" })
          ] }) : /* @__PURE__ */ jsxRuntime.jsx(
            "svg",
            {
              viewBox: "0 0 24 24",
              style: { ...styles.playIcon, ...styles.playIconOffset },
              "aria-hidden": "true",
              children: /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M7 5.2c0-1.02 1.12-1.65 2-.98l10.2 7.78a1.24 1.24 0 0 1 0 1.98L9 21.76c-.88.67-2-.04-2-1.08V5.2Z" })
            }
          )
        }
      ),
      /* @__PURE__ */ jsxRuntime.jsxs("div", { style: styles.content, children: [
        /* @__PURE__ */ jsxRuntime.jsxs("div", { style: styles.metaRow, children: [
          /* @__PURE__ */ jsxRuntime.jsx("span", { children: formatTime(currentTime / speed) }),
          /* @__PURE__ */ jsxRuntime.jsxs("div", { style: styles.metaRight, children: [
            /* @__PURE__ */ jsxRuntime.jsx("span", { style: styles.badge, children: narrationLabel }),
            /* @__PURE__ */ jsxRuntime.jsx("span", { children: formatTime(duration / speed) })
          ] })
        ] }),
        /* @__PURE__ */ jsxRuntime.jsx(
          "div",
          {
            ref: scrubRef,
            role: "slider",
            "aria-label": "Narration progress",
            "aria-valuemin": 0,
            "aria-valuemax": Math.max(1, Math.floor(duration)),
            "aria-valuenow": Math.floor(currentTime),
            "aria-valuetext": `${formatTime(currentTime / speed)} of ${formatTime(duration / speed)}`,
            tabIndex: 0,
            onClick: (event) => seekTo(event.clientX),
            onKeyDown: handleScrubberKeyDown,
            style: styles.scrubber,
            children: peaks.length > 0 ? /* @__PURE__ */ jsxRuntime.jsx(
              "svg",
              {
                viewBox: `0 0 ${peaks.length} 40`,
                preserveAspectRatio: "none",
                style: styles.waveform,
                children: peaks.map((peak, index) => {
                  const height = Math.max(2, Math.round(Math.abs(peak) * 34));
                  const y = (40 - height) / 2;
                  const filled = index / peaks.length < progress;
                  return /* @__PURE__ */ jsxRuntime.jsx(
                    "rect",
                    {
                      x: index,
                      y,
                      width: 0.82,
                      height,
                      rx: 0.4,
                      fill: filled ? "#155dfc" : "#90c5ff"
                    },
                    `${audio.id}-${index}`
                  );
                })
              }
            ) : /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
              /* @__PURE__ */ jsxRuntime.jsx("div", { style: styles.fallbackTrack }),
              /* @__PURE__ */ jsxRuntime.jsx("div", { style: { ...styles.fallbackProgress, width: `${progress * 100}%` } })
            ] })
          }
        ),
        /* @__PURE__ */ jsxRuntime.jsxs("div", { style: styles.chipsRow, children: [
          /* @__PURE__ */ jsxRuntime.jsxs("span", { style: styles.chipStrong, children: [
            "Provider: ",
            providerLabel
          ] }),
          duration > 0 && /* @__PURE__ */ jsxRuntime.jsxs("span", { style: styles.chipMuted, children: [
            "Length ",
            formatTime(duration / speed)
          ] }),
          expiresLabel && /* @__PURE__ */ jsxRuntime.jsxs("span", { style: styles.chipMuted, children: [
            "Expires ",
            expiresLabel
          ] })
        ] })
      ] }),
      /* @__PURE__ */ jsxRuntime.jsx("div", { style: styles.controls, children: /* @__PURE__ */ jsxRuntime.jsxs(
        "button",
        {
          type: "button",
          onClick: () => setSpeed((currentSpeed) => getNextSpeed(currentSpeed)),
          style: styles.secondaryButton,
          children: [
            speed,
            "\xD7"
          ]
        }
      ) })
    ] })
  ] });
}
function useMedia() {
  const { media: rawMedia, mediaPolicy: providerDefaultPolicy } = useScaleMule();
  const media = rawMedia;
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState(null);
  const upload = React.useCallback(
    async (file, options) => {
      setUploading(true);
      setError(null);
      const policy = options?.policy ?? providerDefaultPolicy ?? "safe_visible";
      try {
        const result = await media.upload(file, {
          visibility: options?.visibility,
          isPublic: options?.is_public,
          policy,
          filename: options?.filename,
          metadata: options?.metadata,
          signal: options?.signal,
          skipPhotoRegister: options?.skipPhotoRegister,
          onProgress: (event) => {
            if (typeof event.progress === "number") {
              options?.onProgress?.(event.progress);
            }
          }
        });
        if (result.error || !result.data) {
          throw result.error ?? { code: "upload_error", message: "Upload failed", status: 0 };
        }
        return {
          file_id: result.data.file_id,
          photo_id: result.data.photo_id,
          original_view_url: result.data.original_view_url,
          optimized_url_promise: result.data.optimized_url_promise,
          hls_url_promise: result.data.hls_url_promise,
          mime_type: result.data.mime_type,
          is_public: result.data.is_public,
          visibility: result.data.visibility,
          cdn_url: result.data.cdn_url
        };
      } catch (err) {
        const e = err;
        setError(e);
        throw e;
      } finally {
        setUploading(false);
      }
    },
    [media, providerDefaultPolicy]
  );
  const cancelUpload = React.useCallback(
    async (fileId) => {
      setError(null);
      try {
        const result = await media.delete(fileId);
        if (result.error) {
          if (result.error.status === 404) return;
          throw result.error;
        }
      } catch (err) {
        const e = err;
        setError(e);
        throw e;
      }
    },
    [media]
  );
  return { upload, cancelUpload, error, uploading };
}
function conversationChannel(kind, id) {
  switch (kind) {
    case "large_room":
      return `conversation:lr:${id}`;
    case "broadcast":
      return `conversation:bc:${id}`;
    case "support":
      return `conversation:support:${id}`;
    case "standard":
    default:
      return `conversation:${id}`;
  }
}
function useFileStatus(options) {
  const { storage, realtime } = useScaleMule();
  const {
    fileId,
    pollIntervalMs = null,
    disabled = false,
    conversationId = null,
    conversationKind = "standard"
  } = options;
  const [status, setStatus] = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);
  const requestSeqRef = React.useRef(0);
  const fetchStatus = React.useCallback(async () => {
    if (!fileId || disabled) return;
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const r = await storage.getFileStatus(fileId);
      if (seq !== requestSeqRef.current) return;
      if (r.error || !r.data) {
        setError(r.error);
        return;
      }
      setStatus(r.data);
    } catch (err) {
      if (seq !== requestSeqRef.current) return;
      setError(err);
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [storage, fileId, disabled]);
  React.useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);
  React.useEffect(() => {
    if (!pollIntervalMs || disabled || !fileId) return;
    const scan = status?.scan.status;
    if (scan === "threat" || scan === "quarantined" || scan === "error") return;
    const optimizePending = status?.optimize != null && status.optimize.status !== "done";
    const transcodePending = status?.transcode != null && status.transcode.status !== "done";
    const pipelinePending = optimizePending || transcodePending;
    const isSettled = scan === "clean" && !pipelinePending;
    if (isSettled) return;
    const id = setInterval(() => {
      void fetchStatus();
    }, pollIntervalMs);
    return () => clearInterval(id);
  }, [
    pollIntervalMs,
    disabled,
    fileId,
    status?.scan.status,
    status?.optimize,
    status?.transcode,
    fetchStatus
  ]);
  React.useEffect(() => {
    if (!conversationId || !fileId || disabled) return;
    const channel = conversationChannel(conversationKind, conversationId);
    const unsub = realtime.subscribe(channel, (data) => {
      if (typeof data !== "object" || data === null) return;
      const payload = data;
      const wrapped = "data" in payload && typeof payload.data === "object" && payload.data !== null ? payload.data : payload;
      const evt = typeof payload.event === "string" ? payload.event : void 0;
      if (evt && evt !== "file_status_changed") return;
      if (wrapped.file_id !== fileId) return;
      void fetchStatus();
    });
    return unsub;
  }, [realtime, conversationId, conversationKind, fileId, disabled, fetchStatus]);
  const isReady = status?.scan.status === "clean";
  return { status, loading, error, isReady, refresh: fetchStatus };
}
function ScaleMuleMedia(props) {
  const {
    fileId,
    mimeType,
    blobPreview,
    width,
    height,
    className,
    style,
    alt,
    pollIntervalMs,
    conversationId = null,
    conversationKind,
    renderPlaceholder,
    renderBlocked,
    renderOverride
  } = props;
  const effectivePollIntervalMs = pollIntervalMs !== void 0 ? pollIntervalMs : conversationId ? null : 2e3;
  const { gatewayUrl } = useScaleMule();
  const { status, isReady } = useFileStatus({
    fileId,
    pollIntervalMs: effectivePollIntervalMs,
    conversationId,
    conversationKind
  });
  const absoluteUrl = React__namespace.useCallback(
    (url) => {
      if (!url) return null;
      if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("blob:") || url.startsWith("data:")) {
        return url;
      }
      if (!gatewayUrl) return url;
      const base = gatewayUrl.endsWith("/") ? gatewayUrl.slice(0, -1) : gatewayUrl;
      const path = url.startsWith("/") ? url : `/${url}`;
      return `${base}${path}`;
    },
    [gatewayUrl]
  );
  const isImage = mimeType.startsWith("image/");
  const isVideo = mimeType.startsWith("video/");
  const isAudio = mimeType.startsWith("audio/");
  const src = React.useMemo(() => {
    const scan = status?.scan.status;
    if (scan === "threat" || scan === "quarantined") return null;
    if (!status) {
      return blobPreview ?? null;
    }
    if (isImage && status.urls.optimized) return absoluteUrl(status.urls.optimized);
    if (isVideo && status.urls.hls) return absoluteUrl(status.urls.hls);
    if (status.urls.original) return absoluteUrl(status.urls.original);
    return blobPreview ?? null;
  }, [status, isImage, isVideo, blobPreview, absoluteUrl]);
  const renderState = React.useMemo(() => {
    const scan = status?.scan.status;
    if (scan === "threat" || scan === "quarantined") return "blocked";
    if (status?.urls.original) return "ready";
    if (isReady) return "ready";
    if (blobPreview) return "preview";
    return "pending";
  }, [status?.scan.status, status?.urls.original, isReady, blobPreview]);
  const videoRef = React__namespace.useRef(null);
  React.useEffect(() => {
    if (!isVideo) return;
    if (!src) return;
    if (!src.endsWith(".m3u8")) return;
    const el = videoRef.current;
    if (!el) return;
    if (el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = src;
      return;
    }
    let cancelled = false;
    let hls = null;
    void (async () => {
      try {
        const moduleName = "hls.js";
        const mod = await import(
          /* @vite-ignore */
          /* webpackIgnore: true */
          moduleName
        ).catch(
          () => null
        );
        if (cancelled || !mod) return;
        const Hls = mod.default ?? mod;
        if (Hls.isSupported()) {
          hls = new Hls();
          hls.loadSource(src);
          hls.attachMedia(el);
        } else {
          el.src = src;
        }
      } catch {
      }
    })();
    return () => {
      cancelled = true;
      if (hls) hls.destroy();
    };
  }, [isVideo, src]);
  if (renderState === "blocked") {
    return /* @__PURE__ */ jsxRuntime.jsx(jsxRuntime.Fragment, { children: renderBlocked ? renderBlocked() : /* @__PURE__ */ jsxRuntime.jsx(
      "div",
      {
        role: "alert",
        className,
        style: { padding: 12, color: "#a00", ...style },
        children: "This file was blocked."
      }
    ) });
  }
  if (renderOverride) {
    return /* @__PURE__ */ jsxRuntime.jsx(jsxRuntime.Fragment, { children: renderOverride({ src, state: renderState }) });
  }
  if (renderState === "pending" && !src) {
    return /* @__PURE__ */ jsxRuntime.jsx(jsxRuntime.Fragment, { children: renderPlaceholder ? renderPlaceholder() : /* @__PURE__ */ jsxRuntime.jsx(
      "div",
      {
        role: "status",
        "aria-busy": true,
        className,
        style: { padding: 12, color: "#666", ...style },
        children: "Loading\u2026"
      }
    ) });
  }
  if (isImage) {
    const finalSrc = src && status?.urls.optimized && (width || height) ? appendQuery(src, {
      width: width ? String(width) : void 0,
      height: height ? String(height) : void 0,
      fit: "cover"
    }) : src;
    return /* @__PURE__ */ jsxRuntime.jsx(
      "img",
      {
        src: finalSrc ?? void 0,
        alt: alt ?? "",
        width,
        height,
        className,
        style
      }
    );
  }
  if (isVideo) {
    return /* @__PURE__ */ jsxRuntime.jsx(
      "video",
      {
        ref: videoRef,
        src: src && !src.endsWith(".m3u8") ? src : void 0,
        controls: true,
        playsInline: true,
        preload: "metadata",
        className,
        style,
        "aria-label": alt,
        width,
        height
      }
    );
  }
  if (isAudio) {
    return /* @__PURE__ */ jsxRuntime.jsx(
      "audio",
      {
        src: src ?? void 0,
        controls: true,
        preload: "metadata",
        className,
        style,
        "aria-label": alt
      }
    );
  }
  return /* @__PURE__ */ jsxRuntime.jsx(
    "a",
    {
      href: src ?? "#",
      target: "_blank",
      rel: "noopener noreferrer",
      className,
      style,
      children: alt ?? "Download file"
    }
  );
}
function appendQuery(url, params) {
  const filtered = Object.entries(params).filter(([, v]) => v != null && v !== "");
  if (filtered.length === 0) return url;
  const sep = url.includes("?") ? "&" : "?";
  const qs = new URLSearchParams(filtered).toString();
  return url + sep + qs;
}

// src/hooks/useMoney.ts
var useMoney = useMoneyClient;
function useUser() {
  const { client, user, setUser, authProxyUrl } = useScaleMule();
  const [loading, setLoading] = React.useState(false);
  const [localError, setLocalError] = React.useState(null);
  const update = React.useCallback(
    async (data) => {
      setLocalError(null);
      setLoading(true);
      try {
        const profileData = await client.patch("/v1/auth/profile", data);
        setUser(profileData);
        return profileData;
      } finally {
        setLoading(false);
      }
    },
    [client, setUser]
  );
  const changePassword = React.useCallback(
    async (currentPassword, newPassword) => {
      setLocalError(null);
      setLoading(true);
      try {
        const body = {
          current_password: currentPassword,
          new_password: newPassword
        };
        if (authProxyUrl) {
          const result = await proxyFetch(authProxyUrl, "change-password", { body });
          if (!result.success) throw result.error || new Error("Could not confirm the change.");
        } else {
          await client.post("/v1/auth/password/change", body);
        }
      } finally {
        setLoading(false);
      }
    },
    [client, authProxyUrl]
  );
  const changeEmail = React.useCallback(
    async (newEmail, password) => {
      setLocalError(null);
      setLoading(true);
      try {
        const body = {
          new_email: newEmail,
          password
        };
        if (authProxyUrl) {
          const result = await proxyFetch(authProxyUrl, "change-email", { body });
          if (!result.success) throw result.error || new Error("Could not confirm the change.");
        } else {
          await client.post("/v1/auth/email/change", body);
        }
      } finally {
        setLoading(false);
      }
    },
    [client, authProxyUrl]
  );
  const deleteAccount = React.useCallback(
    async (password) => {
      setLocalError(null);
      setLoading(true);
      try {
        await client.post("/v1/auth/delete-account", {
          password
        });
        await client.clearSession();
        setUser(null);
      } finally {
        setLoading(false);
      }
    },
    [client, setUser]
  );
  const prepareDataExport = React.useCallback(async () => {
    if (!authProxyUrl) throw new Error("Account export requires the server auth routes.");
    const result = await proxyFetch(authProxyUrl, "export-data/start");
    if (!result.success) throw result.error || new Error("Unable to prepare account export.");
  }, [authProxyUrl]);
  const exportData = React.useCallback(async () => {
    if (!authProxyUrl) throw new Error("Account export requires the server auth routes.");
    setLocalError(null);
    setLoading(true);
    try {
      const result = await proxyFetch(authProxyUrl, "export-data");
      if (!result.success || !result.data) throw result.error || new Error("Unable to export account data.");
      const download_url = URL.createObjectURL(new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" }));
      setTimeout(() => URL.revokeObjectURL(download_url), 6e4);
      return { download_url };
    } finally {
      setLoading(false);
    }
  }, [authProxyUrl]);
  return React.useMemo(
    () => ({
      profile: user,
      loading,
      error: localError,
      update,
      changePassword,
      changeEmail,
      deleteAccount,
      prepareDataExport,
      exportData
    }),
    [user, loading, localError, update, changePassword, changeEmail, deleteAccount, prepareDataExport, exportData]
  );
}
function useRealtime(options) {
  const { realtime } = useScaleMule();
  const [status, setStatus] = React.useState("disconnected");
  const [lastMessage, setLastMessage] = React.useState(null);
  const manualUnsubscribesRef = React.useRef([]);
  const autoUnsubscribesRef = React.useRef([]);
  const onMessageRef = React.useRef(void 0);
  const channelSignature = (options?.channels ?? []).join("");
  React.useEffect(() => {
    onMessageRef.current = options?.onMessage;
  }, [options?.onMessage]);
  const disconnect = React.useCallback(() => {
    realtime.disconnect();
  }, [realtime]);
  const subscribe = React.useCallback(
    (channel, callback) => {
      const unsub = realtime.subscribe(channel, (data) => {
        setLastMessage({ channel, data });
        callback?.(data);
        onMessageRef.current?.(channel, data);
      });
      manualUnsubscribesRef.current.push(unsub);
      return () => {
        manualUnsubscribesRef.current = manualUnsubscribesRef.current.filter((fn) => fn !== unsub);
        unsub();
      };
    },
    [realtime]
  );
  const publish = React.useCallback(
    (channel, data) => {
      realtime.publish(channel, data);
    },
    [realtime]
  );
  React.useEffect(() => {
    const unsub = realtime.onStatusChange((newStatus) => {
      setStatus(newStatus);
    });
    return unsub;
  }, [realtime]);
  React.useEffect(() => {
    for (const unsub of autoUnsubscribesRef.current) {
      unsub();
    }
    autoUnsubscribesRef.current = [];
    for (const channel of options?.channels ?? []) {
      const unsub = realtime.subscribe(channel, (data) => {
        setLastMessage({ channel, data });
        onMessageRef.current?.(channel, data);
      });
      autoUnsubscribesRef.current.push(unsub);
    }
    return () => {
      for (const unsub of autoUnsubscribesRef.current) {
        unsub();
      }
      autoUnsubscribesRef.current = [];
    };
  }, [realtime, channelSignature]);
  React.useEffect(() => {
    return () => {
      for (const unsub of manualUnsubscribesRef.current) {
        unsub();
      }
      manualUnsubscribesRef.current = [];
      for (const unsub of autoUnsubscribesRef.current) {
        unsub();
      }
      autoUnsubscribesRef.current = [];
    };
  }, []);
  return { status, lastMessage, disconnect, subscribe, publish };
}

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

// src/hooks/event-dedup.ts
var DEFAULT_EVENT_DEDUP_MS = 300;
var DEDUP_MAP_MAX = 200;
var _eventLastFired = typeof window !== "undefined" ? /* @__PURE__ */ new Map() : null;
function dedupKey(eventName, properties) {
  if (!properties) return eventName;
  const keys = Object.keys(properties);
  if (keys.length === 0) return eventName;
  let parts = eventName;
  for (let i = 0, len = keys.length; i < len; i++) {
    const k = keys[i];
    const v = properties[k];
    if (v === null || v === void 0) {
      parts += `|${k}=`;
    } else if (typeof v === "object") {
      parts += `|${k}=[obj]`;
    } else {
      parts += `|${k}=${String(v)}`;
    }
  }
  return parts;
}
function shouldDedup(eventName, cooldownMs, properties) {
  if (!_eventLastFired || cooldownMs <= 0) return false;
  const now = Date.now();
  const key = dedupKey(eventName, properties);
  const last = _eventLastFired.get(key);
  if (last !== void 0 && now - last < cooldownMs) return true;
  if (_eventLastFired.size >= DEDUP_MAP_MAX) {
    const oldest = _eventLastFired.keys().next().value;
    if (oldest !== void 0) _eventLastFired.delete(oldest);
  }
  _eventLastFired.set(key, now);
  return false;
}

// src/hooks/useAnalytics.ts
function generateUUID() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : r & 3 | 8;
    return v.toString(16);
  });
}
var SESSION_START_KEY = "sm_session_start";
var SESSION_REFERRER_KEY = "sm_session_referrer";
function getStorageItem(storage, key) {
  if (!storage) return null;
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}
function setStorageItem(storage, key, value) {
  if (!storage) return;
  try {
    storage.setItem(key, value);
  } catch {
  }
}
function getOrCreateSessionId(sessionStorageKey) {
  if (typeof window === "undefined") {
    return {
      sessionId: null,
      sessionStart: Date.now()
    };
  }
  const storage = typeof sessionStorage !== "undefined" ? sessionStorage : void 0;
  let sessionId = getStorageItem(storage, sessionStorageKey);
  let sessionStartStr = getStorageItem(storage, SESSION_START_KEY);
  let sessionStart;
  if (!sessionId || !sessionStartStr) {
    sessionId = generateUUID();
    sessionStart = Date.now();
    setStorageItem(storage, sessionStorageKey, sessionId);
    setStorageItem(storage, SESSION_START_KEY, sessionStart.toString());
  } else {
    sessionStart = parseInt(sessionStartStr, 10);
  }
  return { sessionId, sessionStart };
}
function parseUtmParams() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const utm = {};
  const source = params.get("utm_source");
  const medium = params.get("utm_medium");
  const campaign = params.get("utm_campaign");
  const term = params.get("utm_term");
  const content = params.get("utm_content");
  const adgroup = params.get("utm_adgroup");
  if (source) utm.utm_source = source;
  if (medium) utm.utm_medium = medium;
  if (campaign) utm.utm_campaign = campaign;
  if (term) utm.utm_term = term;
  if (content) utm.utm_content = content;
  if (adgroup) utm.utm_adgroup = adgroup;
  const gclid = params.get("gclid");
  const gbraid = params.get("gbraid");
  const wbraid = params.get("wbraid");
  const fbclid = params.get("fbclid");
  if (gclid) utm.gclid = gclid;
  if (gbraid) utm.gbraid = gbraid;
  if (wbraid) utm.wbraid = wbraid;
  if (fbclid) utm.fbclid = fbclid;
  const gadFields = ["gad_source", "gad_campaignid", "gad_adgroupid", "gad_network", "gad_matchtype", "gad_device", "gad_placement"];
  for (const field of gadFields) {
    const val = params.get(field);
    if (val) utm[field] = val;
  }
  if (!utm.utm_source && (gclid || utm.gad_source || wbraid || gbraid)) {
    utm.utm_source = "google";
    utm.utm_medium = utm.utm_medium || "cpc";
    if (utm.gad_campaignid && !utm.utm_campaign) {
      utm.utm_campaign = utm.gad_campaignid;
    }
  }
  if (!utm.utm_source && fbclid) {
    utm.utm_source = "facebook";
    utm.utm_medium = utm.utm_medium || "cpc";
  }
  return Object.keys(utm).length > 0 ? utm : null;
}
function detectDeviceInfo() {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return {};
  }
  const ua = navigator.userAgent;
  const info = {};
  if (/Mobile|Android|iPhone|iPad|iPod/i.test(ua)) {
    if (/iPad|Tablet/i.test(ua)) {
      info.device_type = "tablet";
    } else {
      info.device_type = "mobile";
    }
  } else {
    info.device_type = "desktop";
  }
  if (/Windows/i.test(ua)) {
    info.os = "Windows";
    const match = ua.match(/Windows NT (\d+\.\d+)/);
    if (match) info.os_version = match[1];
  } else if (/Mac OS X/i.test(ua)) {
    info.os = "macOS";
    const match = ua.match(/Mac OS X (\d+[._]\d+[._]?\d*)/);
    if (match) info.os_version = match[1].replace(/_/g, ".");
  } else if (/Android/i.test(ua)) {
    info.os = "Android";
    const match = ua.match(/Android (\d+(?:\.\d+)*)/);
    if (match) info.os_version = match[1];
  } else if (/iOS|iPhone|iPad|iPod/i.test(ua)) {
    info.os = "iOS";
    const match = ua.match(/OS (\d+[._]\d+[._]?\d*)/);
    if (match) info.os_version = match[1].replace(/_/g, ".");
  } else if (/Linux/i.test(ua)) {
    info.os = "Linux";
  }
  if (/Chrome/i.test(ua) && !/Chromium|Edg/i.test(ua)) {
    info.browser = "Chrome";
    const match = ua.match(/Chrome\/(\d+(?:\.\d+)*)/);
    if (match) info.browser_version = match[1];
  } else if (/Safari/i.test(ua) && !/Chrome|Chromium/i.test(ua)) {
    info.browser = "Safari";
    const match = ua.match(/Version\/(\d+(?:\.\d+)*)/);
    if (match) info.browser_version = match[1];
  } else if (/Firefox/i.test(ua)) {
    info.browser = "Firefox";
    const match = ua.match(/Firefox\/(\d+(?:\.\d+)*)/);
    if (match) info.browser_version = match[1];
  } else if (/Edg/i.test(ua)) {
    info.browser = "Edge";
    const match = ua.match(/Edg\/(\d+(?:\.\d+)*)/);
    if (match) info.browser_version = match[1];
  }
  if (typeof screen !== "undefined") {
    info.screen_resolution = `${screen.width}x${screen.height}`;
  }
  if (typeof window !== "undefined") {
    info.viewport_size = `${window.innerWidth}x${window.innerHeight}`;
  }
  return info;
}
function useAnalytics(options = {}) {
  const {
    autoTrackPageViews = false,
    // Let users control this
    autoCaptureUtmParams,
    autoCapturUtmParams,
    autoGenerateSessionId = true,
    sessionStorageKey = "sm_session_id",
    // anonymousStorageKey is intentionally ignored — see UseAnalyticsOptions.
    // Anonymous ID now lives on the ScaleMule client under the canonical
    // `scalemule_anonymous_id` key (PR consolidating the contract). Reading
    // an override here would re-fragment a visitor's identity between
    // analytics events and auth request headers.
    useV2 = true,
    eventDedupMs = DEFAULT_EVENT_DEDUP_MS
  } = options;
  const shouldAutoCaptureUtmParams = autoCaptureUtmParams ?? autoCapturUtmParams ?? true;
  const { client, user, analyticsProxyUrl, publishableKey, apiKey, gatewayUrl, experiments } = useScaleMule();
  const proxyModeMisconfigWarnedRef = React.useRef(false);
  React.useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    if (proxyModeMisconfigWarnedRef.current) return;
    if (apiKey === "proxy-mode" && !analyticsProxyUrl && !publishableKey) {
      proxyModeMisconfigWarnedRef.current = true;
      console.warn(
        '[ScaleMule] useAnalytics: apiKey="proxy-mode" but neither `analyticsProxyUrl` nor `publishableKey` is configured. Every trackEvent / trackPageView will silently 401 against the gateway. Add an analytics proxy route (createAnalyticsRoutes({ simpleProxy: true })) and pass `analyticsProxyUrl` to <ScaleMuleProvider>. See @scalemule/nextjs README \u2192 Proxy Mode.'
      );
    }
  }, [apiKey, analyticsProxyUrl, publishableKey]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [utmParams, setUtmParams] = React.useState(null);
  const sessionIdRef = React.useRef(null);
  const anonymousIdRef = React.useRef(null);
  const sessionStartRef = React.useRef(Date.now());
  const originalReferrerRef = React.useRef(null);
  const idsReadyRef = React.useRef(false);
  const [sessionId, setSessionId] = React.useState(null);
  const [anonymousId, setAnonymousId] = React.useState(null);
  const initialized = React.useRef(false);
  const landingPage = React.useRef(null);
  const eventQueue = React.useRef([]);
  React.useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (!autoGenerateSessionId) {
      idsReadyRef.current = true;
      return;
    }
    const ids = getOrCreateSessionId(sessionStorageKey);
    sessionIdRef.current = ids.sessionId;
    sessionStartRef.current = ids.sessionStart;
    setSessionId(ids.sessionId);
    let cancelled = false;
    const flushQueuedEvents = () => {
      if (eventQueue.current.length === 0) return;
      const queue = eventQueue.current;
      eventQueue.current = [];
      setTimeout(() => {
        for (const event of queue) {
          sendEventRef.current?.(event);
        }
      }, 0);
    };
    client.ensureAnonymousId().then((anonId) => {
      if (cancelled) return;
      anonymousIdRef.current = anonId;
      setAnonymousId(anonId);
      idsReadyRef.current = true;
      flushQueuedEvents();
    }).catch(() => {
      if (cancelled) return;
      idsReadyRef.current = true;
      flushQueuedEvents();
    });
    return () => {
      cancelled = true;
    };
  }, [autoGenerateSessionId, sessionStorageKey, client]);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (shouldAutoCaptureUtmParams) {
      const utm = parseUtmParams();
      if (utm) setUtmParams(utm);
    }
    if (!landingPage.current) {
      landingPage.current = withoutAuthSecrets(window.location.href) || null;
    }
    const storage = typeof sessionStorage !== "undefined" ? sessionStorage : void 0;
    const storedReferrer = getStorageItem(storage, SESSION_REFERRER_KEY);
    if (storedReferrer) {
      originalReferrerRef.current = withoutAuthSecrets(storedReferrer) || null;
      setStorageItem(storage, SESSION_REFERRER_KEY, originalReferrerRef.current || "");
    } else if (document.referrer) {
      try {
        const referrerUrl = new URL(document.referrer);
        const currentUrl = new URL(window.location.href);
        if (referrerUrl.hostname !== currentUrl.hostname) {
          originalReferrerRef.current = withoutAuthSecrets(document.referrer) || null;
          setStorageItem(storage, SESSION_REFERRER_KEY, withoutAuthSecrets(document.referrer) || "");
        }
      } catch {
      }
    }
  }, [shouldAutoCaptureUtmParams]);
  const sendEventRef = React.useRef(null);
  const getDeviceInfo = React.useCallback(() => {
    return detectDeviceInfo();
  }, []);
  const buildFullEvent = React.useCallback(
    (event) => {
      const device = getDeviceInfo();
      const fullEvent = {
        event_name: event.event_name,
        event_category: event.event_category,
        // Experiment assignments ride on every event so the analytics experiment report can attribute it
        properties: withExperiments(event.properties, experiments),
        // Use refs for IDs - they're always current, and this keeps the callback stable
        session_id: event.session_id || sessionIdRef.current,
        anonymous_id: event.anonymous_id || anonymousIdRef.current,
        user_id: event.user_id || user?.id,
        client_timestamp: event.client_timestamp || (/* @__PURE__ */ new Date()).toISOString(),
        // Device info
        device_type: device.device_type,
        device_brand: device.device_brand,
        device_model: device.device_model,
        os: device.os,
        os_version: device.os_version,
        browser: device.browser,
        browser_version: device.browser_version,
        screen_resolution: device.screen_resolution,
        viewport_size: device.viewport_size,
        // UTM params
        ...utmParams || {},
        // Landing page (first page visited)
        landing_page: landingPage.current,
        // Session duration in seconds
        session_duration_seconds: Math.floor((Date.now() - sessionStartRef.current) / 1e3)
      };
      if (typeof window !== "undefined") {
        fullEvent.page_url = withoutAuthSecrets(window.location.href);
        fullEvent.page_title = document.title;
        fullEvent.referrer = originalReferrerRef.current || void 0;
        fullEvent.document_referrer = withoutAuthSecrets(document.referrer) || void 0;
      }
      return fullEvent;
    },
    // Note: sessionId/anonymousId removed - we use refs to keep this stable
    [user, utmParams, getDeviceInfo, experiments]
  );
  const sendEvent = React.useCallback(
    async (event) => {
      const fullEvent = buildFullEvent(event);
      const payload = JSON.stringify(fullEvent);
      if (analyticsProxyUrl) {
        const sent = typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" && navigator.sendBeacon(
          analyticsProxyUrl,
          new Blob([payload], { type: "application/json" })
        );
        if (!sent) {
          fetch(analyticsProxyUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: payload,
            keepalive: true
          }).catch((err) => {
            console.debug("[ScaleMule Analytics] Proxy tracking failed:", err);
          });
        }
        return { tracked: 1, session_id: sessionIdRef.current || void 0 };
      }
      if (publishableKey && gatewayUrl) {
        const endpoint3 = useV2 ? "/v1/analytics/v2/events" : "/v1/analytics/events";
        fetch(`${gatewayUrl}${endpoint3}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": publishableKey
          },
          body: payload,
          keepalive: true
        }).catch((err) => {
          console.debug("[ScaleMule Analytics] Direct tracking failed:", err);
        });
        return { tracked: 1, session_id: sessionIdRef.current || void 0 };
      }
      const endpoint2 = useV2 ? "/v1/analytics/v2/events" : "/v1/analytics/events";
      return await client.post(endpoint2, fullEvent);
    },
    // Note: sessionId removed - we use ref to keep this stable
    [client, buildFullEvent, useV2, analyticsProxyUrl, publishableKey, gatewayUrl]
  );
  sendEventRef.current = sendEvent;
  const trackEvent = React.useCallback(
    async (event) => {
      if (shouldDedup(event.event_name, eventDedupMs, event.properties)) {
        return { tracked: 0, session_id: sessionIdRef.current || void 0 };
      }
      setError(null);
      setLoading(true);
      try {
        if (!idsReadyRef.current) {
          eventQueue.current.push(event);
          setLoading(false);
          return { tracked: 0, session_id: void 0 };
        }
        return await sendEvent(event);
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          setError(err);
        }
        throw err;
      } finally {
        setLoading(false);
      }
    },
    // Note: idsReady removed - we use ref to keep callback stable
    [sendEvent, eventDedupMs]
  );
  const trackPageView = React.useCallback(
    async (data) => {
      const pageEvent = {
        event_name: "page_viewed",
        event_category: "navigation",
        properties: {
          ...data?.properties || {},
          page_url: withoutAuthSecrets(data?.page_url || (typeof window !== "undefined" ? window.location.href : void 0)),
          page_title: data?.page_title || (typeof document !== "undefined" ? document.title : void 0),
          referrer: withoutAuthSecrets(data?.referrer || originalReferrerRef.current || void 0)
        }
      };
      return trackEvent(pageEvent);
    },
    [trackEvent]
  );
  const trackBatch = React.useCallback(
    async (events) => {
      setError(null);
      setLoading(true);
      try {
        const fullEvents = events.map((event) => buildFullEvent(event));
        if (analyticsProxyUrl) {
          for (const event of fullEvents) {
            const payload = JSON.stringify(event);
            const sent = typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function" && navigator.sendBeacon(
              analyticsProxyUrl,
              new Blob([payload], { type: "application/json" })
            );
            if (!sent) {
              fetch(analyticsProxyUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: payload,
                keepalive: true
              }).catch((err) => {
                console.debug("[ScaleMule Analytics] Proxy batch tracking failed:", err);
              });
            }
          }
          setLoading(false);
          return { tracked: events.length, session_id: sessionIdRef.current || void 0 };
        }
        if (publishableKey && gatewayUrl) {
          const endpoint3 = useV2 ? "/v1/analytics/v2/events/batch" : "/v1/analytics/events/batch";
          fetch(`${gatewayUrl}${endpoint3}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-api-key": publishableKey
            },
            body: JSON.stringify({ events: fullEvents }),
            keepalive: true
          }).catch((err) => {
            console.debug("[ScaleMule Analytics] Direct batch tracking failed:", err);
          });
          setLoading(false);
          return { tracked: events.length, session_id: sessionIdRef.current || void 0 };
        }
        const endpoint2 = useV2 ? "/v1/analytics/v2/events/batch" : "/v1/analytics/events/batch";
        return await client.post(endpoint2, {
          events: fullEvents
        });
      } finally {
        setLoading(false);
      }
    },
    // Note: sessionId removed - we use ref to keep callback stable
    [client, buildFullEvent, useV2, analyticsProxyUrl, publishableKey, gatewayUrl]
  );
  const identify = React.useCallback(
    async (userId, traits) => {
      await trackEvent({
        event_name: "user_identified",
        event_category: "identity",
        user_id: userId,
        properties: {
          ...traits || {},
          previous_anonymous_id: anonymousIdRef.current
        }
      });
    },
    // Note: anonymousId removed - we use ref
    [trackEvent]
  );
  const reset = React.useCallback(() => {
    const newSessionId = generateUUID();
    const newSessionStart = Date.now();
    sessionIdRef.current = newSessionId;
    sessionStartRef.current = newSessionStart;
    setSessionId(newSessionId);
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(sessionStorageKey, newSessionId);
      sessionStorage.setItem(SESSION_START_KEY, newSessionStart.toString());
      sessionStorage.removeItem(SESSION_REFERRER_KEY);
    }
    originalReferrerRef.current = null;
    setUtmParams(null);
  }, [sessionStorageKey]);
  const setUtmParamsManual = React.useCallback((params) => {
    setUtmParams(params);
  }, []);
  return React.useMemo(
    () => ({
      loading,
      error,
      sessionId,
      anonymousId,
      utmParams,
      trackEvent,
      trackPageView,
      trackBatch,
      identify,
      reset,
      setUtmParams: setUtmParamsManual,
      getDeviceInfo
    }),
    [
      loading,
      error,
      sessionId,
      anonymousId,
      utmParams,
      trackEvent,
      trackPageView,
      trackBatch,
      identify,
      reset,
      setUtmParamsManual,
      getDeviceInfo
    ]
  );
}
function toApiError(error) {
  if (error instanceof ScaleMuleApiError) {
    return {
      code: error.code,
      message: error.message,
      field: error.field
    };
  }
  return {
    code: "UNKNOWN",
    message: error instanceof Error ? error.message : "Failed to load feature flags"
  };
}
function useFeatureFlags(options = {}) {
  const smContext = useScaleMule();
  const {
    environment = smContext.environment ?? "prod",
    context = {},
    keys,
    enabled = true
  } = options;
  const { client, publishableKey, gatewayUrl, bootstrapFlags } = smContext;
  const warnedRef = React.useRef(false);
  React.useEffect(() => {
    if (!warnedRef.current && (!keys || keys.length === 0)) {
      warnedRef.current = true;
      console.warn(
        'useFeatureFlags: "keys" option should be provided. Calling /evaluate/all without explicit keys is deprecated and will be blocked in a future release. Pass keys: ["flag1", "flag2"].'
      );
    }
  }, [keys]);
  const initialFlags = React.useMemo(() => {
    if (!bootstrapFlags) return {};
    const result = {};
    for (const [key, value] of Object.entries(bootstrapFlags)) {
      if (value && typeof value === "object" && "flag_key" in value) {
        result[key] = value;
      }
    }
    return result;
  }, [bootstrapFlags]);
  const hasBootstrap = Object.keys(initialFlags).length > 0;
  const [flags, setFlags] = React.useState(initialFlags);
  const [loading, setLoading] = React.useState(enabled && !hasBootstrap);
  const [error, setError] = React.useState(null);
  const contextRef = React.useRef(context);
  const keysRef = React.useRef(keys);
  const keysKey = React.useMemo(() => keys && keys.length > 0 ? [...keys].sort().join("|") : "", [keys]);
  React.useEffect(() => {
    contextRef.current = context;
  }, [context]);
  React.useEffect(() => {
    keysRef.current = keys;
  }, [keys]);
  const refresh = React.useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const currentKeys = keysRef.current;
      const payload = currentKeys && currentKeys.length > 0 ? { flag_keys: currentKeys, environment, context: contextRef.current } : { environment, context: contextRef.current };
      const endpoint2 = currentKeys && currentKeys.length > 0 ? "/v1/flags/evaluate/batch" : "/v1/flags/evaluate/all";
      let result;
      if (publishableKey && gatewayUrl) {
        const response = await fetch(`${gatewayUrl}${endpoint2}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": publishableKey
          },
          body: JSON.stringify(payload)
        });
        if (!response.ok) {
          throw new Error(`Flag evaluation failed: ${response.status}`);
        }
        const json = await response.json();
        result = json.data || json || {};
      } else {
        result = await client.post(endpoint2, payload);
      }
      setFlags(result || {});
      setError(null);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setLoading(false);
    }
  }, [client, enabled, environment, keysKey, publishableKey, gatewayUrl]);
  const bootstrapCoversKeys = React.useMemo(() => {
    if (!hasBootstrap || !keys || keys.length === 0) return false;
    if (!keys.every((k) => k in initialFlags)) return false;
    if (environment !== (smContext.environment ?? "prod")) return false;
    const contextKeys = Object.keys(context).filter((k) => k !== "ip_address");
    if (contextKeys.length > 0) return false;
    return true;
  }, [hasBootstrap, keys, initialFlags, environment, smContext.environment, context]);
  React.useEffect(() => {
    if (!bootstrapCoversKeys) {
      void refresh();
    }
  }, [refresh, bootstrapCoversKeys]);
  const isEnabled = React.useCallback(
    (flagKey, fallback = false) => {
      const evaluation = flags[flagKey];
      if (!evaluation) return fallback;
      return typeof evaluation.value === "boolean" ? evaluation.value : fallback;
    },
    [flags]
  );
  const getFlag = React.useCallback(
    (flagKey, fallback) => {
      const evaluation = flags[flagKey];
      if (!evaluation) return fallback;
      return evaluation.value ?? fallback;
    },
    [flags]
  );
  return {
    flags,
    loading,
    error,
    refresh,
    isEnabled,
    getFlag
  };
}
function useExperiment(flagKey, options = {}) {
  const { environment, context, fallback = null, enabled = true, trackExposure = true } = options;
  const { client, registerExperiment, experiments } = useScaleMule();
  const { trackEvent } = useAnalytics();
  const anonymousId = client.getAnonymousId();
  const evaluationContext = React.useMemo(
    () => ({ session_id: anonymousId, ...context ?? {} }),
    // The anonymous id is stable for the visitor; the caller's context is merged by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [anonymousId, JSON.stringify(context ?? {})]
  );
  const { flags, loading, error, refresh } = useFeatureFlags({ keys: [flagKey], environment, context: evaluationContext, enabled });
  const evaluation = flags[flagKey] ?? null;
  const variant = loading && !evaluation ? sdk.isVariantKey(fallback) ? fallback : null : sdk.experimentVariant(evaluation) ?? (sdk.isVariantKey(fallback) ? fallback : null);
  React.useEffect(() => {
    if (!enabled || loading) return;
    const assigned = sdk.experimentVariant(evaluation);
    if (experiments[flagKey] !== (assigned ?? void 0)) registerExperiment(flagKey, assigned);
  }, [enabled, loading, evaluation, flagKey, registerExperiment, experiments]);
  const exposedRef = React.useRef(null);
  React.useEffect(() => {
    if (!enabled || !trackExposure || loading) return;
    const assigned = sdk.experimentVariant(evaluation);
    if (!assigned || exposedRef.current === assigned) return;
    const key = sdk.exposureStorageKey(flagKey);
    let already = false;
    try {
      already = typeof sessionStorage !== "undefined" && sessionStorage.getItem(key) === assigned;
    } catch {
    }
    exposedRef.current = assigned;
    if (already) return;
    try {
      sessionStorage.setItem(key, assigned);
    } catch {
    }
    void trackEvent(sdk.exposureEvent(flagKey, assigned)).catch(() => {
    });
  }, [enabled, trackExposure, loading, evaluation, flagKey, trackEvent]);
  return { variant, loading, error, evaluation, refresh };
}
function getCsrfToken() {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(/(?:^|;\s*)sm_csrf=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}
function usePushNotifications(options = {}) {
  const { serviceWorkerUrl = "/sw.js", pushProxyUrl = "/api/push", registrationSource, onNotification } = options;
  const { user } = useScaleMule();
  const [isSupported, setIsSupported] = React.useState(false);
  const [permission, setPermission] = React.useState("unsupported");
  const [isSubscribed, setIsSubscribed] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [tokenId, setTokenId] = React.useState(null);
  const onNotificationRef = React.useRef(onNotification);
  React.useEffect(() => {
    onNotificationRef.current = onNotification;
  }, [onNotification]);
  const prevUserRef = React.useRef(null);
  const fetcher = React.useMemo(() => {
    async function proxyGet(path) {
      const res = await fetch(`${pushProxyUrl}/${path}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Request failed");
      return json.data;
    }
    async function proxyPost(path, body) {
      const res = await fetch(`${pushProxyUrl}/${path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": getCsrfToken()
        },
        body: body ? JSON.stringify(body) : void 0
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Request failed");
      return json.data;
    }
    async function proxyPut(path, body) {
      const res = await fetch(`${pushProxyUrl}/${path}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-csrf-token": getCsrfToken()
        },
        body: body ? JSON.stringify(body) : void 0
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Request failed");
      return json.data;
    }
    async function proxyDelete(path) {
      const res = await fetch(`${pushProxyUrl}/${path}`, {
        method: "DELETE",
        headers: {
          "x-csrf-token": getCsrfToken()
        }
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error?.message || "Request failed");
    }
    return {
      getSettings: () => proxyGet("settings/me"),
      registerToken: (data) => proxyPost("register", data),
      unregisterToken: (id) => proxyDelete(`tokens/by-id/${id}`),
      associateUser: (id) => proxyPut(`tokens/by-id/${id}/user`, {}),
      disassociateUser: (id) => proxyDelete(`tokens/by-id/${id}/user`)
    };
  }, [pushProxyUrl]);
  const manager = React.useMemo(() => {
    if (typeof window === "undefined") return null;
    try {
      return new sdk.WebPushManager({ fetcher, serviceWorkerUrl, registrationSource });
    } catch {
      return null;
    }
  }, [fetcher, serviceWorkerUrl]);
  React.useEffect(() => {
    if (!manager) return;
    const supported = manager.isSupported();
    setIsSupported(supported);
    setPermission(manager.getPermissionState());
    if (supported) {
      const storedTokenId = manager.getTokenId();
      manager.isSubscribed().then((sub) => {
        if (!sub && storedTokenId) {
          manager.unsubscribe().catch(() => {
          });
          setIsSubscribed(false);
          setTokenId(null);
          setPermission(manager.getPermissionState());
        } else {
          setIsSubscribed(sub);
          setTokenId(manager.getTokenId());
        }
      });
    }
  }, [manager]);
  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    function handleMessage(event) {
      if (event.data?.type === "push-received") {
        onNotificationRef.current?.(event.data.payload);
      }
      if (event.data?.type === "push-subscription-expired") {
        if (manager) {
          manager.unsubscribe().catch(() => {
          });
        }
        setIsSubscribed(false);
        setTokenId(null);
        setPermission(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
      }
    }
    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleMessage);
  }, [manager]);
  React.useEffect(() => {
    if (!manager) return;
    const currentUserId = user?.id || null;
    const prevUserId = prevUserRef.current;
    if (currentUserId && !prevUserId && isSubscribed) {
      manager.associateUser().catch(() => {
      });
    }
    prevUserRef.current = currentUserId;
  }, [user?.id, manager, isSubscribed]);
  const subscribe = React.useCallback(async () => {
    if (!manager) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await manager.subscribe();
      if (result) {
        setIsSubscribed(true);
        setTokenId(result.tokenId);
        setPermission("granted");
      } else {
        setPermission(manager.getPermissionState());
      }
    } catch (e) {
      setError({
        code: "PUSH_SUBSCRIBE_ERROR",
        message: e instanceof Error ? e.message : "Failed to subscribe"
      });
    } finally {
      setIsLoading(false);
    }
  }, [manager]);
  const unsubscribe = React.useCallback(async () => {
    if (!manager) return;
    setIsLoading(true);
    setError(null);
    try {
      await manager.unsubscribe();
      setIsSubscribed(false);
      setTokenId(null);
    } catch (e) {
      setError({
        code: "PUSH_UNSUBSCRIBE_ERROR",
        message: e instanceof Error ? e.message : "Failed to unsubscribe"
      });
    } finally {
      setIsLoading(false);
    }
  }, [manager]);
  const disassociateUser = React.useCallback(async () => {
    if (!manager) return;
    try {
      await manager.disassociateUser();
    } catch {
    }
  }, [manager]);
  return {
    isSupported,
    permission,
    isSubscribed,
    isLoading,
    error,
    subscribe,
    unsubscribe,
    disassociateUser,
    tokenId
  };
}
function useShare(options) {
  const { client, user } = useScaleMule();
  const [referralCode, setReferralCode] = React.useState(
    options?.referralCode ?? null
  );
  const [loading, setLoading] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!user) {
      setReferralCode(options?.referralCode ?? null);
      setLoading(false);
      return;
    }
    if (!options?.autoFetchReferral) {
      setLoading(false);
      return;
    }
    if (options?.referralCode) {
      setReferralCode(options.referralCode);
      setLoading(false);
      return;
    }
    setReferralCode(null);
    let cancelled = false;
    setLoading(true);
    client.get("/v1/referrals/me").then((data) => {
      if (!cancelled) setReferralCode(data.referral_code);
    }).catch(() => {
      if (!cancelled) setReferralCode(null);
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.id, options?.url, options?.referralCode, options?.autoFetchReferral, client]);
  const shareUrl = React.useMemo(() => {
    const raw = options?.url || (typeof window !== "undefined" ? window.location.href : "");
    if (!raw) return raw;
    try {
      const base = typeof window !== "undefined" ? window.location.origin : void 0;
      const u = new URL(raw, base);
      if (referralCode) {
        u.searchParams.set("rc", referralCode);
      }
      return u.toString();
    } catch {
      return raw;
    }
  }, [options?.url, referralCode]);
  const copyLink = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = shareUrl;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        return false;
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2e3);
    return true;
  }, [shareUrl]);
  return { shareUrl, referralCode, copyLink, copied, loading };
}
function toApiError2(error) {
  if (error instanceof ScaleMuleApiError) {
    return {
      code: error.code,
      message: error.message,
      field: error.field
    };
  }
  return {
    code: "UNKNOWN",
    message: error instanceof Error ? error.message : "Feedback request failed"
  };
}
function useFeedback(options = {}) {
  const { client } = useScaleMule();
  const { status, type, enabled = true } = options;
  const [items, setItems] = React.useState([]);
  const [loading, setLoading] = React.useState(enabled);
  const [error, setError] = React.useState(null);
  const refresh = React.useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status) params.append("status", status);
      if (type) params.append("type", type);
      const qs = params.toString();
      const path = `/v1/feedback/items${qs ? "?" + qs : ""}`;
      const result = await client.get(path);
      setItems(Array.isArray(result) ? result : []);
      setError(null);
    } catch (err) {
      setError(toApiError2(err));
    } finally {
      setLoading(false);
    }
  }, [client, enabled, status, type]);
  React.useEffect(() => {
    refresh();
  }, [refresh]);
  const submit = React.useCallback(
    async (input) => {
      try {
        const created = await client.post("/v1/feedback/submit", input);
        setItems((prev) => [created, ...prev]);
        setError(null);
        return created;
      } catch (err) {
        const apiErr = toApiError2(err);
        setError(apiErr);
        throw err;
      }
    },
    [client]
  );
  return { items, loading, error, submit, refresh };
}
var ZERO = { value: 0, up_count: 0, down_count: 0, score: 0 };
function useVote({
  targetType,
  targetId,
  initialState,
  refetchOnMount = false,
  enabled = true
}) {
  const { client } = useScaleMule();
  const [state, setState] = React.useState(initialState ?? ZERO);
  const [isLoading, setIsLoading] = React.useState(!initialState && enabled);
  const [error, setError] = React.useState(null);
  const inFlight = React.useRef(null);
  const path = `/v1/social/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/vote`;
  const refetch = React.useCallback(async () => {
    if (!enabled) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await client.get(path);
      setState(data);
    } catch (e) {
      setError(e);
    } finally {
      setIsLoading(false);
    }
  }, [client, path, enabled]);
  React.useEffect(() => {
    if (!enabled) return;
    if (initialState && !refetchOnMount) return;
    void refetch();
  }, [enabled, refetch, initialState, refetchOnMount]);
  const cast = React.useCallback(
    async (value) => {
      const prev = state;
      const optimistic = applyVote(prev, value);
      setState(optimistic);
      setError(null);
      const send = async () => {
        try {
          const data = await client.put(path, { value });
          setState(data);
        } catch (e) {
          setState(prev);
          setError(e);
        }
      };
      const p = inFlight.current ? inFlight.current.then(send) : send();
      inFlight.current = p;
      await p;
      if (inFlight.current === p) inFlight.current = null;
    },
    [client, path, state]
  );
  return { state, isLoading, error, cast, refetch };
}
function applyVote(prev, next) {
  let { up_count, down_count } = prev;
  if (prev.value === 1) up_count = Math.max(0, up_count - 1);
  if (prev.value === -1) down_count = Math.max(0, down_count - 1);
  if (next === 1) up_count += 1;
  if (next === -1) down_count += 1;
  return {
    value: next,
    up_count,
    down_count,
    score: up_count - down_count
  };
}
var TYPE_LABELS = {
  bug_report: "Bug",
  feature_request: "Feature request",
  improvement: "Improvement",
  other: "Other"
};
var POSITION_STYLES = {
  "bottom-right": { bottom: 24, right: 24 },
  "bottom-left": { bottom: 24, left: 24 },
  "top-right": { top: 24, right: 24 },
  "top-left": { top: 24, left: 24 }
};
var STYLES = {
  trigger: {
    position: "fixed",
    zIndex: 999998,
    padding: "10px 16px",
    fontSize: 14,
    fontWeight: 600,
    border: "none",
    borderRadius: 999,
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
    background: "#1f2937",
    color: "#fff"
  },
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.5)",
    zIndex: 999999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16
  },
  modal: {
    width: "min(440px, 100%)",
    background: "#fff",
    color: "#0f172a",
    borderRadius: 12,
    boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
    padding: 20,
    display: "flex",
    flexDirection: "column",
    gap: 12
  },
  modalDark: {
    background: "#0f172a",
    color: "#f8fafc"
  },
  label: {
    fontSize: 12,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    opacity: 0.7
  },
  field: {
    width: "100%",
    padding: "8px 10px",
    fontSize: 14,
    border: "1px solid #e2e8f0",
    borderRadius: 6,
    boxSizing: "border-box",
    background: "transparent",
    color: "inherit"
  },
  textarea: {
    minHeight: 96,
    resize: "vertical"
  },
  rowEnd: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 8
  },
  primaryBtn: {
    padding: "8px 14px",
    fontSize: 14,
    fontWeight: 600,
    border: "none",
    borderRadius: 6,
    background: "#2563eb",
    color: "#fff",
    cursor: "pointer"
  },
  secondaryBtn: {
    padding: "8px 14px",
    fontSize: 14,
    border: "1px solid #cbd5e1",
    borderRadius: 6,
    background: "transparent",
    color: "inherit",
    cursor: "pointer"
  },
  error: {
    fontSize: 13,
    color: "#dc2626"
  },
  note: {
    fontSize: 13,
    color: "#475569"
  },
  success: {
    fontSize: 14,
    fontWeight: 500,
    textAlign: "center",
    padding: "24px 8px"
  }
};
var ALL_TYPES = ["bug_report", "feature_request", "improvement", "other"];
function FeedbackWidget(props) {
  const sm = useScaleMule();
  const { client } = sm;
  const { submit } = useFeedback({ enabled: false });
  const [serverConfig, setServerConfig] = React.useState(null);
  const [configLoaded, setConfigLoaded] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [type, setType] = React.useState("feature_request");
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [rating, setRating] = React.useState(null);
  const [hoverRating, setHoverRating] = React.useState(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [errMsg, setErrMsg] = React.useState(null);
  const [done, setDone] = React.useState(false);
  const signedIn = Boolean(sm.user);
  const resolvedAllowedTypes = props.allowedTypes ?? serverConfig?.allowed_types ?? ALL_TYPES;
  const resolvedDefaultType = (props.defaultType && resolvedAllowedTypes.includes(props.defaultType) ? props.defaultType : resolvedAllowedTypes[0]) ?? "feature_request";
  const resolvedPosition = props.position ?? serverConfig?.widget_position ?? "bottom-right";
  const resolvedTheme = props.theme ?? serverConfig?.widget_theme ?? "auto";
  const allowAnonymous = serverConfig?.allow_anonymous ?? true;
  const anonymousBlocked = !signedIn && !allowAnonymous;
  React.useEffect(() => {
    let active = true;
    client.get("/v1/feedback/widget-config").then((config) => {
      if (active) setServerConfig(config);
    }).catch(() => {
      if (active) setServerConfig(null);
    }).finally(() => {
      if (active) setConfigLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [client]);
  React.useEffect(() => {
    setType(
      (current) => resolvedAllowedTypes.includes(current) ? current : resolvedDefaultType
    );
  }, [resolvedAllowedTypes, resolvedDefaultType]);
  if (!configLoaded) {
    return null;
  }
  if (serverConfig && !serverConfig.enabled) {
    return null;
  }
  function reset() {
    setType(resolvedDefaultType);
    setTitle("");
    setDescription("");
    setEmail("");
    setRating(null);
    setHoverRating(null);
    setErrMsg(null);
    setDone(false);
  }
  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    if (anonymousBlocked) {
      setErrMsg("Please sign in to send feedback for this app");
      return;
    }
    if (!signedIn && !email.trim()) {
      setErrMsg("email is required when not signed in");
      return;
    }
    setSubmitting(true);
    setErrMsg(null);
    try {
      const tags = rating != null ? [`rating:${rating}`] : void 0;
      const item = await submit({
        type,
        title: title.trim(),
        description: description.trim(),
        email: signedIn ? void 0 : email.trim() || void 0,
        tags
      });
      setDone(true);
      props.onSubmitted?.(item);
    } catch (err) {
      const message = err && typeof err === "object" && "message" in err ? String(err.message) : "Submit failed";
      setErrMsg(message);
    } finally {
      setSubmitting(false);
    }
  }
  function handleClose() {
    setOpen(false);
    setTimeout(reset, 200);
  }
  const dark = resolvedTheme === "dark" || resolvedTheme === "auto" && typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  return /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
    /* @__PURE__ */ jsxRuntime.jsx(
      "button",
      {
        type: "button",
        onClick: () => setOpen(true),
        className: props.className,
        style: { ...STYLES.trigger, ...POSITION_STYLES[resolvedPosition] },
        children: props.triggerLabel ?? "Feedback"
      }
    ),
    open && /* @__PURE__ */ jsxRuntime.jsx("div", { role: "dialog", "aria-modal": "true", style: STYLES.overlay, onClick: handleClose, children: /* @__PURE__ */ jsxRuntime.jsx(
      "form",
      {
        onSubmit: handleSubmit,
        onClick: (e) => e.stopPropagation(),
        style: { ...STYLES.modal, ...dark ? STYLES.modalDark : null },
        children: done ? /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
          /* @__PURE__ */ jsxRuntime.jsxs("div", { style: STYLES.success, children: [
            /* @__PURE__ */ jsxRuntime.jsx("div", { style: { fontSize: 32, marginBottom: 8 }, children: "\u{1F389}" }),
            /* @__PURE__ */ jsxRuntime.jsx("div", { children: "Thanks \u2014 we got it." })
          ] }),
          /* @__PURE__ */ jsxRuntime.jsx("div", { style: STYLES.rowEnd, children: /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", style: STYLES.primaryBtn, onClick: handleClose, children: "Close" }) })
        ] }) : /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
          /* @__PURE__ */ jsxRuntime.jsxs("div", { style: { display: "flex", justifyContent: "space-between" }, children: [
            /* @__PURE__ */ jsxRuntime.jsx("strong", { style: { fontSize: 16 }, children: "Send feedback" }),
            /* @__PURE__ */ jsxRuntime.jsx(
              "button",
              {
                type: "button",
                onClick: handleClose,
                "aria-label": "Close",
                style: {
                  background: "transparent",
                  border: "none",
                  fontSize: 18,
                  cursor: "pointer",
                  color: "inherit"
                },
                children: "\xD7"
              }
            )
          ] }),
          props.enableRating !== false && /* @__PURE__ */ jsxRuntime.jsxs("div", { children: [
            /* @__PURE__ */ jsxRuntime.jsx("div", { style: STYLES.label, children: props.ratingLabel ?? "How would you rate your experience?" }),
            /* @__PURE__ */ jsxRuntime.jsxs("div", { style: { display: "flex", gap: 4, marginTop: 4 }, children: [
              [1, 2, 3, 4, 5].map((n) => {
                const active = (hoverRating ?? rating ?? 0) >= n;
                return /* @__PURE__ */ jsxRuntime.jsx(
                  "button",
                  {
                    type: "button",
                    "aria-label": `${n} star${n === 1 ? "" : "s"}`,
                    onClick: () => setRating(rating === n ? null : n),
                    onMouseEnter: () => setHoverRating(n),
                    onMouseLeave: () => setHoverRating(null),
                    style: {
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      padding: 2,
                      fontSize: 24,
                      lineHeight: 1,
                      color: active ? "#f59e0b" : "#cbd5e1",
                      transition: "color 80ms ease"
                    },
                    children: active ? "\u2605" : "\u2606"
                  },
                  n
                );
              }),
              rating != null && /* @__PURE__ */ jsxRuntime.jsx(
                "button",
                {
                  type: "button",
                  onClick: () => setRating(null),
                  style: {
                    marginLeft: 8,
                    background: "transparent",
                    border: "none",
                    color: "inherit",
                    opacity: 0.6,
                    fontSize: 12,
                    cursor: "pointer"
                  },
                  children: "clear"
                }
              )
            ] })
          ] }),
          /* @__PURE__ */ jsxRuntime.jsxs("label", { children: [
            /* @__PURE__ */ jsxRuntime.jsx("div", { style: STYLES.label, children: "Type" }),
            /* @__PURE__ */ jsxRuntime.jsx(
              "select",
              {
                style: STYLES.field,
                value: type,
                onChange: (e) => setType(e.target.value),
                children: resolvedAllowedTypes.map((t) => /* @__PURE__ */ jsxRuntime.jsx("option", { value: t, children: TYPE_LABELS[t] }, t))
              }
            )
          ] }),
          /* @__PURE__ */ jsxRuntime.jsxs("label", { children: [
            /* @__PURE__ */ jsxRuntime.jsx("div", { style: STYLES.label, children: "Title" }),
            /* @__PURE__ */ jsxRuntime.jsx(
              "input",
              {
                style: STYLES.field,
                type: "text",
                value: title,
                onChange: (e) => setTitle(e.target.value),
                placeholder: "One-line summary",
                maxLength: 255,
                required: true
              }
            )
          ] }),
          /* @__PURE__ */ jsxRuntime.jsxs("label", { children: [
            /* @__PURE__ */ jsxRuntime.jsx("div", { style: STYLES.label, children: "Details" }),
            /* @__PURE__ */ jsxRuntime.jsx(
              "textarea",
              {
                style: { ...STYLES.field, ...STYLES.textarea },
                value: description,
                onChange: (e) => setDescription(e.target.value),
                placeholder: "What happened, what you expected, anything else helpful\u2026",
                required: true
              }
            )
          ] }),
          !signedIn && allowAnonymous && /* @__PURE__ */ jsxRuntime.jsxs("label", { children: [
            /* @__PURE__ */ jsxRuntime.jsx("div", { style: STYLES.label, children: "Email" }),
            /* @__PURE__ */ jsxRuntime.jsx(
              "input",
              {
                style: STYLES.field,
                type: "email",
                value: email,
                onChange: (e) => setEmail(e.target.value),
                placeholder: "you@example.com",
                required: true
              }
            )
          ] }),
          anonymousBlocked && /* @__PURE__ */ jsxRuntime.jsx("div", { style: STYLES.note, children: "This app only accepts feedback from signed-in users." }),
          errMsg && /* @__PURE__ */ jsxRuntime.jsx("div", { style: STYLES.error, children: errMsg }),
          /* @__PURE__ */ jsxRuntime.jsxs("div", { style: STYLES.rowEnd, children: [
            /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", style: STYLES.secondaryBtn, onClick: handleClose, children: "Cancel" }),
            /* @__PURE__ */ jsxRuntime.jsx(
              "button",
              {
                type: "submit",
                style: STYLES.primaryBtn,
                disabled: submitting || anonymousBlocked,
                children: submitting ? "Sending\u2026" : "Send"
              }
            )
          ] })
        ] })
      }
    ) })
  ] });
}
var ARROW_UP = "\u25B2";
var ARROW_DOWN = "\u25BC";
var STYLES2 = {
  root: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6
  },
  rootStacked: {
    display: "inline-flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 2
  },
  button: {
    border: "1px solid rgba(255,255,255,0.12)",
    background: "rgba(255,255,255,0.04)",
    color: "inherit",
    cursor: "pointer",
    borderRadius: 9999,
    padding: "6px 10px",
    lineHeight: 1,
    fontSize: 14
  },
  buttonCompact: {
    padding: "3px 7px",
    fontSize: 12
  },
  buttonActiveUp: {
    background: "rgba(34,197,94,0.18)",
    borderColor: "rgba(34,197,94,0.45)",
    color: "#86efac"
  },
  buttonActiveDown: {
    background: "rgba(239,68,68,0.18)",
    borderColor: "rgba(239,68,68,0.45)",
    color: "#fca5a5"
  },
  score: {
    minWidth: 24,
    textAlign: "center",
    fontVariantNumeric: "tabular-nums",
    fontWeight: 600
  }
};
function VoteButton({
  targetType,
  targetId,
  initialState,
  layout = "horizontal",
  size = "regular",
  onSignInRequired,
  onError,
  classNames,
  upLabel = "Upvote",
  downLabel = "Downvote"
}) {
  const { isAuthenticated } = useAuth();
  const { state, cast, error } = useVote({
    targetType,
    targetId,
    initialState: initialState ?? null,
    enabled: isAuthenticated
  });
  const handleVote = React.useCallback(
    async (next) => {
      if (!isAuthenticated) {
        onSignInRequired?.();
        return;
      }
      const desired = state.value === next ? 0 : next;
      try {
        await cast(desired);
      } catch (e) {
        onError?.(e);
      }
    },
    [cast, isAuthenticated, onSignInRequired, onError, state.value]
  );
  React.useEffect(() => {
    if (error) onError?.(error);
  }, [error, onError]);
  const compactStyle = size === "compact" ? STYLES2.buttonCompact : {};
  const upActive = state.value === 1;
  const downActive = state.value === -1;
  const upBtn = /* @__PURE__ */ jsxRuntime.jsx(
    "button",
    {
      type: "button",
      "aria-label": upLabel,
      "aria-pressed": upActive,
      title: isAuthenticated ? upLabel : "Sign in to vote",
      className: [classNames?.upButton, upActive ? classNames?.upButtonActive : void 0].filter(Boolean).join(" ") || void 0,
      onClick: () => void handleVote(1),
      style: classNames?.upButton ? void 0 : { ...STYLES2.button, ...compactStyle, ...upActive ? STYLES2.buttonActiveUp : {} },
      children: ARROW_UP
    }
  );
  const downBtn = /* @__PURE__ */ jsxRuntime.jsx(
    "button",
    {
      type: "button",
      "aria-label": downLabel,
      "aria-pressed": downActive,
      title: isAuthenticated ? downLabel : "Sign in to vote",
      className: [classNames?.downButton, downActive ? classNames?.downButtonActive : void 0].filter(Boolean).join(" ") || void 0,
      onClick: () => void handleVote(-1),
      style: classNames?.downButton ? void 0 : { ...STYLES2.button, ...compactStyle, ...downActive ? STYLES2.buttonActiveDown : {} },
      children: ARROW_DOWN
    }
  );
  const scoreClass = [
    classNames?.score,
    state.score > 0 ? classNames?.scorePositive : void 0,
    state.score < 0 ? classNames?.scoreNegative : void 0
  ].filter(Boolean).join(" ") || void 0;
  const scoreEl = /* @__PURE__ */ jsxRuntime.jsx("span", { className: scoreClass, style: classNames?.score ? void 0 : STYLES2.score, children: state.score });
  const rootStyle = layout === "stacked" ? STYLES2.rootStacked : STYLES2.root;
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: classNames?.root, style: classNames?.root ? void 0 : rootStyle, children: [
    upBtn,
    scoreEl,
    downBtn
  ] });
}

// src/ledvery-methods.ts
var LEDVERY_SIGN_IN_METHODS = ["email", "facebook", "google", "apple"];
function orderLedverySignInMethods(values) {
  return LEDVERY_SIGN_IN_METHODS.filter((method) => values.includes(method));
}

// src/ledvery-arrival.ts
function ledveryArrival(search, referrer = "") {
  const params = new URLSearchParams(search);
  const signals = /* @__PURE__ */ new Set();
  for (const raw of params.getAll("utm_source")) {
    const source = raw.trim().toLowerCase();
    if (["fb", "facebook", "meta", "instagram", "ig", "facebook_ads"].includes(source)) signals.add("facebook");
    if (["google", "googleads", "google_ads", "adwords", "pmax", "youtube"].includes(source)) signals.add("google");
    if (["apple", "apple_ads", "apple_search_ads", "apple_news"].includes(source)) signals.add("apple");
  }
  if (params.get("fbclid")) signals.add("facebook");
  if (["gclid", "gbraid", "wbraid", "gad_source"].some((name) => params.get(name))) signals.add("google");
  if (signals.size) return signals.size === 1 ? [...signals][0] : void 0;
  try {
    const from = new URL(referrer);
    if (from.protocol !== "https:") return;
    const host = from.hostname;
    if (["facebook.com", "www.facebook.com", "m.facebook.com", "l.facebook.com", "lm.facebook.com", "l.instagram.com", "www.instagram.com"].includes(host)) return "facebook";
    if (["google.com", "www.google.com", "www.googleadservices.com", "googleads.g.doubleclick.net", "www.youtube.com"].includes(host)) return "google";
    if (["news.apple.com", "apple.news", "apps.apple.com", "www.apple.com"].includes(host)) return "apple";
  } catch {
  }
}

// src/ledvery-preferences.ts
var FIRST = "sm.ledvery.first.v1";
var LAST = "__Host-sm-ledvery-last";
var MONTH = 30 * 86400;
function social(value) {
  return value === "facebook" || value === "google" || value === "apple";
}
function captureLedveryArrival() {
  if (typeof window === "undefined") return;
  const first = ledveryArrival(window.location.search, document.referrer);
  try {
    if (first) {
      window.localStorage.setItem(FIRST, JSON.stringify({ first, until: Date.now() + MONTH * 1e3 }));
    } else {
      const raw = window.localStorage.getItem(FIRST);
      if (raw && raw.length < 100) {
        const saved = JSON.parse(raw);
        if (social(saved?.first) && Number.isSafeInteger(saved.until) && saved.until > Date.now() && saved.until <= Date.now() + MONTH * 1e3) return saved.first;
      }
      if (raw) window.localStorage.removeItem(FIRST);
    }
  } catch {
  }
  return first;
}
function ledveryPresentation() {
  const first = captureLedveryArrival();
  try {
    const last = document.cookie.split(";").map((c) => c.trim()).find((c) => c.startsWith(LAST + "="))?.split("=")[1];
    if (social(last) || last === "email" || last === "phone" || last === "passkey") return { first, last };
  } catch {
  }
  return { first };
}
function forgetLedveryPreferences() {
  try {
    window.localStorage.removeItem(FIRST);
  } catch {
  }
  try {
    document.cookie = LAST + "=; Path=/; Secure; SameSite=Lax; Max-Age=0";
  } catch {
  }
}

// src/components/ledvery-lockup.ts
var LOCKUP_VIEWBOX = "0 0 2600 1024";
var LOCKUP_LINES = [
  [430, 321.24, 430, 280.96, 9.12],
  [480.15913, 324.80357, 488.61734, 293.23712, 7.6],
  [526.9, 344.16428, 543.24, 315.86257, 7.6],
  [564.88769, 377.11231, 593.36995, 348.63005, 9.12],
  [597.83572, 415.1, 626.13743, 398.76, 7.6],
  [617.19643, 461.84087, 648.76288, 453.38266, 7.6],
  [620.76, 512, 661.04, 512, 9.12],
  [617.19643, 562.15913, 648.76288, 570.61734, 7.6],
  [597.83572, 608.9, 626.13743, 625.24, 7.6],
  [564.88769, 646.88769, 593.36995, 675.36995, 9.12],
  [526.9, 679.83572, 543.24, 708.13743, 7.6],
  [480.15913, 699.19643, 488.61734, 730.76288, 7.6],
  [430, 702.76, 430, 743.04, 9.12],
  [379.84087, 699.19643, 371.38266, 730.76288, 7.6],
  [333.1, 679.83572, 316.76, 708.13743, 7.6],
  [295.11231, 646.88769, 266.63005, 675.36995, 9.12],
  [262.16428, 608.9, 233.86257, 625.24, 7.6],
  [242.80357, 562.15913, 211.23712, 570.61734, 7.6],
  [239.24, 512, 198.96, 512, 9.12],
  [242.80357, 461.84087, 211.23712, 453.38266, 7.6],
  [262.16428, 415.1, 233.86257, 398.76, 7.6],
  [295.11231, 377.11231, 266.63005, 348.63005, 9.12],
  [333.1, 344.16428, 316.76, 315.86257, 7.6],
  [379.84087, 324.80357, 371.38266, 293.23712, 7.6]
];
var LOCKUP_DOTS = [
  [430, 371.4, 3.952],
  [445.74221, 372.28406, 3.952],
  [461.28644, 374.92514, 3.952],
  [476.43724, 379.29, 3.952],
  [491.00405, 385.32378, 3.952],
  [504.80371, 392.95058, 3.952],
  [517.66267, 402.07449, 3.952],
  [529.41921, 412.58079, 3.952],
  [539.92551, 424.33733, 3.952],
  [549.04942, 437.19629, 3.952],
  [556.67622, 450.99595, 3.952],
  [562.71, 465.56276, 3.952],
  [567.07486, 480.71356, 3.952],
  [569.71594, 496.25779, 3.952],
  [570.6, 512, 3.952],
  [569.71594, 527.74221, 3.952],
  [567.07486, 543.28644, 3.952],
  [562.71, 558.43724, 3.952],
  [556.67622, 573.00405, 3.952],
  [549.04942, 586.80371, 3.952],
  [539.92551, 599.66267, 3.952],
  [529.41921, 611.41921, 3.952],
  [517.66267, 621.92551, 3.952],
  [504.80371, 631.04942, 3.952],
  [491.00405, 638.67622, 3.952],
  [476.43724, 644.71, 3.952],
  [461.28644, 649.07486, 3.952],
  [445.74221, 651.71594, 3.952],
  [430, 652.6, 3.952],
  [414.25779, 651.71594, 3.952],
  [398.71356, 649.07486, 3.952],
  [383.56276, 644.71, 3.952],
  [368.99595, 638.67622, 3.952],
  [355.19629, 631.04942, 3.952],
  [342.33733, 621.92551, 3.952],
  [330.58079, 611.41921, 3.952],
  [320.07449, 599.66267, 3.952],
  [310.95058, 586.80371, 3.952],
  [303.32378, 573.00405, 3.952],
  [297.29, 558.43724, 3.952],
  [292.92514, 543.28644, 3.952],
  [290.28406, 527.74221, 3.952],
  [289.4, 512, 3.952],
  [290.28406, 496.25779, 3.952],
  [292.92514, 480.71356, 3.952],
  [297.29, 465.56276, 3.952],
  [303.32378, 450.99595, 3.952],
  [310.95058, 437.19629, 3.952],
  [320.07449, 424.33733, 3.952],
  [330.58079, 412.58079, 3.952],
  [342.33733, 402.07449, 3.952],
  [355.19629, 392.95058, 3.952],
  [368.99595, 385.32378, 3.952],
  [383.56276, 379.29, 3.952],
  [398.71356, 374.92514, 3.952],
  [414.25779, 372.28406, 3.952],
  [430, 404.08, 3.04],
  [445.35862, 405.17847, 3.04],
  [460.40458, 408.45152, 3.04],
  [474.83159, 413.83252, 3.04],
  [488.34596, 421.21192, 3.04],
  [500.67257, 430.43951, 3.04],
  [511.56049, 441.32743, 3.04],
  [520.78808, 453.65404, 3.04],
  [528.16748, 467.16841, 3.04],
  [533.54848, 481.59542, 3.04],
  [536.82153, 496.64138, 3.04],
  [537.92, 512, 3.04],
  [536.82153, 527.35862, 3.04],
  [533.54848, 542.40458, 3.04],
  [528.16748, 556.83159, 3.04],
  [520.78808, 570.34596, 3.04],
  [511.56049, 582.67257, 3.04],
  [500.67257, 593.56049, 3.04],
  [488.34596, 602.78808, 3.04],
  [474.83159, 610.16748, 3.04],
  [460.40458, 615.54848, 3.04],
  [445.35862, 618.82153, 3.04],
  [430, 619.92, 3.04],
  [414.64138, 618.82153, 3.04],
  [399.59542, 615.54848, 3.04],
  [385.16841, 610.16748, 3.04],
  [371.65404, 602.78808, 3.04],
  [359.32743, 593.56049, 3.04],
  [348.43951, 582.67257, 3.04],
  [339.21192, 570.34596, 3.04],
  [331.83252, 556.83159, 3.04],
  [326.45152, 542.40458, 3.04],
  [323.17847, 527.35862, 3.04],
  [322.08, 512, 3.04],
  [323.17847, 496.64138, 3.04],
  [326.45152, 481.59542, 3.04],
  [331.83252, 467.16841, 3.04],
  [339.21192, 453.65404, 3.04],
  [348.43951, 441.32743, 3.04],
  [359.32743, 430.43951, 3.04],
  [371.65404, 421.21192, 3.04],
  [385.16841, 413.83252, 3.04],
  [399.59542, 408.45152, 3.04],
  [414.64138, 405.17847, 3.04],
  [430, 371.4, 5.928],
  [570.6, 512, 5.928],
  [430, 652.6, 5.928],
  [289.4, 512, 5.928],
  [430, 512, 57.76]
];
var LOCKUP_SHAPES = [
  "M722.6 395.72 727.28 412.32 743.88 417 727.28 421.68 722.6 438.28 717.92 421.68 701.32 417 717.92 412.32Z",
  "M889.4 416.7 949.55 416.7 949.55 604.55 1055.15 604.55 1055.15 650 889.4 650 889.4 416.7Z",
  "M1265.46 562.05 1265.46 577.95 1134.71 577.95 1135.37 582.72 1137.64 591.34 1141.19 598.73 1146.02 604.88 1148.91 607.5 1152.11 609.81 1159.41 613.5 1167.93 615.96 1177.64 617.2 1182.96 617.35 1187.38 617.27 1196.31 616.61 1205.35 615.3 1214.49 613.33 1219.11 612.1 1223.76 610.7 1233.16 607.41 1242.68 603.45 1252.33 598.82 1257.21 596.25 1257.21 639.35 1247.28 642.87 1227.43 648.55 1217.51 650.7 1207.58 652.38 1187.73 654.31 1177.81 654.55 1171.95 654.46 1160.74 653.7 1150.18 652.19 1140.29 649.93 1131.06 646.91 1122.49 643.14 1114.58 638.61 1107.33 633.32 1103.96 630.4 1100.77 627.31 1095.02 620.66 1090.09 613.41 1085.98 605.55 1082.69 597.08 1080.22 588 1078.58 578.32 1077.76 568.02 1077.66 562.65 1077.76 557.37 1078.57 547.24 1080.18 537.69 1082.6 528.7 1085.84 520.29 1089.87 512.45 1094.72 505.18 1100.38 498.48 1103.51 495.35 1106.81 492.38 1113.89 487.01 1121.57 482.4 1129.86 478.57 1138.76 475.5 1148.27 473.2 1158.39 471.66 1169.11 470.9 1174.71 470.8 1179.8 470.9 1189.59 471.67 1198.88 473.23 1207.64 475.56 1215.89 478.66 1223.63 482.55 1230.84 487.2 1237.55 492.64 1240.71 495.65 1243.7 498.82 1249.12 505.54 1253.76 512.79 1257.63 520.57 1260.72 528.87 1263.04 537.69 1264.59 547.04 1265.36 556.92 1265.46 562.05Z M1207.96 543.45 1207.81 539.56 1206.65 532.36 1204.32 525.93 1200.84 520.28 1198.66 517.75 1196.24 515.45 1190.88 511.78 1184.8 509.33 1178.02 508.1 1174.36 507.95 1170.39 508.09 1163.03 509.24 1156.43 511.52 1150.59 514.96 1147.96 517.1 1145.54 519.51 1141.42 525.09 1138.26 531.68 1136.05 539.28 1135.31 543.45 1207.96 543.45Z",
  "M1426.89 500.6 1426.89 406.85 1483.14 406.85 1483.14 650 1426.89 650 1426.89 624.7 1423.96 628.43 1417.89 635.13 1411.51 640.79 1404.84 645.42 1401.39 647.35 1397.84 649.04 1390.35 651.74 1382.31 653.54 1373.73 654.44 1369.24 654.55 1365.24 654.45 1357.51 653.65 1350.15 652.04 1343.14 649.63 1336.5 646.42 1330.22 642.4 1324.29 637.58 1318.73 631.96 1316.09 628.85 1313.57 625.57 1309.04 618.68 1305.15 611.32 1301.9 603.51 1299.31 595.23 1297.36 586.5 1296.07 577.3 1295.42 567.65 1295.34 562.65 1295.42 557.65 1296.07 548 1297.36 538.81 1299.31 530.08 1301.9 521.81 1305.15 514 1309.04 506.66 1313.57 499.77 1316.09 496.5 1318.73 493.39 1324.29 487.77 1330.22 482.95 1336.5 478.93 1343.14 475.72 1350.15 473.31 1357.51 471.7 1365.24 470.9 1369.24 470.8 1373.7 470.91 1382.24 471.82 1390.26 473.63 1397.77 476.35 1401.34 478.05 1404.8 479.99 1411.49 484.62 1417.88 490.26 1423.96 496.9 1426.89 500.6Z M1389.99 613.9 1394.35 613.7 1402.29 612.06 1409.15 608.78 1414.94 603.87 1417.44 600.8 1419.65 597.33 1423.2 589.27 1425.56 579.73 1426.74 568.71 1426.89 562.65 1426.74 556.59 1425.56 545.57 1423.2 536.05 1419.65 528.01 1417.44 524.55 1414.94 521.47 1409.15 516.54 1402.29 513.25 1394.35 511.61 1389.99 511.4 1385.67 511.61 1377.81 513.25 1371 516.54 1365.23 521.47 1362.74 524.55 1360.52 528.01 1356.98 536.05 1354.62 545.57 1353.44 556.59 1353.29 562.65 1353.44 568.71 1354.62 579.73 1356.98 589.27 1360.52 597.33 1362.74 600.8 1365.23 603.87 1371 608.78 1377.81 612.06 1385.67 613.7 1389.99 613.9Z",
  "M1514.85 475 1570.8 475 1614.4 595.95 1657.8 475 1713.9 475 1645 650 1583.6 650 1514.85 475Z",
  "M1920.14 562.05 1920.14 577.95 1789.39 577.95 1790.05 582.72 1792.33 591.34 1795.88 598.73 1800.7 604.88 1803.59 607.5 1806.79 609.81 1814.1 613.5 1822.61 615.96 1832.33 617.2 1837.64 617.35 1842.07 617.27 1851 616.61 1860.04 615.3 1869.18 613.33 1873.79 612.1 1878.45 610.7 1887.85 607.41 1897.37 603.45 1907.02 598.82 1911.89 596.25 1911.89 639.35 1901.97 642.87 1882.12 648.55 1872.19 650.7 1862.27 652.38 1842.42 654.31 1832.49 654.55 1826.64 654.46 1815.42 653.7 1804.87 652.19 1794.98 649.93 1785.75 646.91 1777.18 643.14 1769.27 638.61 1762.02 633.32 1758.64 630.4 1755.46 627.31 1749.71 620.66 1744.77 613.41 1740.67 605.55 1737.38 597.08 1734.91 588 1733.27 578.32 1732.45 568.02 1732.34 562.65 1732.44 557.37 1733.25 547.24 1734.87 537.69 1737.29 528.7 1740.52 520.29 1744.56 512.45 1749.41 505.18 1755.06 498.48 1758.19 495.35 1761.5 492.38 1768.57 487.01 1776.25 482.4 1784.54 478.57 1793.44 475.5 1802.95 473.2 1813.07 471.66 1823.8 470.9 1829.39 470.8 1834.49 470.9 1844.28 471.67 1853.56 473.23 1862.33 475.56 1870.58 478.66 1878.31 482.55 1885.53 487.2 1892.24 492.64 1895.39 495.65 1898.39 498.82 1903.8 505.54 1908.45 512.79 1912.31 520.57 1915.41 528.87 1917.73 537.69 1919.27 547.04 1920.05 556.92 1920.14 562.05Z M1862.64 543.45 1862.5 539.56 1861.34 532.36 1859.01 525.93 1855.52 520.28 1853.34 517.75 1850.93 515.45 1845.57 511.78 1839.49 509.33 1832.7 508.1 1829.04 507.95 1825.08 508.09 1817.71 509.24 1811.11 511.52 1805.28 514.96 1802.64 517.1 1800.23 519.51 1796.11 525.09 1792.94 531.68 1790.74 539.28 1789.99 543.45 1862.64 543.45Z",
  "M2092.53 522.65 2088.85 521.04 2081.53 518.52 2077.88 517.6 2074.24 516.88 2066.94 516.05 2063.28 515.95 2058.04 516.17 2050.77 517.3 2046.31 518.6 2042.16 520.33 2038.32 522.5 2034.79 525.09 2031.57 528.12 2030.08 529.8 2028.66 531.57 2026.12 535.4 2022.98 541.83 2020.06 551.72 2018.61 563.1 2018.42 569.35 2018.42 650 1962.53 650 1962.53 475 2018.42 475 2018.42 503.75 2021.17 499.6 2026.97 492.16 2033.16 485.9 2039.74 480.81 2043.17 478.7 2046.76 476.85 2054.46 473.89 2062.84 471.91 2071.92 470.92 2076.73 470.8 2079.64 470.86 2082.78 471.05 2086.81 471.4 2092.32 472.05 2092.53 522.65Z",
  "M2097.34 475 2153.29 475 2200.34 593.75 2240.34 475 2296.24 475 2222.64 666.55 2219.82 673.59 2213.82 686.01 2207.36 696.22 2200.43 704.22 2196.79 707.4 2192.95 710.13 2184.4 714.5 2174.66 717.41 2163.74 718.87 2157.84 719.05 2125.49 719.05 2125.49 682.35 2142.99 682.35 2146.42 682.28 2152.55 681.71 2157.71 680.57 2161.9 678.87 2163.64 677.8 2165.22 676.56 2168.1 673.41 2170.63 669.34 2172.79 664.37 2173.74 661.55 2175.34 656.7 2097.34 475Z"
];

// src/components/ledvery-phone.ts
var PHONE_COUNTRY_OPTIONS = [
  { iso: "US", name: "United States", dial: "1" },
  { iso: "CA", name: "Canada", dial: "1" },
  { iso: "AF", name: "Afghanistan", dial: "93" },
  { iso: "AL", name: "Albania", dial: "355" },
  { iso: "DZ", name: "Algeria", dial: "213" },
  { iso: "AR", name: "Argentina", dial: "54" },
  { iso: "AM", name: "Armenia", dial: "374" },
  { iso: "AU", name: "Australia", dial: "61" },
  { iso: "AT", name: "Austria", dial: "43" },
  { iso: "AZ", name: "Azerbaijan", dial: "994" },
  { iso: "BH", name: "Bahrain", dial: "973" },
  { iso: "BD", name: "Bangladesh", dial: "880" },
  { iso: "BY", name: "Belarus", dial: "375" },
  { iso: "BE", name: "Belgium", dial: "32" },
  { iso: "BJ", name: "Benin", dial: "229" },
  { iso: "BO", name: "Bolivia", dial: "591" },
  { iso: "BA", name: "Bosnia and Herzegovina", dial: "387" },
  { iso: "BW", name: "Botswana", dial: "267" },
  { iso: "BR", name: "Brazil", dial: "55" },
  { iso: "BG", name: "Bulgaria", dial: "359" },
  { iso: "BF", name: "Burkina Faso", dial: "226" },
  { iso: "KH", name: "Cambodia", dial: "855" },
  { iso: "CM", name: "Cameroon", dial: "237" },
  { iso: "CL", name: "Chile", dial: "56" },
  { iso: "CN", name: "China", dial: "86" },
  { iso: "CO", name: "Colombia", dial: "57" },
  { iso: "CD", name: "Congo (DRC)", dial: "243" },
  { iso: "CR", name: "Costa Rica", dial: "506" },
  { iso: "CI", name: "C\xF4te d\u2019Ivoire", dial: "225" },
  { iso: "HR", name: "Croatia", dial: "385" },
  { iso: "CY", name: "Cyprus", dial: "357" },
  { iso: "CZ", name: "Czechia", dial: "420" },
  { iso: "DK", name: "Denmark", dial: "45" },
  { iso: "DO", name: "Dominican Republic", dial: "1" },
  { iso: "EC", name: "Ecuador", dial: "593" },
  { iso: "EG", name: "Egypt", dial: "20" },
  { iso: "SV", name: "El Salvador", dial: "503" },
  { iso: "EE", name: "Estonia", dial: "372" },
  { iso: "ET", name: "Ethiopia", dial: "251" },
  { iso: "FI", name: "Finland", dial: "358" },
  { iso: "FR", name: "France", dial: "33" },
  { iso: "GE", name: "Georgia", dial: "995" },
  { iso: "DE", name: "Germany", dial: "49" },
  { iso: "GH", name: "Ghana", dial: "233" },
  { iso: "GR", name: "Greece", dial: "30" },
  { iso: "GT", name: "Guatemala", dial: "502" },
  { iso: "HN", name: "Honduras", dial: "504" },
  { iso: "HK", name: "Hong Kong", dial: "852" },
  { iso: "HU", name: "Hungary", dial: "36" },
  { iso: "IS", name: "Iceland", dial: "354" },
  { iso: "IN", name: "India", dial: "91" },
  { iso: "ID", name: "Indonesia", dial: "62" },
  { iso: "IQ", name: "Iraq", dial: "964" },
  { iso: "IE", name: "Ireland", dial: "353" },
  { iso: "IL", name: "Israel", dial: "972" },
  { iso: "IT", name: "Italy", dial: "39" },
  { iso: "JM", name: "Jamaica", dial: "1" },
  { iso: "JP", name: "Japan", dial: "81" },
  { iso: "JO", name: "Jordan", dial: "962" },
  { iso: "KZ", name: "Kazakhstan", dial: "7" },
  { iso: "KE", name: "Kenya", dial: "254" },
  { iso: "KW", name: "Kuwait", dial: "965" },
  { iso: "KG", name: "Kyrgyzstan", dial: "996" },
  { iso: "LV", name: "Latvia", dial: "371" },
  { iso: "LB", name: "Lebanon", dial: "961" },
  { iso: "LT", name: "Lithuania", dial: "370" },
  { iso: "LU", name: "Luxembourg", dial: "352" },
  { iso: "MG", name: "Madagascar", dial: "261" },
  { iso: "MW", name: "Malawi", dial: "265" },
  { iso: "MY", name: "Malaysia", dial: "60" },
  { iso: "MV", name: "Maldives", dial: "960" },
  { iso: "ML", name: "Mali", dial: "223" },
  { iso: "MT", name: "Malta", dial: "356" },
  { iso: "MX", name: "Mexico", dial: "52" },
  { iso: "MD", name: "Moldova", dial: "373" },
  { iso: "MN", name: "Mongolia", dial: "976" },
  { iso: "MA", name: "Morocco", dial: "212" },
  { iso: "MZ", name: "Mozambique", dial: "258" },
  { iso: "MM", name: "Myanmar", dial: "95" },
  { iso: "NP", name: "Nepal", dial: "977" },
  { iso: "NL", name: "Netherlands", dial: "31" },
  { iso: "NZ", name: "New Zealand", dial: "64" },
  { iso: "NI", name: "Nicaragua", dial: "505" },
  { iso: "NE", name: "Niger", dial: "227" },
  { iso: "NG", name: "Nigeria", dial: "234" },
  { iso: "NO", name: "Norway", dial: "47" },
  { iso: "OM", name: "Oman", dial: "968" },
  { iso: "PK", name: "Pakistan", dial: "92" },
  { iso: "PS", name: "Palestine", dial: "970" },
  { iso: "PA", name: "Panama", dial: "507" },
  { iso: "PY", name: "Paraguay", dial: "595" },
  { iso: "PE", name: "Peru", dial: "51" },
  { iso: "PH", name: "Philippines", dial: "63" },
  { iso: "PL", name: "Poland", dial: "48" },
  { iso: "PT", name: "Portugal", dial: "351" },
  { iso: "QA", name: "Qatar", dial: "974" },
  { iso: "RO", name: "Romania", dial: "40" },
  { iso: "RU", name: "Russia", dial: "7" },
  { iso: "RW", name: "Rwanda", dial: "250" },
  { iso: "SA", name: "Saudi Arabia", dial: "966" },
  { iso: "SN", name: "Senegal", dial: "221" },
  { iso: "RS", name: "Serbia", dial: "381" },
  { iso: "SG", name: "Singapore", dial: "65" },
  { iso: "SK", name: "Slovakia", dial: "421" },
  { iso: "SI", name: "Slovenia", dial: "386" },
  { iso: "SO", name: "Somalia", dial: "252" },
  { iso: "ZA", name: "South Africa", dial: "27" },
  { iso: "KR", name: "South Korea", dial: "82" },
  { iso: "SS", name: "South Sudan", dial: "211" },
  { iso: "ES", name: "Spain", dial: "34" },
  { iso: "LK", name: "Sri Lanka", dial: "94" },
  { iso: "SD", name: "Sudan", dial: "249" },
  { iso: "SE", name: "Sweden", dial: "46" },
  { iso: "CH", name: "Switzerland", dial: "41" },
  { iso: "TW", name: "Taiwan", dial: "886" },
  { iso: "TJ", name: "Tajikistan", dial: "992" },
  { iso: "TZ", name: "Tanzania", dial: "255" },
  { iso: "TH", name: "Thailand", dial: "66" },
  { iso: "TN", name: "Tunisia", dial: "216" },
  { iso: "TR", name: "T\xFCrkiye", dial: "90" },
  { iso: "UG", name: "Uganda", dial: "256" },
  { iso: "UA", name: "Ukraine", dial: "380" },
  { iso: "AE", name: "United Arab Emirates", dial: "971" },
  { iso: "GB", name: "United Kingdom", dial: "44" },
  { iso: "UY", name: "Uruguay", dial: "598" },
  { iso: "UZ", name: "Uzbekistan", dial: "998" },
  { iso: "VE", name: "Venezuela", dial: "58" },
  { iso: "VN", name: "Vietnam", dial: "84" },
  { iso: "YE", name: "Yemen", dial: "967" },
  { iso: "ZM", name: "Zambia", dial: "260" },
  { iso: "ZW", name: "Zimbabwe", dial: "263" }
];
var US_CANADA_ZONES = /* @__PURE__ */ new Set([
  "America/New_York",
  "America/Detroit",
  "America/Chicago",
  "America/Menominee",
  "America/Denver",
  "America/Boise",
  "America/Phoenix",
  "America/Los_Angeles",
  "America/Anchorage",
  "America/Juneau",
  "America/Sitka",
  "America/Metlakatla",
  "America/Yakutat",
  "America/Nome",
  "America/Adak",
  "Pacific/Honolulu",
  "America/Puerto_Rico",
  "America/St_Thomas",
  "Pacific/Guam",
  "Pacific/Saipan",
  "Pacific/Pago_Pago",
  "America/Toronto",
  "America/Montreal",
  "America/Nipigon",
  "America/Thunder_Bay",
  "America/Iqaluit",
  "America/Pangnirtung",
  "America/Winnipeg",
  "America/Rainy_River",
  "America/Rankin_Inlet",
  "America/Resolute",
  "America/Regina",
  "America/Swift_Current",
  "America/Edmonton",
  "America/Cambridge_Bay",
  "America/Yellowknife",
  "America/Inuvik",
  "America/Vancouver",
  "America/Whitehorse",
  "America/Dawson",
  "America/Dawson_Creek",
  "America/Fort_Nelson",
  "America/Creston",
  "America/Halifax",
  "America/Glace_Bay",
  "America/Moncton",
  "America/Goose_Bay",
  "America/St_Johns",
  "America/Atikokan",
  "America/Blanc-Sablon"
]);
var CANADA_ZONE = /^(Canada\/|America\/(Toronto|Montreal|Nipigon|Thunder_Bay|Iqaluit|Pangnirtung|Winnipeg|Rainy_River|Rankin_Inlet|Resolute|Regina|Swift_Current|Edmonton|Cambridge_Bay|Yellowknife|Inuvik|Vancouver|Whitehorse|Dawson|Dawson_Creek|Fort_Nelson|Creston|Halifax|Glace_Bay|Moncton|Goose_Bay|St_Johns|Atikokan|Blanc-Sablon)$)/;
var ZONE_COUNTRY = {
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Dhaka": "BD",
  "Asia/Karachi": "PK",
  "Asia/Jakarta": "ID",
  "Asia/Makassar": "ID",
  "Asia/Jayapura": "ID",
  "Asia/Pontianak": "ID",
  "Africa/Lagos": "NG",
  "Asia/Manila": "PH",
  "Asia/Kathmandu": "NP",
  "Africa/Dar_es_Salaam": "TZ",
  "Africa/Addis_Ababa": "ET",
  "Africa/Cairo": "EG",
  "Africa/Algiers": "DZ",
  "Africa/Casablanca": "MA",
  "Africa/Nairobi": "KE",
  "Africa/Accra": "GH",
  "Africa/Johannesburg": "ZA",
  "Africa/Kampala": "UG",
  "Africa/Kigali": "RW",
  "Africa/Juba": "SS",
  "Africa/Niamey": "NE",
  "Asia/Colombo": "LK",
  "Asia/Tashkent": "UZ",
  "Asia/Beirut": "LB",
  "Asia/Yangon": "MM",
  "Asia/Shanghai": "CN",
  "Asia/Dubai": "AE",
  "Asia/Riyadh": "SA",
  "Asia/Ho_Chi_Minh": "VN",
  "Asia/Bangkok": "TH",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Singapore": "SG",
  "Asia/Tokyo": "JP",
  "Asia/Seoul": "KR",
  "Europe/London": "GB",
  "Europe/Berlin": "DE",
  "Europe/Paris": "FR",
  "Europe/Madrid": "ES",
  "Europe/Rome": "IT",
  "Europe/Istanbul": "TR",
  "America/Mexico_City": "MX",
  "America/Sao_Paulo": "BR",
  "America/Caracas": "VE",
  "America/Bogota": "CO",
  "America/Lima": "PE",
  "Australia/Sydney": "AU"
};
function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || void 0;
  } catch {
    return void 0;
  }
}
function inUsOrCanada(zone) {
  if (!zone) return false;
  return US_CANADA_ZONES.has(zone) || zone.startsWith("US/") || zone.startsWith("Canada/") || zone.startsWith("America/Indiana/") || zone.startsWith("America/Kentucky/") || zone.startsWith("America/North_Dakota/");
}
function countryOfTimeZone(zone) {
  if (!zone) return void 0;
  if (CANADA_ZONE.test(zone)) return "CA";
  if (inUsOrCanada(zone)) return "US";
  return ZONE_COUNTRY[zone];
}
function signInCountries(codes) {
  const options = [];
  for (const code of codes) {
    const matches = code === "1" ? PHONE_COUNTRY_OPTIONS.filter((country) => country.iso === "US" || country.iso === "CA") : PHONE_COUNTRY_OPTIONS.filter((country) => country.dial === code);
    for (const option of matches.length ? matches : [{ iso: `+${code}`, name: `+${code}`, dial: code }]) {
      if (!options.some((known) => known.iso === option.iso)) options.push(option);
    }
  }
  return options;
}
function composePhoneNumber(dial, typed) {
  const trimmed = typed.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (trimmed.startsWith("00") && digits.length > 4) return `+${digits.slice(2)}`;
  const local = dial === "1" ? digits.replace(/^1(?=\d{10}$)/, "") : digits.replace(/^0+/, "");
  return `+${dial}${local}`;
}
function displayPhoneNumber(e164) {
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return us ? `+1 (${us[1]}) ${us[2]}-${us[3]}` : e164;
}
var LABELS = {
  google: "Google",
  apple: "Apple",
  facebook: "Facebook",
  email: "email"
};
var THEMES = {
  light: {
    surface: "#FFFFFF",
    tray: "#F4F6FB",
    ring: "#FFFFFF",
    border: "#C9D3E5",
    btnBg: "#FFFFFF",
    btnHover: "#F8FAFD",
    btnBorder: "#DCE2EC",
    text: "#14203A",
    muted: "#4F5A70",
    apple: "#000000",
    lockup: "#0B3477",
    primary: "#0B3477",
    onPrimary: "#FFFFFF",
    link: "#0B3477",
    segment: "#E6EBF3",
    error: "#B42318"
  },
  dark: {
    surface: "#14161B",
    tray: "#1B1E26",
    ring: "rgba(255,255,255,0.02)",
    border: "#3B4457",
    btnBg: "#252935",
    btnHover: "#2C3140",
    btnBorder: "#3D4456",
    text: "#F3F5FA",
    muted: "#AEB6C6",
    apple: "#FFFFFF",
    lockup: "#FFFFFF",
    primary: "#F3F5FA",
    onPrimary: "#14203A",
    link: "#9DB8FF",
    segment: "#12141A",
    error: "#FDA29B"
  }
};
var LEDVERY_CARD_LOOK = 2;
var RULES = `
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
`;
var OVER_THE_PAGE = ":not(#sm-lc):not(#sm-lc)";
var CSS = `
:where(.sm-ledvery-card) :where(div,p,h1,h2,h3,span,strong,a,button,form,fieldset,label,input,select):where(:not(.sm-ledvery-card__host *,.sm-ledvery-card__note *,.sm-signal-field,.sm-signal-field *))${OVER_THE_PAGE}{all:revert;box-sizing:border-box}
.sm-ledvery-card${OVER_THE_PAGE}{padding:18px 0 0;border:0;font-size:16px;font-style:normal;font-weight:400;line-height:1.5;letter-spacing:normal;word-spacing:normal;text-align:start;text-indent:0;text-transform:none;white-space:normal;color:var(--sm-lc-text)}
.sm-ledvery-card__host *{box-sizing:border-box}
${RULES.replace(/(^|\n\s*|[,{])((?:select)?\.sm-ledvery-card__[a-z-]+)/g, `$1$2${OVER_THE_PAGE}`)}`;
function suits(colour, theme) {
  const channels = /^rgb\((\d+)[, ]+(\d+)[, ]+(\d+)\)$/.exec(colour)?.slice(1).map((value) => {
    const part = Number(value) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  if (!channels) return false;
  const light = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return theme === "light" ? light >= 0.6 : light <= 0.06;
}
function colourBehind(card) {
  for (let node = card?.parentElement; node; node = node.parentElement) {
    const { backgroundColor: colour, backgroundImage: image } = getComputedStyle(node);
    if (image && image !== "none") return void 0;
    if (!colour || colour === "transparent" || /^rgba\(.*,\s*0\)$/.test(colour)) continue;
    return /^rgb\(/.test(colour) ? colour : void 0;
  }
  return void 0;
}
var icon = (size, stroke = "none", strokeWidth = 1) => ({ width: size, height: size, fill: stroke === "none" ? "#000000" : "none", stroke, strokeWidth });
function joinNames(names) {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
function defaultLedveryFootnote(methods, appName) {
  const asking = ["facebook", "google", "apple"].filter((method) => methods.includes(method)).map((method) => LABELS[method]);
  const who = appName?.trim() || "This site";
  return asking.length ? `${who} uses Ledvery to keep your sign-in secure, so ${joinNames(asking)} will ask you to continue to Ledvery.` : `${who} uses Ledvery to keep your sign-in secure.`;
}
function startPath(method, basePath, next) {
  const query = new URLSearchParams({ provider: method });
  if (next) query.set("next", next);
  return `${basePath.replace(/\/+$/, "")}/start?${query}`;
}
async function withVisitor(href) {
  try {
    const target = new URL(href, window.location.href);
    if (target.origin !== window.location.origin || target.searchParams.has("visitor")) return href;
    const visitor = await getProxyAnonymousId();
    if (!visitor) return href;
    target.searchParams.set("visitor", visitor);
    return target.pathname + target.search + target.hash;
  } catch {
    return href;
  }
}
async function postRoute(basePath, action, body) {
  const headers = { "content-type": "application/json" };
  try {
    const visitor = await getProxyAnonymousId();
    if (visitor) headers["x-anonymous-id"] = visitor;
  } catch {
  }
  try {
    const response = await fetch(`${basePath.replace(/\/+$/, "")}/${action}`, {
      method: "POST",
      credentials: "same-origin",
      headers,
      body: JSON.stringify(body)
    });
    const answer = await response.json().catch(() => ({}));
    return {
      ok: response.ok && answer.success !== false,
      status: response.status,
      code: typeof answer.error?.code === "string" ? answer.error.code : void 0,
      message: typeof answer.error?.message === "string" ? answer.error.message : void 0,
      data: answer.data && typeof answer.data === "object" ? answer.data : {}
    };
  } catch {
    return { ok: false, status: 0, code: "NETWORK", data: {} };
  }
}
function sentenceFor(answer, via) {
  if (answer.message && answer.status >= 400 && answer.status < 500) return answer.message;
  switch (answer.code) {
    case "EMAIL_INVALID":
      return "Enter your email address, like name@example.com.";
    case "PHONE_NUMBER_INVALID":
      return "Enter your phone number with its area code.";
    case "EMAIL_CODE_INVALID":
    case "PHONE_CODE_INVALID":
      return "That code is not right or has expired. Check the newest one, or ask for a new code.";
    case "NETWORK":
      return "We could not reach the server. Check your connection and try again.";
    default:
      if (answer.status === 429) return "Too many tries. Wait a minute and try again.";
      return via === "phone" ? "Something went wrong on our side. Try again in a moment, or use your email." : "Something went wrong on our side. Try again in a moment.";
  }
}
function LockIcon({ color }) {
  return /* @__PURE__ */ jsxRuntime.jsxs(
    "svg",
    {
      className: "sm-ledvery-card__lock",
      width: "14",
      height: "14",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: color,
      strokeWidth: "2.2",
      style: icon(14, color, 2.2),
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      focusable: "false",
      children: [
        /* @__PURE__ */ jsxRuntime.jsx("rect", { x: "5", y: "11", width: "14", height: "10", rx: "2" }),
        /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M8 11V8a4 4 0 0 1 8 0v3" })
      ]
    }
  );
}
function LedveryLockup() {
  return /* @__PURE__ */ jsxRuntime.jsxs("svg", { className: "sm-ledvery-card__lockup", style: { fill: "none", stroke: "none", strokeWidth: 1 }, viewBox: LOCKUP_VIEWBOX, role: "img", "aria-label": "Ledvery", focusable: "false", children: [
    /* @__PURE__ */ jsxRuntime.jsx("g", { fill: "none", stroke: "currentColor", strokeLinecap: "round", children: LOCKUP_LINES.map(([x1, y1, x2, y2, width], index) => /* @__PURE__ */ jsxRuntime.jsx("line", { x1, y1, x2, y2, strokeWidth: width }, index)) }),
    /* @__PURE__ */ jsxRuntime.jsxs("g", { fill: "currentColor", children: [
      LOCKUP_DOTS.map(([cx, cy, r], index) => /* @__PURE__ */ jsxRuntime.jsx("circle", { cx, cy, r }, index)),
      LOCKUP_SHAPES.map((d, index) => /* @__PURE__ */ jsxRuntime.jsx("path", { d, fillRule: "evenodd" }, index))
    ] })
  ] });
}
function PersonIcon({ color }) {
  return /* @__PURE__ */ jsxRuntime.jsxs(
    "svg",
    {
      className: "sm-ledvery-card__mark",
      width: "19",
      height: "19",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: color,
      strokeWidth: "1.8",
      style: icon(19, color, 1.8),
      strokeLinecap: "round",
      strokeLinejoin: "round",
      "aria-hidden": "true",
      focusable: "false",
      children: [
        /* @__PURE__ */ jsxRuntime.jsx("circle", { cx: "12", cy: "8", r: "4" }),
        /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M4.5 20.5c1.4-3.6 4.2-5.5 7.5-5.5s6.1 1.9 7.5 5.5" })
      ]
    }
  );
}
function BackIcon() {
  return /* @__PURE__ */ jsxRuntime.jsx("svg", { style: icon(22, "currentColor", 2), width: "22", height: "22", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", focusable: "false", children: /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M15 5l-7 7 7 7" }) });
}
function MethodMark({ method, text, apple }) {
  const common = { className: "sm-ledvery-card__mark", "aria-hidden": true, focusable: false };
  switch (method) {
    case "google":
      return /* @__PURE__ */ jsxRuntime.jsxs("svg", { ...common, style: icon(19), width: "19", height: "19", viewBox: "0 0 48 48", children: [
        /* @__PURE__ */ jsxRuntime.jsx("path", { fill: "#FFC107", d: "M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" }),
        /* @__PURE__ */ jsxRuntime.jsx("path", { fill: "#FF3D00", d: "M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" }),
        /* @__PURE__ */ jsxRuntime.jsx("path", { fill: "#4CAF50", d: "M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" }),
        /* @__PURE__ */ jsxRuntime.jsx("path", { fill: "#1976D2", d: "M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" })
      ] });
    case "apple":
      return /* @__PURE__ */ jsxRuntime.jsx("svg", { ...common, style: icon(18), width: "18", height: "18", viewBox: "0 0 24 24", children: /* @__PURE__ */ jsxRuntime.jsx("path", { fill: apple, d: "M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" }) });
    case "facebook":
      return /* @__PURE__ */ jsxRuntime.jsxs("svg", { ...common, style: icon(19), width: "19", height: "19", viewBox: "0 0 24 24", children: [
        /* @__PURE__ */ jsxRuntime.jsx("path", { fill: "#1877F2", d: "M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z" }),
        /* @__PURE__ */ jsxRuntime.jsx("path", { fill: "#FFFFFF", d: "M16.671 15.563l.532-3.49h-3.328V9.823c0-.949.465-1.874 1.956-1.874h1.513V4.996s-1.374-.235-2.686-.235c-2.741 0-4.533 1.662-4.533 4.669v2.642H7.078v3.49h3.047V24a12.1 12.1 0 0 0 3.75 0v-8.437h2.796z" })
      ] });
    case "email":
      return /* @__PURE__ */ jsxRuntime.jsxs(
        "svg",
        {
          ...common,
          width: "19",
          height: "19",
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: text,
          strokeWidth: "1.8",
          style: icon(19, text, 1.8),
          strokeLinecap: "round",
          strokeLinejoin: "round",
          children: [
            /* @__PURE__ */ jsxRuntime.jsx("rect", { x: "3", y: "5", width: "18", height: "14", rx: "2.5" }),
            /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M3.5 7l8.5 6 8.5-6" })
          ]
        }
      );
  }
}
var CODE_DIGITS = 6;
function LedveryArrival() {
  React.useEffect(() => {
    captureLedveryArrival();
  }, []);
  return null;
}
function LedverySignInCard({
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
  theme = "light",
  surface,
  next,
  basePath = "/api/auth/ledvery",
  startHref,
  onSelect,
  onStepChange,
  disabled = false,
  footnote,
  className
}) {
  const [presentation, setPresentation] = React.useState({});
  React.useEffect(() => {
    setPresentation(adaptive ? ledveryPresentation() : {});
  }, [adaptive]);
  const notchId = React.useId();
  const errorId = React.useId();
  const [pending, setPending] = React.useState(null);
  const going = React.useRef(false);
  const [here, setHere] = React.useState(void 0);
  const [step, setStep] = React.useState("start");
  React.useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);
  const [via, setVia] = React.useState("email");
  const [name, setName] = React.useState("");
  const [typedEmail, setTypedEmail] = React.useState("");
  const email = password?.email ?? typedEmail;
  const setEmail = password?.onEmailChange ?? setTypedEmail;
  const passwordPanel = React.useRef(null);
  const root = React.useRef(null);
  const [behind, setBehind] = React.useState();
  const passwordEntry = React.useRef(null);
  const fromContact = React.useRef(false);
  function openPassword(fromEmail) {
    if (!password || disabled || going.current || busy) return;
    password.onOpen?.();
    fromContact.current = fromEmail;
    setError(null);
    setStep("password");
  }
  const [country, setCountry] = React.useState("US");
  const [phone, setPhone] = React.useState("");
  const [sent, setSent] = React.useState(null);
  const [code, setCode] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState(null);
  const [now, setNow] = React.useState(() => Date.now());
  const [afterNext, setAfterNext] = React.useState("/");
  const [extraCountry, setExtraCountry] = React.useState("US");
  const [extraPhone, setExtraPhone] = React.useState("");
  const field = React.useRef(null);
  const tried = React.useRef("");
  const finishing = React.useRef(false);
  React.useEffect(() => {
    setHere(window.location.pathname + window.location.search);
    const restored = (event) => {
      if (!event.persisted) return;
      going.current = false;
      finishing.current = false;
      setPending(null);
      setBusy(false);
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);
  React.useEffect(() => {
    if (step === "password") {
      passwordPanel.current?.querySelector("input[type=email]")?.focus();
      return;
    }
    if (step === "start") return;
    field.current?.focus();
  }, [step, via]);
  React.useEffect(() => {
    setBehind(surface ? void 0 : colourBehind(root.current));
  }, [surface, theme, methods.length]);
  React.useEffect(() => {
    if (step !== "code") return;
    const timer = setInterval(() => setNow(Date.now()), 1e3);
    return () => clearInterval(timer);
  }, [step]);
  const shown = orderLedverySignInMethods(methods);
  if (!shown.length && !password) return null;
  const emailInCard = Boolean(inCard?.email) && shown.includes("email");
  const phoneCountries2 = inCard?.phone && shown.includes("email") ? signInCountries(inCard.phoneCountryCodes ?? []) : [];
  const phoneInCard = phoneCountries2.length > 0;
  const contactInCard = emailInCard || phoneInCard;
  const linked = shown.filter((method) => method !== "email" || !emailInCard);
  const buttons = contactInCard ? ["contact", ...linked] : linked;
  const recovery = recoveryMethod && shown.includes(recoveryMethod) ? recoveryMethod : void 0;
  const last = recoveryMethodIsLastUsed ? recovery : presentation.last;
  if (onPasskey) buttons.push("passkey");
  const first = recovery === "email" && emailInCard ? "contact" : recovery ?? presentation.first ?? (last === "passkey" ? last : void 0);
  if (first && buttons.includes(first)) buttons.unshift(...buttons.splice(buttons.indexOf(first), 1));
  const remembered = last === "phone" && phoneInCard || last === "email" && emailInCard ? "contact" : last;
  const badge = /* @__PURE__ */ jsxRuntime.jsx(
    "span",
    {
      className: "sm-ledvery-card__last",
      title: recoveryMethodIsLastUsed ? "Last used for this account" : "Last used in this browser",
      children: "Last used"
    }
  );
  const contactLabel = emailInCard && phoneInCard ? "Use phone or email" : emailInCard ? "Use email" : "Use phone";
  const onlyUsAndCanada = phoneCountries2.every((option) => option.iso === "US" || option.iso === "CA");
  const scheme = theme === "dark" ? "dark" : "light";
  const colors = THEMES[scheme];
  const tab = !surface && behind !== void 0 && !suits(behind, scheme);
  const variables = {
    "--sm-lc-surface": surface ?? (tab ? colors.tray : behind ?? colors.surface),
    "--sm-lc-tab": tab ? "12px 12px 0 0" : "0",
    "--sm-lc-tray": colors.tray,
    "--sm-lc-ring": colors.ring,
    "--sm-lc-border": colors.border,
    "--sm-lc-btn-bg": colors.btnBg,
    "--sm-lc-btn-hover": colors.btnHover,
    "--sm-lc-btn-border": colors.btnBorder,
    "--sm-lc-text": colors.text,
    "--sm-lc-muted": colors.muted,
    "--sm-lc-lockup": colors.lockup,
    "--sm-lc-primary": colors.primary,
    "--sm-lc-on-primary": colors.onPrimary,
    "--sm-lc-link": colors.link,
    "--sm-lc-segment": colors.segment,
    "--sm-lc-error": colors.error
  };
  const hrefFor = (method, current) => startHref ? startHref(method) : startPath(method, basePath, next ?? current);
  async function choose(event, method) {
    if (event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (disabled || going.current) return;
    going.current = true;
    setError(null);
    setPending(method);
    const stay = () => {
      going.current = false;
      setPending(null);
    };
    try {
      if (onSelect && await onSelect(method) === false) return stay();
      window.location.assign(await withVisitor(hrefFor(method, window.location.pathname + window.location.search)));
    } catch {
      stay();
    }
  }
  async function openContact() {
    if (disabled || going.current) return;
    going.current = true;
    setPending("contact");
    let stayHere = false;
    try {
      stayHere = Boolean(onSelect) && await onSelect?.("email") === false;
    } catch {
      stayHere = true;
    }
    going.current = false;
    setPending(null);
    if (stayHere) return;
    const zone = browserTimeZone();
    const preferred = defaultContact ?? (last === "phone" || last === "email" ? last : void 0);
    const preferPhone = preferred ? preferred === "phone" : inUsOrCanada(zone);
    setVia(phoneInCard && (preferPhone || !emailInCard) ? "phone" : "email");
    const guess = countryOfTimeZone(zone);
    setCountry(phoneCountries2.find((option) => option.iso === guess)?.iso ?? phoneCountries2[0]?.iso ?? "US");
    setError(null);
    setStep("contact");
  }
  const dialOf = (options, iso) => options.find((option) => option.iso === iso)?.dial ?? options[0]?.dial ?? "1";
  async function requestCode(channel, contact) {
    setBusy(true);
    setError(null);
    const answer = await postRoute(basePath, `${channel}-start`, { [channel]: contact });
    setBusy(false);
    const attempt = typeof answer.data.attempt_id === "string" ? answer.data.attempt_id : "";
    if (!answer.ok || !attempt) {
      if (!answer.ok && answer.status === 403 && answer.code === "TRUST_SCORE_TOO_LOW") {
        const alternatives = linked.length > 0 || Boolean(onPasskey || password);
        setError(alternatives ? "For your security, we couldn\u2019t send a code. Choose another sign-in method or try again later." : "For your security, we couldn\u2019t send a code. Please try again later.");
        if (alternatives && step === "contact") setStep("start");
        else field.current?.focus();
        return;
      }
      setError(sentenceFor(answer.ok ? { ...answer, code: "UNAVAILABLE" } : answer, channel));
      field.current?.focus();
      return;
    }
    const wait = typeof answer.data.resend_after_seconds === "number" ? answer.data.resend_after_seconds : 30;
    const to = typeof answer.data[channel] === "string" ? answer.data[channel] : contact;
    setSent({ via: channel, to, attempt, resendAt: Date.now() + wait * 1e3 });
    setNow(Date.now());
    setCode("");
    tried.current = "";
    setStep("code");
  }
  function sendCode(event) {
    event.preventDefault();
    if (busy) return;
    if (via === "email") {
      const typed = email.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed) || typed.length > 320) {
        setError("Enter your email address, like name@example.com.");
        field.current?.focus();
        return;
      }
      void requestCode("email", typed);
      return;
    }
    const number = composePhoneNumber(dialOf(phoneCountries2, country), phone);
    if (number.replace(/\D/g, "").length < 8) {
      setError("Enter your phone number with its area code.");
      field.current?.focus();
      return;
    }
    void requestCode("phone", number);
  }
  async function finish(value) {
    if (!sent || finishing.current) return;
    finishing.current = true;
    setBusy(true);
    setError(null);
    const answer = await postRoute(basePath, `${sent.via}-finish`, {
      [sent.via]: sent.to,
      code: value,
      attempt_id: sent.attempt,
      next: next ?? here
    });
    if (answer.ok) {
      const next2 = answer.data.next;
      const target = typeof next2 === "string" && next2.startsWith("/") && !next2.startsWith("//") ? next2 : "/";
      if (answer.data.is_new_user === true && offerName) {
        setAfterNext(target);
        finishing.current = false;
        setBusy(false);
        setStep("name");
        return;
      }
      if (answer.data.is_new_user === true && sent.via === "email" && offerPhoneNumber) {
        const guess = countryOfTimeZone(browserTimeZone());
        setExtraCountry(PHONE_COUNTRY_OPTIONS.some((option) => option.iso === guess) && guess ? guess : "US");
        setAfterNext(target);
        finishing.current = false;
        setBusy(false);
        setStep("phone-number");
        return;
      }
      window.location.assign(target);
      return;
    }
    const redirect = answer.data.redirect;
    if (answer.code === "READER_EMAIL_REQUIRED" && emailInCard && sent.via === "phone") {
      finishing.current = false;
      tried.current = "";
      setBusy(false);
      setCode("");
      setVia("email");
      setStep("contact");
      setError("Use your membership email first. You can add this number after checkout.");
      return;
    }
    if ((answer.code === "LINK_REQUIRED" || answer.code === "MFA_REQUIRED") && typeof redirect === "string" && /^\/(?![\\/])/.test(redirect) && new URL(redirect, window.location.origin).origin === window.location.origin) {
      window.location.assign(redirect);
      return;
    }
    if ((answer.code === "PASSWORD_SIGN_IN_REQUIRED" || answer.code === "MFA_REQUIRED" || answer.code === "MFA_SETUP_REQUIRED") && shown.includes("email")) {
      window.location.assign(await withVisitor(hrefFor("email", window.location.pathname + window.location.search)));
      return;
    }
    finishing.current = false;
    tried.current = "";
    setBusy(false);
    setError(sentenceFor(answer, sent.via));
    setCode("");
    field.current?.focus();
  }
  function typeCode(value) {
    const digits = value.replace(/\D/g, "").slice(0, CODE_DIGITS);
    setCode(digits);
    if (digits.length === CODE_DIGITS && digits !== tried.current) {
      tried.current = digits;
      void finish(digits);
    }
  }
  function submitCode(event) {
    event.preventDefault();
    if (code.length !== CODE_DIGITS) {
      setError(`Enter the ${CODE_DIGITS}-digit code.`);
      field.current?.focus();
      return;
    }
    tried.current = code;
    void finish(code);
  }
  async function savePhoneNumber(event) {
    event.preventDefault();
    if (busy) return;
    if (!extraPhone.trim()) {
      window.location.assign(afterNext);
      return;
    }
    const number = composePhoneNumber(dialOf(PHONE_COUNTRY_OPTIONS, extraCountry), extraPhone);
    if (number.replace(/\D/g, "").length < 8) {
      setError("Check the number, or skip this step.");
      field.current?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const answer = await postRoute(basePath, "phone-number", { phone: number });
    if (!answer.ok) {
      setBusy(false);
      setError(answer.status === 400 ? "That number doesn't look right. Check it, or skip this step." : sentenceFor(answer, "email"));
      field.current?.focus();
      return;
    }
    window.location.assign(afterNext);
  }
  function back(to) {
    if (busy || disabled) return;
    setError(null);
    if (step === "password" && to === "start") requestAnimationFrame(() => passwordEntry.current?.focus());
    setStep(to);
  }
  const note = footnote === void 0 ? defaultLedveryFootnote(shown, appName) : footnote;
  const errorLine = error ? /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sm-ledvery-card__error", id: errorId, role: "alert", children: error }) : null;
  const fieldProps = {
    "aria-invalid": error ? true : void 0,
    "aria-describedby": error ? errorId : void 0
  };
  const spinner = /* @__PURE__ */ jsxRuntime.jsx("span", { className: "sm-ledvery-card__spinner", "aria-hidden": "true" });
  const head = (title, to) => /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sm-ledvery-card__head", children: [
    to ? /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sm-ledvery-card__back", "aria-label": "Back", disabled: busy || disabled, onClick: () => back(to), children: /* @__PURE__ */ jsxRuntime.jsx(BackIcon, {}) }) : null,
    /* @__PURE__ */ jsxRuntime.jsx("h3", { className: "sm-ledvery-card__title", style: to ? void 0 : { marginLeft: 10 }, children: title })
  ] });
  let content;
  if (password && (step === "password" || !shown.length)) {
    content = /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
      head(
        password.registering ? "Create an account with a password" : "Sign in with a password",
        !shown.length ? null : fromContact.current && emailInCard ? "contact" : "start"
      ),
      /* @__PURE__ */ jsxRuntime.jsx("div", { ref: passwordPanel, className: "sm-ledvery-card__host", children: password.form }),
      emailInCard && /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sm-ledvery-card__alternate", children: /* @__PURE__ */ jsxRuntime.jsx(
        "button",
        {
          type: "button",
          className: "sm-ledvery-card__link",
          disabled,
          onClick: () => {
            setVia("email");
            back("contact");
          },
          children: "Email me a code instead"
        }
      ) })
    ] });
  } else if (step === "contact" && contactInCard) {
    content = /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
      head(contactLabel, "start"),
      emailInCard && phoneInCard ? /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sm-ledvery-card__segment", role: "group", "aria-label": "Get a code by", children: ["phone", "email"].map((option) => /* @__PURE__ */ jsxRuntime.jsx(
        "button",
        {
          type: "button",
          disabled: busy || disabled,
          "aria-pressed": via === option,
          onClick: () => {
            setVia(option);
            setError(null);
          },
          children: option === "phone" ? "Phone" : "Email"
        },
        option
      )) }) : null,
      via === "phone" && phoneHint && /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sm-ledvery-card__note", children: phoneHint }),
      /* @__PURE__ */ jsxRuntime.jsxs("form", { className: "sm-ledvery-card__form", noValidate: true, onSubmit: sendCode, children: [
        via === "phone" ? /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sm-ledvery-card__row", children: [
          /* @__PURE__ */ jsxRuntime.jsx(
            "select",
            {
              className: "sm-ledvery-card__field",
              "aria-label": "Country",
              disabled: busy || disabled,
              value: country,
              onChange: (event) => setCountry(event.target.value),
              children: phoneCountries2.map((option) => /* @__PURE__ */ jsxRuntime.jsx("option", { value: option.iso, children: option.iso.startsWith("+") ? option.name : `${option.iso} +${option.dial}` }, option.iso))
            }
          ),
          /* @__PURE__ */ jsxRuntime.jsx(
            "input",
            {
              ref: field,
              className: "sm-ledvery-card__field",
              type: "tel",
              inputMode: "tel",
              autoComplete: "tel-national",
              readOnly: busy || disabled,
              placeholder: "Phone number",
              "aria-label": "Phone number",
              maxLength: 32,
              value: phone,
              onChange: (event) => setPhone(event.target.value),
              ...fieldProps
            }
          )
        ] }) : /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            ref: field,
            className: "sm-ledvery-card__field",
            type: "email",
            inputMode: "email",
            autoComplete: "email",
            readOnly: busy || disabled,
            autoCapitalize: "none",
            spellCheck: false,
            placeholder: "Email address",
            "aria-label": "Email address",
            maxLength: 320,
            value: email,
            onChange: (event) => setEmail(event.target.value),
            ...fieldProps
          }
        ),
        errorLine,
        /* @__PURE__ */ jsxRuntime.jsxs("button", { type: "submit", className: "sm-ledvery-card__primary", disabled: busy, "aria-busy": busy || void 0, children: [
          busy ? spinner : null,
          "Send code"
        ] }),
        /* @__PURE__ */ jsxRuntime.jsxs("p", { className: "sm-ledvery-card__hint", children: [
          via === "phone" ? onlyUsAndCanada ? "We text a 6-digit code to US and Canadian numbers. Message and data rates may apply." : "We text you a 6-digit code. Message and data rates may apply." : "We email you a 6-digit code. No password needed.",
          via === "email" && password && /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
            /* @__PURE__ */ jsxRuntime.jsx("br", {}),
            /* @__PURE__ */ jsxRuntime.jsx(
              "button",
              {
                className: "sm-ledvery-card__link",
                type: "button",
                disabled: busy || disabled,
                onClick: () => openPassword(true),
                children: "Use a password instead"
              }
            )
          ] })
        ] })
      ] })
    ] });
  } else if (step === "code" && sent) {
    const wait = Math.max(0, Math.ceil((sent.resendAt - now) / 1e3));
    content = /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
      head(sent.via === "email" ? "Check your email" : "Check your messages", "contact"),
      /* @__PURE__ */ jsxRuntime.jsxs("p", { className: "sm-ledvery-card__text", children: [
        "Enter the 6-digit code we sent to",
        " ",
        /* @__PURE__ */ jsxRuntime.jsx("strong", { className: sent.via === "phone" ? "sm-ledvery-card__number" : void 0, children: sent.via === "phone" ? displayPhoneNumber(sent.to) : sent.to }),
        "."
      ] }),
      /* @__PURE__ */ jsxRuntime.jsxs("form", { className: "sm-ledvery-card__form", noValidate: true, onSubmit: submitCode, children: [
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            ref: field,
            className: "sm-ledvery-card__field sm-ledvery-card__code",
            type: "text",
            inputMode: "numeric",
            autoComplete: "one-time-code",
            "aria-label": "6-digit code",
            maxLength: CODE_DIGITS + 4,
            value: code,
            onChange: (event) => typeCode(event.target.value),
            ...fieldProps
          }
        ),
        errorLine,
        /* @__PURE__ */ jsxRuntime.jsxs("button", { type: "submit", className: "sm-ledvery-card__primary", disabled: busy, "aria-busy": busy || void 0, children: [
          busy ? spinner : null,
          "Continue"
        ] }),
        /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sm-ledvery-card__links", children: [
          /* @__PURE__ */ jsxRuntime.jsx(
            "button",
            {
              type: "button",
              className: "sm-ledvery-card__link",
              disabled: busy || wait > 0,
              onClick: () => void requestCode(sent.via, sent.to),
              children: wait > 0 ? `Send a new code in 0:${String(wait).padStart(2, "0")}` : "Send a new code"
            }
          ),
          /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", className: "sm-ledvery-card__link", disabled: busy, onClick: () => back("contact"), children: sent.via === "email" ? "Use another email" : "Use another number" })
        ] })
      ] })
    ] });
  } else if (step === "name") {
    content = /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
      head(appName ? `Welcome to ${appName}` : "Welcome", null),
      /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sm-ledvery-card__text", children: "You\u2019re signed in. What should we call you?" }),
      /* @__PURE__ */ jsxRuntime.jsx(react.SignalForm, { id: notchId + "-name", onSubmit: async (event) => {
        event.preventDefault();
        if (finishing.current) return;
        if (!name.trim()) {
          setError("Enter your name or skip this step.");
          event.currentTarget.querySelector("input")?.focus();
          return;
        }
        finishing.current = true;
        setBusy(true);
        setError(null);
        const answer = await postRoute(basePath, "profile-name", { full_name: name.trim() });
        if (answer.ok) return window.location.assign(afterNext);
        finishing.current = false;
        setBusy(false);
        setError("We couldn\u2019t save your name. Try again or skip this step.");
      }, children: /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sm-ledvery-card__form", children: [
        /* @__PURE__ */ jsxRuntime.jsx(
          react.SignalInput,
          {
            className: "sm-ledvery-card__field",
            name: "full_name",
            "aria-label": "Your name",
            autoFocus: true,
            autoComplete: "name",
            placeholder: "Your name",
            maxLength: 100,
            required: true,
            value: name,
            onChange: (event) => setName(event.target.value),
            ...fieldProps
          }
        ),
        errorLine,
        /* @__PURE__ */ jsxRuntime.jsx("button", { className: "sm-ledvery-card__primary", type: "submit", disabled: busy, children: "Save and continue" }),
        /* @__PURE__ */ jsxRuntime.jsx(
          "button",
          {
            className: "sm-ledvery-card__link",
            type: "button",
            disabled: busy,
            onClick: () => window.location.assign(afterNext),
            children: "Skip for now"
          }
        )
      ] }) })
    ] });
  } else if (step === "phone-number") {
    content = /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
      head("Add a phone number?", null),
      /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sm-ledvery-card__text", children: "Optional. It stays with your account, and we won't text it." }),
      /* @__PURE__ */ jsxRuntime.jsxs("form", { className: "sm-ledvery-card__form", noValidate: true, onSubmit: savePhoneNumber, children: [
        /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sm-ledvery-card__row", children: [
          /* @__PURE__ */ jsxRuntime.jsx(
            "select",
            {
              className: "sm-ledvery-card__field",
              "aria-label": "Country",
              value: extraCountry,
              onChange: (event) => setExtraCountry(event.target.value),
              children: PHONE_COUNTRY_OPTIONS.map((option) => /* @__PURE__ */ jsxRuntime.jsx("option", { value: option.iso, children: `${option.name} +${option.dial}` }, option.iso))
            }
          ),
          /* @__PURE__ */ jsxRuntime.jsx(
            "input",
            {
              ref: field,
              className: "sm-ledvery-card__field",
              type: "tel",
              inputMode: "tel",
              autoComplete: "tel-national",
              placeholder: "Phone number",
              "aria-label": "Phone number",
              maxLength: 32,
              value: extraPhone,
              onChange: (event) => setExtraPhone(event.target.value),
              ...fieldProps
            }
          )
        ] }),
        errorLine,
        /* @__PURE__ */ jsxRuntime.jsxs("button", { type: "submit", className: "sm-ledvery-card__primary", disabled: busy, "aria-busy": busy || void 0, children: [
          busy ? spinner : null,
          "Save and continue"
        ] }),
        /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sm-ledvery-card__links", style: { justifyContent: "center" }, children: /* @__PURE__ */ jsxRuntime.jsx(
          "button",
          {
            type: "button",
            className: "sm-ledvery-card__link",
            disabled: busy,
            onClick: () => {
              setBusy(true);
              window.location.assign(afterNext);
            },
            children: "Skip for now"
          }
        ) })
      ] })
    ] });
  } else {
    content = /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
      errorLine,
      /* @__PURE__ */ jsxRuntime.jsx("div", { className: "sm-ledvery-card__list", children: buttons.map((method) => {
        if (method === "passkey") return /* @__PURE__ */ jsxRuntime.jsxs(
          "button",
          {
            type: "button",
            className: "sm-ledvery-card__button",
            disabled: disabled || pending !== null,
            "data-method": "passkey",
            onClick: () => {
              setError(null);
              void onPasskey?.();
            },
            children: [
              /* @__PURE__ */ jsxRuntime.jsxs(
                "svg",
                {
                  style: icon(20, "currentColor", 2),
                  width: "20",
                  height: "20",
                  viewBox: "0 0 24 24",
                  "aria-hidden": "true",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: "2",
                  strokeLinecap: "round",
                  strokeLinejoin: "round",
                  children: [
                    /* @__PURE__ */ jsxRuntime.jsx("circle", { cx: "8", cy: "8", r: "4" }),
                    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M1 21a7 7 0 0 1 12-5" }),
                    /* @__PURE__ */ jsxRuntime.jsx("circle", { cx: "18", cy: "11", r: "3" }),
                    /* @__PURE__ */ jsxRuntime.jsx("path", { d: "M18 14v7m0-3h2m-2 3h2" })
                  ]
                }
              ),
              /* @__PURE__ */ jsxRuntime.jsx("span", { className: "sm-ledvery-card__label", children: "Use a passkey" }),
              remembered === method && badge
            ]
          },
          method
        );
        if (method === "contact") return /* @__PURE__ */ jsxRuntime.jsxs(
          "button",
          {
            type: "button",
            className: "sm-ledvery-card__button",
            disabled,
            "aria-disabled": disabled || pending !== null && pending !== "contact" || void 0,
            "aria-busy": pending === "contact" || void 0,
            "data-method": "contact",
            onClick: () => void openContact(),
            children: [
              pending === "contact" ? spinner : /* @__PURE__ */ jsxRuntime.jsx(PersonIcon, { color: colors.text }),
              /* @__PURE__ */ jsxRuntime.jsx("span", { className: "sm-ledvery-card__label", children: contactLabel }),
              remembered === method && badge
            ]
          },
          method
        );
        const working = pending === method;
        const off = disabled || pending !== null && !working;
        return /* @__PURE__ */ jsxRuntime.jsxs(
          "a",
          {
            className: "sm-ledvery-card__button",
            href: disabled ? void 0 : hrefFor(method, here),
            role: disabled ? "link" : void 0,
            "aria-disabled": off || void 0,
            "aria-busy": working || void 0,
            "data-method": method,
            onClick: (event) => void choose(event, method),
            children: [
              working ? spinner : /* @__PURE__ */ jsxRuntime.jsx(MethodMark, { method, text: colors.text, apple: colors.apple }),
              /* @__PURE__ */ jsxRuntime.jsxs("span", { className: "sm-ledvery-card__label", children: [
                "Continue with ",
                LABELS[method]
              ] }),
              remembered === method && badge
            ]
          },
          method
        );
      }) }),
      note !== null && note !== false && note !== "" ? /* @__PURE__ */ jsxRuntime.jsx("p", { className: "sm-ledvery-card__note", children: note }) : null
    ] });
  }
  return /* @__PURE__ */ jsxRuntime.jsxs("div", { className: className ? `sm-ledvery-card ${className}` : "sm-ledvery-card", style: variables, ref: root, "data-look": LEDVERY_CARD_LOOK, children: [
    /* @__PURE__ */ jsxRuntime.jsx("style", { children: CSS }),
    /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sm-ledvery-card__tray", role: "group", "aria-labelledby": notchId, children: [
      /* @__PURE__ */ jsxRuntime.jsxs("div", { className: "sm-ledvery-card__notch", id: notchId, children: [
        /* @__PURE__ */ jsxRuntime.jsx(LockIcon, { color: colors.muted }),
        /* @__PURE__ */ jsxRuntime.jsx("span", { className: "sm-ledvery-card__secured", children: "Secured by" }),
        /* @__PURE__ */ jsxRuntime.jsx(LedveryLockup, {})
      ] }),
      content
    ] }),
    step === "start" && password && shown.length > 0 && /* @__PURE__ */ jsxRuntime.jsxs(
      "button",
      {
        type: "button",
        className: "sm-ledvery-card__password",
        ref: passwordEntry,
        disabled: disabled || pending !== null,
        onClick: () => openPassword(false),
        children: [
          /* @__PURE__ */ jsxRuntime.jsx("span", { "aria-hidden": "true", children: "\u25B8" }),
          /* @__PURE__ */ jsxRuntime.jsxs("span", { children: [
            "Sign in with ",
            appName ? `your ${appName}` : "your",
            " password"
          ] })
        ]
      }
    )
  ] });
}
var OFFSCREEN_STYLE = {
  position: "absolute",
  left: "-9999px",
  top: "-9999px",
  opacity: 0,
  pointerEvents: "none",
  width: 0,
  height: 0,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  clipPath: "inset(50%)",
  border: 0,
  padding: 0,
  margin: 0,
  whiteSpace: "nowrap"
};
function RegisterHoneypot({
  name = "website",
  value,
  onChange,
  id,
  className,
  label = "Leave this field empty"
}) {
  const inputId = id || `sm_hp_${name}`;
  return /* @__PURE__ */ jsxRuntime.jsxs(
    "div",
    {
      "aria-hidden": "true",
      style: OFFSCREEN_STYLE,
      tabIndex: -1,
      "data-testid": "sm-register-honeypot",
      children: [
        /* @__PURE__ */ jsxRuntime.jsx("label", { htmlFor: inputId, children: label }),
        /* @__PURE__ */ jsxRuntime.jsx(
          "input",
          {
            type: "text",
            id: inputId,
            name,
            value,
            onChange,
            tabIndex: -1,
            autoComplete: "off",
            className
          }
        )
      ]
    }
  );
}
function useHoneypot(defaultField = "website") {
  const [value, setValue] = React.useState("");
  const onChange = React.useCallback((e) => {
    setValue(e.target.value);
  }, []);
  const reset = React.useCallback(() => {
    setValue("");
  }, []);
  return {
    value,
    setValue,
    honeypotProps: {
      name: defaultField,
      value,
      onChange
    },
    honeypotPayload: value ? { [defaultField]: value } : {},
    reset
  };
}

// src/validation.ts
var phoneCountries = [
  { code: "US", name: "United States", dialCode: "+1" },
  { code: "CA", name: "Canada", dialCode: "+1" },
  { code: "GB", name: "United Kingdom", dialCode: "+44" },
  { code: "AU", name: "Australia", dialCode: "+61" },
  { code: "DE", name: "Germany", dialCode: "+49" },
  { code: "FR", name: "France", dialCode: "+33" },
  { code: "IT", name: "Italy", dialCode: "+39" },
  { code: "ES", name: "Spain", dialCode: "+34" },
  { code: "NL", name: "Netherlands", dialCode: "+31" },
  { code: "SE", name: "Sweden", dialCode: "+46" },
  { code: "JP", name: "Japan", dialCode: "+81" },
  { code: "KR", name: "South Korea", dialCode: "+82" },
  { code: "CN", name: "China", dialCode: "+86" },
  { code: "SG", name: "Singapore", dialCode: "+65" },
  { code: "IN", name: "India", dialCode: "+91" },
  { code: "AE", name: "UAE", dialCode: "+971" },
  { code: "ZA", name: "South Africa", dialCode: "+27" },
  { code: "NG", name: "Nigeria", dialCode: "+234" },
  { code: "BR", name: "Brazil", dialCode: "+55" },
  { code: "MX", name: "Mexico", dialCode: "+52" },
  { code: "NZ", name: "New Zealand", dialCode: "+64" }
];
function normalizePhone(input) {
  if (!input || typeof input !== "string") return "";
  const trimmed = input.trim();
  if (!trimmed) return "";
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (trimmed.startsWith("+")) return `+${digits}`;
  if (trimmed.startsWith("00") && digits.length > 2) return `+${digits.slice(2)}`;
  return `+${digits}`;
}
function composePhone(countryDialCode, localNumber) {
  const dial = normalizePhone(countryDialCode);
  if (!dial) return "";
  const localDigits = (localNumber || "").replace(/\D/g, "");
  if (!localDigits) return "";
  return `${dial}${localDigits}`;
}
var validators = {
  /**
   * Validate email address format.
   * Matches RFC 5322 simplified pattern used by ScaleMule backend.
   */
  email: (email) => {
    if (!email || typeof email !== "string") return false;
    if (email.length > 254) return false;
    const atIndex = email.lastIndexOf("@");
    if (atIndex === -1 || atIndex > 64) return false;
    const re = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    return re.test(email);
  },
  /**
   * Validate password strength.
   * Returns detailed result with errors and strength indicator.
   */
  password: (password) => {
    const errors = [];
    if (!password || typeof password !== "string") {
      return { valid: false, errors: ["Password is required"], strength: "weak" };
    }
    if (password.length < 8) {
      errors.push("At least 8 characters required");
    }
    if (password.length > 128) {
      errors.push("Maximum 128 characters");
    }
    let score = 0;
    if (password.length >= 8) score++;
    if (password.length >= 12) score++;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
    if (/\d/.test(password)) score++;
    if (/[^a-zA-Z0-9]/.test(password)) score++;
    let strength = "weak";
    if (score >= 4) strength = "strong";
    else if (score >= 3) strength = "good";
    else if (score >= 2) strength = "fair";
    return {
      valid: errors.length === 0,
      errors,
      strength
    };
  },
  /**
   * Validate phone number in E.164 format.
   * ScaleMule requires E.164 format: +[country code][number]
   */
  phone: (phone) => {
    if (!phone || typeof phone !== "string") {
      return { valid: false, formatted: null, error: "Phone number is required" };
    }
    const rawDigits = phone.trim().replace(/\D/g, "");
    const hasIntlPrefix = phone.trim().startsWith("+") || phone.trim().startsWith("00");
    if (!hasIntlPrefix && /^\d{10}$/.test(rawDigits)) {
      return {
        valid: false,
        formatted: `+1${rawDigits}`,
        error: "Add country code (e.g., +1 for US)"
      };
    }
    const cleaned = normalizePhone(phone);
    const e164Regex = /^\+[1-9]\d{1,14}$/;
    if (e164Regex.test(cleaned)) {
      return { valid: true, formatted: cleaned, error: null };
    }
    return {
      valid: false,
      formatted: null,
      error: "Use E.164 format: +[country code][number]"
    };
  },
  /**
   * Validate username format.
   * Alphanumeric with underscores, 3-30 characters.
   */
  username: (username) => {
    if (!username || typeof username !== "string") {
      return { valid: false, error: "Username is required" };
    }
    if (username.length < 3) {
      return { valid: false, error: "At least 3 characters required" };
    }
    if (username.length > 30) {
      return { valid: false, error: "Maximum 30 characters" };
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
      return { valid: false, error: "Only letters, numbers, and underscores allowed" };
    }
    if (/^[_0-9]/.test(username)) {
      return { valid: false, error: "Must start with a letter" };
    }
    return { valid: true, error: null };
  },
  /**
   * Validate UUID format.
   * Accepts UUIDv1, v4, v7 formats.
   */
  uuid: (uuid) => {
    if (!uuid || typeof uuid !== "string") return false;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return uuidRegex.test(uuid);
  },
  /**
   * Validate URL format.
   */
  url: (url) => {
    if (!url || typeof url !== "string") return false;
    try {
      const parsed = new URL(url);
      return ["http:", "https:"].includes(parsed.protocol);
    } catch {
      return false;
    }
  },
  /**
   * Validate file size against ScaleMule limits.
   * Default max is 100MB, can be customized per application.
   */
  fileSize: (bytes, maxMB = 100) => {
    if (!Number.isFinite(bytes) || bytes < 0) {
      return { valid: false, error: "Invalid file size" };
    }
    if (!Number.isFinite(maxMB) || maxMB <= 0) {
      return { valid: false, error: "Invalid max file size" };
    }
    const maxBytes = maxMB * 1024 * 1024;
    if (bytes > maxBytes) {
      return { valid: false, error: `File exceeds ${maxMB}MB limit` };
    }
    if (bytes === 0) {
      return { valid: false, error: "File is empty" };
    }
    return { valid: true, error: null };
  },
  /**
   * Validate file type against allowed MIME types.
   */
  fileType: (mimeType, allowed = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"]) => {
    if (!mimeType || typeof mimeType !== "string") {
      return { valid: false, error: "Unknown file type" };
    }
    if (allowed.includes(mimeType)) {
      return { valid: true, error: null };
    }
    const category = mimeType.split("/")[0];
    if (allowed.includes(`${category}/*`)) {
      return { valid: true, error: null };
    }
    return { valid: false, error: `File type ${mimeType} not allowed` };
  },
  /**
   * Sanitize and validate a display name.
   */
  displayName: (name) => {
    if (!name || typeof name !== "string") {
      return { valid: false, sanitized: "", error: "Display name is required" };
    }
    const sanitized = name.trim().replace(/\s+/g, " ");
    if (sanitized.length < 1) {
      return { valid: false, sanitized, error: "Display name is required" };
    }
    if (sanitized.length > 100) {
      return { valid: false, sanitized: sanitized.slice(0, 100), error: "Maximum 100 characters" };
    }
    if (/[\x00-\x1F\x7F]/.test(sanitized)) {
      return { valid: false, sanitized: sanitized.replace(/[\x00-\x1F\x7F]/g, ""), error: "Invalid characters" };
    }
    return { valid: true, sanitized, error: null };
  }
};
function validateForm(data, rules) {
  const errors = {};
  for (const [field, validator] of Object.entries(rules)) {
    if (!validator) continue;
    const value = data[field];
    const result = validator(value);
    if (typeof result === "boolean") {
      if (!result) {
        errors[field] = "Invalid value";
      }
    } else if (!result.valid) {
      errors[field] = result.error || "Invalid value";
    }
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}
var SENSITIVE_KEYS = /* @__PURE__ */ new Set([
  "password",
  "token",
  "secret",
  "key",
  "authorization",
  "cookie",
  "session",
  "credential",
  "api_key",
  "apikey",
  "api-key",
  "access_token",
  "refresh_token",
  "private_key",
  "client_secret"
]);
function isSensitiveKey(key) {
  const lower = key.toLowerCase();
  return SENSITIVE_KEYS.has(lower) || Array.from(SENSITIVE_KEYS).some((s) => lower.includes(s));
}
function sanitizeForLog(data) {
  if (data === null || data === void 0) {
    return data;
  }
  if (typeof data !== "object") {
    return data;
  }
  if (Array.isArray(data)) {
    return data.map(sanitizeForLog);
  }
  const sanitized = {};
  for (const [key, value] of Object.entries(data)) {
    if (isSensitiveKey(key)) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      sanitized[key] = sanitizeForLog(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}
function createSafeLogger(prefix) {
  return {
    log: (message, data) => {
      console.log(`${prefix} ${message}`, data ? sanitizeForLog(data) : "");
    },
    info: (message, data) => {
      console.info(`${prefix} ${message}`, data ? sanitizeForLog(data) : "");
    },
    warn: (message, data) => {
      console.warn(`${prefix} ${message}`, data ? sanitizeForLog(data) : "");
    },
    error: (message, data) => {
      console.error(`${prefix} ${message}`, data ? sanitizeForLog(data) : "");
    }
  };
}
function LedveryAppCard({ basePath = "/api/auth/ledvery", contactOnly, ...props }) {
  const [choices, setChoices] = React.useState();
  const [attempt, retry] = React.useState(0);
  React.useEffect(() => {
    const controller = new AbortController();
    let current = true;
    const timeout = setTimeout(() => controller.abort(), 8e3);
    async function load() {
      try {
        const endpoint2 = new URL(basePath + "/methods", window.location.origin);
        if (endpoint2.origin !== window.location.origin) throw new Error("Invalid sign-in path");
        const result = await fetch(endpoint2, {
          cache: "no-store",
          credentials: "same-origin",
          redirect: "error",
          signal: controller.signal
        });
        if (!result.ok) throw new Error("Methods unavailable");
        const { methods, inCard } = await result.json();
        if (!Array.isArray(methods) || typeof inCard?.email !== "boolean" || typeof inCard.phone !== "boolean" || !Array.isArray(inCard.phoneCountryCodes)) throw new Error("Invalid methods");
        const enabled = orderLedverySignInMethods(methods).filter((method) => method === "email" ? inCard.email : !contactOnly);
        if (current) setChoices(enabled.length ? { path: basePath, methods: enabled, inCard } : null);
      } catch {
        if (current) setChoices(null);
      } finally {
        clearTimeout(timeout);
      }
    }
    void load();
    return () => {
      current = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt, basePath, contactOnly]);
  if (choices === null) return /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
    /* @__PURE__ */ jsxRuntime.jsxs("div", { role: "status", children: [
      "Some sign-in options are unavailable.",
      " ",
      /* @__PURE__ */ jsxRuntime.jsx("button", { type: "button", onClick: () => {
        setChoices(void 0);
        retry((n) => n + 1);
      }, children: "Try again" })
    ] }),
    props.password && /* @__PURE__ */ jsxRuntime.jsx(LedverySignInCard, { ...props, methods: [] })
  ] });
  if (!choices || choices.path !== basePath) return /* @__PURE__ */ jsxRuntime.jsx("div", { role: "status", "aria-busy": "true", children: "Loading sign-in options\u2026" });
  return /* @__PURE__ */ jsxRuntime.jsx(LedverySignInCard, { ...props, basePath, methods: choices.methods, inCard: choices.inCard });
}
function LedveryLinkCard({ appName, basePath, back }) {
  const id = React.useId();
  const [token, setToken] = React.useState("");
  const [mfa, setMfa] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [expired, setExpired] = React.useState(false);
  const input = {
    width: "100%",
    color: "inherit",
    backgroundColor: "transparent",
    border: "1px solid #97a5bd",
    boxSizing: "border-box",
    borderRadius: 10,
    minHeight: 46,
    padding: "10px 12px",
    fontSize: 16
  };
  return /* @__PURE__ */ jsxRuntime.jsxs("section", { style: { maxWidth: 420, margin: "8vh auto", padding: 22, fontFamily: "system-ui, sans-serif" }, children: [
    /* @__PURE__ */ jsxRuntime.jsxs("h1", { style: { fontSize: 24, lineHeight: 1.25 }, children: [
      "Connect your ",
      appName,
      " account"
    ] }),
    /* @__PURE__ */ jsxRuntime.jsxs("p", { style: { margin: "12px 0 20px" }, children: [
      "Confirm your existing ",
      appName,
      " password to keep your account and use this sign-in next time."
    ] }),
    /* @__PURE__ */ jsxRuntime.jsx(react.SignalForm, { id, onSubmit: async (event) => {
      event.preventDefault();
      if (busy || expired) return;
      const values = new FormData(event.currentTarget);
      setBusy(true);
      setError("");
      const result = await connectLedveryAccount({
        password: String(values.get("password") ?? ""),
        emailCodeToken: token || void 0,
        emailCode: String(values.get("email_code") ?? "") || void 0,
        mfaCode: String(values.get("mfa_code") ?? "") || void 0
      }, { basePath });
      setBusy(false);
      switch (result.status) {
        case "signed_in": {
          const url = new URL(result.next, window.location.origin);
          window.location.assign(url.origin === window.location.origin ? url.href : "/");
          return;
        }
        case "account_changed":
          window.location.replace("/");
          return;
        case "code_required":
          setToken(result.emailCodeToken);
          return;
        case "mfa_required":
          setMfa(true);
          return;
        case "expired":
          setExpired(true);
          setError("This request expired. Start again to connect your account.");
          return;
        case "rate_limited":
          setError("Please wait a moment before trying again.");
          return;
        case "refused":
          setError("Check your password and any codes, then try again.");
          return;
        default:
          setError("We could not connect your account. Please try again.");
      }
    }, children: /* @__PURE__ */ jsxRuntime.jsxs("div", { style: { display: "grid", gap: 12 }, children: [
      /* @__PURE__ */ jsxRuntime.jsxs("label", { htmlFor: id + "-pw", children: [
        appName,
        " password"
      ] }),
      /* @__PURE__ */ jsxRuntime.jsx(react.SignalInput, { id: id + "-pw", style: input, type: "password", name: "password", autoComplete: "current-password", required: true, maxLength: 1024 }),
      token && /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
        /* @__PURE__ */ jsxRuntime.jsx("label", { htmlFor: id + "-code", children: "Code sent to your email" }),
        /* @__PURE__ */ jsxRuntime.jsx(react.SignalInput, { id: id + "-code", type: "text", style: input, name: "email_code", required: true, maxLength: 16, autoComplete: "one-time-code", inputMode: "numeric", autoFocus: true })
      ] }),
      mfa && /* @__PURE__ */ jsxRuntime.jsxs(jsxRuntime.Fragment, { children: [
        /* @__PURE__ */ jsxRuntime.jsx("label", { htmlFor: id + "-mfa", children: "Authenticator or backup code" }),
        /* @__PURE__ */ jsxRuntime.jsx(react.SignalInput, { id: id + "-mfa", style: input, type: "text", name: "mfa_code", required: true, maxLength: 128, autoComplete: "one-time-code", autoFocus: true })
      ] }),
      error && /* @__PURE__ */ jsxRuntime.jsx("p", { role: "alert", style: { background: "#fff1ef", padding: 10, color: "#902314", borderRadius: 8 }, children: error }),
      /* @__PURE__ */ jsxRuntime.jsx("button", { disabled: busy || expired, type: "submit", style: { ...input, fontWeight: 600, border: 0, background: "#103573", color: "white", cursor: "pointer" }, children: busy ? "Connecting\u2026" : "Connect my account" }),
      /* @__PURE__ */ jsxRuntime.jsx("a", { href: back, style: { textAlign: "center", textDecoration: "underline" }, children: "Back to sign in" })
    ] }) })
  ] });
}

Object.defineProperty(exports, "MoneyClient", {
  enumerable: true,
  get: function () { return money.MoneyClient; }
});
Object.defineProperty(exports, "createMoneyClient", {
  enumerable: true,
  get: function () { return money.createMoneyClient; }
});
exports.FeedbackWidget = FeedbackWidget;
exports.LEDVERY_SIGN_IN_METHODS = LEDVERY_SIGN_IN_METHODS;
exports.LedveryAppCard = LedveryAppCard;
exports.LedveryArrival = LedveryArrival;
exports.LedveryLinkCard = LedveryLinkCard;
exports.LedverySignInCard = LedverySignInCard;
exports.NarrationPlayer = NarrationPlayer;
exports.RegisterHoneypot = RegisterHoneypot;
exports.ScaleMuleApiError = ScaleMuleApiError;
exports.ScaleMuleClient = ScaleMuleClient;
exports.ScaleMuleMedia = ScaleMuleMedia;
exports.ScaleMuleProvider = ScaleMuleProvider;
exports.VoteButton = VoteButton;
exports.captureLedveryArrival = captureLedveryArrival;
exports.composePhone = composePhone;
exports.connectLedveryAccount = connectLedveryAccount;
exports.createClient = createClient;
exports.createSafeLogger = createSafeLogger;
exports.forgetLedveryPreferences = forgetLedveryPreferences;
exports.ledveryArrival = ledveryArrival;
exports.ledverySignInUrl = ledverySignInUrl;
exports.normalizePhone = normalizePhone;
exports.phoneCountries = phoneCountries;
exports.sanitizeForLog = sanitizeForLog;
exports.startLedverySignIn = startLedverySignIn;
exports.useAnalytics = useAnalytics;
exports.useAudio = useAudio;
exports.useAuth = useAuth;
exports.useBilling = useBilling;
exports.useContent = useContent;
exports.useExperiment = useExperiment;
exports.useFeatureFlags = useFeatureFlags;
exports.useFeedback = useFeedback;
exports.useFileStatus = useFileStatus;
exports.useHoneypot = useHoneypot;
exports.useMedia = useMedia;
exports.useMoney = useMoney;
exports.useMoneyClient = useMoneyClient;
exports.usePushNotifications = usePushNotifications;
exports.useRealtime = useRealtime;
exports.useScaleMule = useScaleMule;
exports.useScaleMuleClient = useScaleMuleClient;
exports.useShare = useShare;
exports.useTtsJob = useTtsJob;
exports.useUser = useUser;
exports.useVote = useVote;
exports.validateForm = validateForm;
exports.validators = validators;
