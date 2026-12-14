/**
 * Server-Side ScaleMule Client
 *
 * Stateless client for use in Next.js API routes.
 * Does not manage sessions - that's handled by cookies.
 */

import { experimentVariant, exposureEvent, type ExperimentAssignment } from '@scalemule/sdk'
import { createMoneyClient } from '@scalemule/money'
import type { MoneyClient } from '@scalemule/money'
import { ScaleMuleApiError } from '../types'
import type {
  ApiError,
  User,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  ListFilesParams,
  ListFilesResponse,
  StorageFile,
  UploadResponse,
  ClientContext,
} from '../types'
import { buildClientContextHeaders } from './context'
import { isSafePathSegment, hasUnsafePathSyntax } from './path-safety'

/** Validate and encode an id placed in a gateway path. */
function encodePathSegment(value: unknown, name: string): string {
  if (!isSafePathSegment(value)) {
    throw new ScaleMuleApiError({ code: 'INVALID_PATH', message: `Invalid ${name}` }, 400)
  }
  return encodeURIComponent(value)
}
import { withErrorContext } from '../error-context'

// ============================================================================
// Environment Presets
// ============================================================================

type ScaleMuleEnvironment = 'dev' | 'prod'

const GATEWAY_URLS: Record<ScaleMuleEnvironment, string> = {
  dev: 'https://api-dev.scalemule.com',
  prod: 'https://api.scalemule.com',
}

// ============================================================================
// Configuration
// ============================================================================

export interface ServerConfig {
  /** Your ScaleMule API key (use env var, never hardcode) */
  apiKey: string
  /** Environment: 'dev' or 'prod' - automatically sets gateway URL */
  environment?: ScaleMuleEnvironment
  /** Custom gateway URL (overrides environment preset) */
  gatewayUrl?: string
  /** Enable debug logging */
  debug?: boolean
  /** Callback when a 401 auto-refresh starts */
  onRefreshStart?: () => void
  /** Callback when a 401 auto-refresh finishes */
  onRefreshEnd?: () => void
  /** Callback when a 401 auto-refresh fails */
  onAutoRefreshFailed?: (error: ApiError) => void
}

export function resolveGatewayUrl(config: ServerConfig): string {
  if (config.gatewayUrl) return config.gatewayUrl
  if (process.env.SCALEMULE_API_URL) return process.env.SCALEMULE_API_URL
  // SCALEMULE_GATEWAY_URL is the name most apps actually set (it mirrors the
  // client-side NEXT_PUBLIC_SCALEMULE_GATEWAY_URL). Without this fallback, a
  // cell-resident app that sets only SCALEMULE_GATEWAY_URL silently gets the
  // DEFAULT platform gateway here and validates sessions against the wrong
  // cell — the root cause of MergeYard's post-multi-cell SESSION_EXPIRED bug.
  if (process.env.SCALEMULE_GATEWAY_URL) return process.env.SCALEMULE_GATEWAY_URL
  return GATEWAY_URLS[config.environment || 'prod']
}

// ============================================================================
// Server Client
// ============================================================================

export class ScaleMuleServer {
  private apiKey: string
  private gatewayUrl: string
  private debug: boolean
  private onRefreshStart?: () => void
  private onRefreshEnd?: () => void
  private onAutoRefreshFailed?: (error: ApiError) => void
  money: MoneyClient

  constructor(config: ServerConfig) {
    this.apiKey = config.apiKey
    this.gatewayUrl = resolveGatewayUrl(config)
    this.debug = config.debug || false
    this.onRefreshStart = config.onRefreshStart
    this.onRefreshEnd = config.onRefreshEnd
    this.onAutoRefreshFailed = config.onAutoRefreshFailed
    this.money = createMoneyClient({
      apiKey: this.apiKey,
      gatewayUrl: this.gatewayUrl,
      fetch: globalThis.fetch.bind(globalThis),
    })
  }

  moneyWithSession(sessionToken: string): MoneyClient {
    return this.money.withAccessToken(sessionToken)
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
  private async request<T>(
    method: string,
    path: string,
    options: {
      body?: unknown
      userId?: string
      sessionToken?: string
      clientContext?: ClientContext
      onTokenRotated?: (newToken: string) => void
      isAutoRefresh?: boolean
      sensitive?: boolean
    } = {}
  ): Promise<T> {
    if (hasUnsafePathSyntax(path)) {
      throw new ScaleMuleApiError({ code: 'INVALID_PATH', message: 'Refusing a request path with dot segments or backslashes' }, 400)
    }
    const url = `${this.gatewayUrl}${path}`

    const headers: Record<string, string> = {
      'x-api-key': this.apiKey,
      'Content-Type': 'application/json',
      // Forward client context headers if provided
      ...buildClientContextHeaders(options.clientContext),
    }

    if (options.sessionToken) {
      headers['Authorization'] = `Bearer ${options.sessionToken}`
    }

    if (this.debug) {
      console.log(`[ScaleMule Server] ${method} ${path}`)
      if (options.clientContext) {
        console.log(`[ScaleMule Server] Client context: IP=${options.clientContext.ip}, UA=${options.clientContext.userAgent?.substring(0, 50)}...`)
      }
    }

    try {
      const response = await fetch(url, {
        method,
        ...(options.sensitive ? { cache: 'no-store' as const, redirect: 'error' as const } : {}),
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
      })

      // Capture rotated session token from gateway
      const rotated = response.headers.get('x-rotated-session-token')
      if (rotated && options.onTokenRotated) {
        options.onTokenRotated(rotated)
      }

      const text = await response.text()
      let responseData: Record<string, unknown> | null = null
      try {
        responseData = text ? JSON.parse(text) : null
      } catch {
        // Non-JSON response
      }

      if (!response.ok || responseData?.success === false) {
        const baseError: ApiError = (responseData?.error as ApiError) || {
          code: `HTTP_${response.status}`,
          message: (responseData?.message as string) || text || response.statusText,
        }
        // Lift Signals context (request id, trace id, raw problem) off the
        // envelope and headers. Returns a copy, so `responseData.error` is
        // never mutated into a self-referencing object.
        const error: ApiError = withErrorContext(baseError, responseData, response.headers)

        // Handle 401 Unauthorized — trigger auto-refresh unless this is already a refresh request
        if (response.status === 401 && options.sessionToken && !options.isAutoRefresh && !options.sensitive) {
          if (this.debug) console.log('[ScaleMule Server] 401 received, attempting auto-refresh...')
          
          try {
            this.onRefreshStart?.()
            
            // Call refresh endpoint
            const refreshData = await this.auth.refresh(options.sessionToken, {
              clientContext: options.clientContext,
              isAutoRefresh: true, // Prevent infinite loops
            })

            const newToken = refreshData.session_token
            if (this.debug) console.log('[ScaleMule Server] Auto-refresh succeeded, retrying original request...')
            
            // Notify caller that token changed so they can update cookies
            options.onTokenRotated?.(newToken)

            // Retry the original request once with the new token
            return this.request<T>(method, path, {
              ...options,
              sessionToken: newToken,
              isAutoRefresh: true, // Don't refresh again on this retry
            })
          } catch (refreshErr) {
            if (this.debug) console.error('[ScaleMule Server] Auto-refresh failed:', refreshErr)
            const refreshApiError: ApiError = refreshErr instanceof ScaleMuleApiError 
              ? { code: refreshErr.code, message: refreshErr.message } 
              : { code: 'REFRESH_FAILED', message: 'Auto-refresh failed' }
            
            this.onAutoRefreshFailed?.(refreshApiError)
            throw new ScaleMuleApiError(error, response.status) // Throw original 401 error
          } finally {
            this.onRefreshEnd?.()
          }
        }

        throw new ScaleMuleApiError(error, response.status)
      }

      // Unwrap envelope: backend may return { data: T } or raw T
      const data = responseData?.data !== undefined ? responseData.data : responseData
      return data as T
    } catch (err) {
      // Re-throw ScaleMuleApiError as-is
      if (err instanceof ScaleMuleApiError) {
        throw err
      }

      throw new ScaleMuleApiError({
        code: 'SERVER_ERROR',
        message: err instanceof Error ? err.message : 'Request failed',
      })
    }
  }

  // ==========================================================================
  // Auth Methods
  // ==========================================================================

  auth = {
    /** Issue a 60-second, single-use transfer code after a server OAuth callback. */
    createSessionHandoff: async (sessionToken: string, audience: string): Promise<{ code: string; expires_in: number }> => {
      return this.request('POST', '/v1/auth/session-handoff', { sessionToken, body: { session_token: sessionToken, audience } })
    },
    /** Exchange only on the server; write the returned session into an HTTP-only cookie. */
    exchangeSessionHandoff: async (code: string, audience: string): Promise<{ session_token: string; user_id: string }> => {
      return this.request('POST', '/v1/auth/session-handoff/exchange', { body: { code, audience } })
    },

    /**
     * Register a new user
     */
    register: async (data: RegisterRequest, options?: { clientContext?: ClientContext }): Promise<User> => {
      return this.request<User>('POST', '/v1/auth/register', { body: data, clientContext: options?.clientContext })
    },

    /**
     * Login user - returns session token (store in HTTP-only cookie)
     */
    sendMfaCode: async (pending_token: string, method: string, options?: { clientContext?: ClientContext }): Promise<{ success: boolean }> => {
      return this.request('POST', '/v1/auth/mfa/send-code', { body: { pending_token, method }, clientContext: options?.clientContext })
    },
    completeMfa: async (pending_token: string, code: string, method: string, options?: { clientContext?: ClientContext }): Promise<LoginResponse> => {
      return this.request('POST', '/v1/auth/mfa/verify', { body: { pending_token, code, method }, clientContext: options?.clientContext })
    },
    login: async (data: LoginRequest, options?: { clientContext?: ClientContext }): Promise<LoginResponse> => {
      return this.request<LoginResponse>('POST', '/v1/auth/login', { body: data, clientContext: options?.clientContext })
    },

    /**
     * Logout user
     */
    logout: async (sessionToken: string, options?: { onTokenRotated?: (newToken: string) => void }): Promise<void> => {
      return this.request<void>('POST', '/v1/auth/logout', {
        sessionToken,
        body: { session_token: sessionToken },
        onTokenRotated: options?.onTokenRotated
      })
    },

    /**
     * Get current user from session token
     */
    me: async (sessionToken: string, options?: { onTokenRotated?: (newToken: string) => void }): Promise<User> => {
      return this.request<User>('GET', '/v1/auth/me', {
        sessionToken,
        onTokenRotated: options?.onTokenRotated
      })
    },

    /**
     * Refresh session token
     */
    refresh: async (
      sessionToken: string,
      options?: { clientContext?: ClientContext; isAutoRefresh?: boolean; onTokenRotated?: (newToken: string) => void }
    ): Promise<{ session_token: string; expires_at: string }> => {
      return this.request<{ session_token: string; expires_at: string }>('POST', '/v1/auth/refresh', {
        sessionToken,
        // The auth service reads the token to rotate from the body, not the
        // Authorization header; without it every refresh is rejected.
        body: { session_token: sessionToken },
        clientContext: options?.clientContext,
        isAutoRefresh: options?.isAutoRefresh,
        onTokenRotated: options?.onTokenRotated
      })
    },

    /**
     * Request password reset email
     */
    forgotPassword: async (email: string, options?: { clientContext?: ClientContext }): Promise<{ message: string }> => {
      return this.request('POST', '/v1/auth/forgot-password', { body: { email }, clientContext: options?.clientContext })
    },

    /**
     * Reset password with token
     */
    resetPassword: async (
      token: string,
      newPassword: string,
      options?: { clientContext?: ClientContext }
    ): Promise<{ message: string }> => {
      return this.request('POST', '/v1/auth/reset-password', {
        body: { token, new_password: newPassword },
        clientContext: options?.clientContext,
      })
    },

    /**
     * Verify email with token
     */
    verifyEmail: async (token: string, email?: string, options?: { clientContext?: ClientContext }): Promise<{
      message?: string;
      verified?: boolean;
      session_token?: string;
      user?: User;
      expires_at?: string;
    }> => {
      return this.request('POST', '/v1/auth/verify-email', {
        body: email ? { token, email } : { token },
        clientContext: options?.clientContext,
      })
    },

    /**
     * Resend verification email.
     * Can be called with a session token (authenticated) or email (unauthenticated).
     */
    resendVerification: async (
      sessionTokenOrEmail: string,
      options?: { email?: string; onTokenRotated?: (newToken: string) => void },
    ): Promise<{ message: string }> => {
      // If options.email is provided, treat first arg as session token
      // If first arg looks like an email, send email-based (no session required)
      if (options?.email) {
        return this.request('POST', '/v1/auth/resend-verification', {
          sessionToken: sessionTokenOrEmail,
          body: { email: options.email },
          onTokenRotated: options?.onTokenRotated
        })
      }
      if (sessionTokenOrEmail.includes('@')) {
        return this.request('POST', '/v1/auth/resend-verification', {
          body: { email: sessionTokenOrEmail },
        })
      }
      return this.request('POST', '/v1/auth/resend-verification', {
        sessionToken: sessionTokenOrEmail,
        onTokenRotated: options?.onTokenRotated
      })
    },
  }

  // ==========================================================================
  // User/Profile Methods
  // ==========================================================================

  user = {
    /** Server only. Resolve the authenticated subject and the active Auth session for export. */
    exportIdentity: (sessionToken: string, onTokenRotated: (value: string) => void) =>
      this.request<User>('GET', '/v1/auth/me', { sessionToken, onTokenRotated, sensitive: true }),
    exportSessions: (sessionToken: string, onTokenRotated: (value: string) => void) =>
      this.request<{ sessions: Array<{ id: string; is_current: boolean; created_at: string }> }>(
        'GET', '/v1/auth/sessions', { sessionToken, onTokenRotated, sensitive: true }),
    /** Raw server-side Auth response. Browser downloads must go through the reauthentication route. */
    readAccountExport: (sessionToken: string, onTokenRotated: (value: string) => void) =>
      this.request<Record<string, unknown>>('GET', '/v1/auth/me/export', { sessionToken, onTokenRotated, sensitive: true }),

    /**
     * Update user profile
     */
    update: async (
      sessionToken: string,
      data: { full_name?: string; avatar_url?: string },
      options?: { onTokenRotated?: (newToken: string) => void }
    ): Promise<User> => {
      return this.request<User>('PATCH', '/v1/auth/profile', {
        sessionToken,
        body: data,
        onTokenRotated: options?.onTokenRotated
      })
    },

    /**
     * Change password
     */
    changePassword: async (
      sessionToken: string,
      currentPassword: string,
      newPassword: string,
      options?: { clientContext?: ClientContext; onTokenRotated?: (newToken: string) => void }
    ): Promise<{ message: string }> => {
      return this.request('POST', '/v1/auth/password/change', {
        sessionToken, sensitive: true, clientContext: options?.clientContext,
        body: { current_password: currentPassword, new_password: newPassword },
        onTokenRotated: options?.onTokenRotated
      })
    },

    /**
     * Change email
     */
    changeEmail: async (
      sessionToken: string,
      newEmail: string,
      password: string,
      options?: { clientContext?: ClientContext; onTokenRotated?: (newToken: string) => void }
    ): Promise<{ message: string }> => {
      return this.request('POST', '/v1/auth/email/change', {
        sessionToken, sensitive: true, clientContext: options?.clientContext,
        body: { new_email: newEmail, password },
        onTokenRotated: options?.onTokenRotated
      })
    },

    /**
     * Delete account
     */
    deleteAccount: async (
      sessionToken: string,
      password: string,
      options?: { onTokenRotated?: (newToken: string) => void }
    ): Promise<{ message: string }> => {
      return this.request('DELETE', '/v1/auth/me', {
        sessionToken,
        body: { password },
        onTokenRotated: options?.onTokenRotated
      })
    },
  }

  // ==========================================================================
  // Storage/Content Methods
  // ==========================================================================

  // ==========================================================================
  // Secrets Methods (Tenant Vault)
  // ==========================================================================

  secrets = {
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
    get: async (key: string): Promise<{ value: string; version: number }> => {
      return this.request<{ value: string; version: number }>('GET', `/v1/vault/secrets/${encodeURIComponent(key)}`)
    },

    /**
     * Set a secret in the tenant vault
     *
     * @example
     * ```typescript
     * await scalemule.secrets.set('ANONYMOUS_USER_SALT', 'my-secret-salt')
     * ```
     */
    set: async (key: string, value: string): Promise<{ value: string; version: number }> => {
      // The vault answers a write with metadata only (never the stored value).
      // `value` is what the caller passed in, kept for API compatibility.
      const written = await this.request<{ version: number }>('PUT', `/v1/vault/secrets/${encodeURIComponent(key)}`, {
        body: { value },
      })
      return { value, version: written.version }
    },

    /**
     * Delete a secret from the tenant vault
     */
    delete: async (key: string): Promise<void> => {
      return this.request<void>('DELETE', `/v1/vault/secrets/${encodeURIComponent(key)}`)
    },

    /**
     * List all secrets in the tenant vault
     */
    list: async (): Promise<{ secrets: Array<{ path: string; version: number }> }> => {
      return this.request<{ secrets: Array<{ path: string; version: number }> }>('GET', '/v1/vault/secrets')
    },

    /**
     * Get secret version history
     */
    versions: async (key: string): Promise<{ versions: Array<{ version: number; created_at: string }> }> => {
      return this.request<{ versions: Array<{ version: number; created_at: string }> }>(
        'GET',
        `/v1/vault/versions/${encodeURIComponent(key)}`
      )
    },

    /**
     * Rollback to a specific version
     */
    rollback: async (key: string, version: number): Promise<{ value: string; version: number }> => {
      // The vault answers a write with metadata only. The restored value is
      // read back with an explicit GET, so the returned shape is unchanged.
      const written = await this.request<{ version: number }>(
        'POST',
        `/v1/vault/actions/rollback/${encodeURIComponent(key)}`,
        { body: { version } }
      )
      const current = await this.request<{ value: string; version: number }>(
        'GET',
        `/v1/vault/secrets/${encodeURIComponent(key)}`
      )
      return { value: current.value, version: written.version ?? current.version }
    },

    /**
     * Rotate a secret (copy current version as new version)
     */
    rotate: async (key: string, newValue: string): Promise<{ value: string; version: number }> => {
      // The vault answers with metadata only ({ new_version, previous_version, ... }).
      // `value` is what the caller passed in, kept for API compatibility.
      const rotated = await this.request<{ version?: number; new_version?: number }>(
        'POST',
        `/v1/vault/actions/rotate/${encodeURIComponent(key)}`,
        { body: { value: newValue } }
      )
      return { value: newValue, version: (rotated.new_version ?? rotated.version) as number }
    },
  }

  // ==========================================================================
  // Bundle Methods (Structured Secrets with Inheritance)
  // ==========================================================================

  bundles = {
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
    get: async <T = Record<string, unknown>>(
      key: string,
      resolve = true
    ): Promise<{ type: string; data: T; version: number; inherits_from?: string }> => {
      const params = new URLSearchParams({ resolve: resolve.toString() })
      return this.request<{ type: string; data: T; version: number; inherits_from?: string }>(
        'GET',
        `/v1/vault/bundles/${encodeURIComponent(key)}?${params}`
      )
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
    set: async <T = Record<string, unknown>>(
      key: string,
      type: string,
      data: T,
      inheritsFrom?: string
    ): Promise<{ type: string; data: T; version: number }> => {
      // The vault answers a write with metadata only (field names, never
      // values). `type` and `data` are what the caller passed in, kept for
      // API compatibility.
      const written = await this.request<{ version: number }>(
        'PUT',
        `/v1/vault/bundles/${encodeURIComponent(key)}`,
        {
          body: {
            type,
            value: data,
            inherits_from: inheritsFrom,
          },
        }
      )
      return { type, data, version: written.version }
    },

    /**
     * Delete a bundle
     */
    delete: async (key: string): Promise<void> => {
      return this.request<void>('DELETE', `/v1/vault/bundles/${encodeURIComponent(key)}`)
    },

    /**
     * List all bundles
     */
    list: async (): Promise<{ bundles: Array<{ path: string; type: string; version: number; inherits_from?: string }> }> => {
      return this.request<{ bundles: Array<{ path: string; type: string; version: number; inherits_from?: string }> }>(
        'GET',
        '/v1/vault/bundles'
      )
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
    connectionUrl: async (key: string): Promise<{ url: string }> => {
      return this.request<{ url: string }>(
        'GET',
        `/v1/vault/bundles/${encodeURIComponent(key)}?connection_url=true`
      )
    },
  }

  // ==========================================================================
  // Vault Audit Methods
  // ==========================================================================

  vaultAudit = {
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
    query: async (options?: {
      action?: 'read' | 'write' | 'delete' | 'list'
      path?: string
      since?: string
      until?: string
      limit?: number
    }): Promise<{ logs: Array<{
      timestamp: string
      action: string
      resource_path: string
      success: boolean
      error_message?: string
    }> }> => {
      const params = new URLSearchParams()
      if (options?.action) params.set('action', options.action)
      if (options?.path) params.set('path', options.path)
      if (options?.since) params.set('since', options.since)
      if (options?.until) params.set('until', options.until)
      if (options?.limit) params.set('limit', options.limit.toString())

      const queryStr = params.toString()
      return this.request<{ logs: Array<{
        timestamp: string
        action: string
        resource_path: string
        success: boolean
        error_message?: string
      }> }>('GET', `/v1/vault/audit${queryStr ? `?${queryStr}` : ''}`)
    },
  }

  storage = {
    /**
     * List user's files
     */
    list: async (
      userId: string,
      params?: ListFilesParams
    ): Promise<ListFilesResponse> => {
      const query = new URLSearchParams()
      if (params?.content_type) query.set('content_type', params.content_type)
      if (params?.search) query.set('search', params.search)
      if (params?.limit) query.set('limit', params.limit.toString())
      if (params?.offset) query.set('offset', params.offset.toString())

      const queryStr = query.toString()
      const path = `/v1/storage/my-files${queryStr ? `?${queryStr}` : ''}`

      return this.request<ListFilesResponse>('GET', path, { userId })
    },

    /**
     * Get file info
     */
    get: async (fileId: string): Promise<StorageFile> => {
      return this.request<StorageFile>('GET', `/v1/storage/files/${encodePathSegment(fileId, 'file id')}/info`)
    },

    /**
     * Delete file
     */
    delete: async (userId: string, fileId: string): Promise<void> => {
      return this.request<void>('DELETE', `/v1/storage/files/${encodePathSegment(fileId, 'file id')}`, { userId })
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
    upload: async (
      userId: string,
      file: {
        buffer: BlobPart
        filename: string
        contentType: string
      },
      options?: {
        clientContext?: ClientContext
      }
    ): Promise<UploadResponse> => {
      const formData = new FormData()
      const blob = new Blob([file.buffer], { type: file.contentType })
      formData.append('file', blob, file.filename)
      formData.append('sm_user_id', userId)

      const url = `${this.gatewayUrl}/v1/storage/upload`

      // Build headers including client context for proper end user attribution
      const headers: Record<string, string> = {
        'x-api-key': this.apiKey,
        'x-user-id': userId,
        ...buildClientContextHeaders(options?.clientContext),
      }

      if (this.debug && options?.clientContext) {
        console.log(`[ScaleMule Server] Upload with client context: IP=${options.clientContext.ip}`)
      }

      try {
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: formData,
        })

        const text = await response.text()
        let responseData: Record<string, unknown> | null = null
        try {
          responseData = text ? JSON.parse(text) : null
        } catch {
          // Non-JSON response
        }

        if (!response.ok) {
          throw new ScaleMuleApiError(
            withErrorContext(
              (responseData?.error as ApiError) || { code: 'UPLOAD_FAILED', message: text || 'Upload failed' },
              responseData,
              response.headers
            )
          )
        }

        // Unwrap envelope: backend may return { data: T } or raw T
        const data = responseData?.data !== undefined ? responseData.data : responseData
        return data as UploadResponse
      } catch (err) {
        if (err instanceof ScaleMuleApiError) {
          throw err
        }

        throw new ScaleMuleApiError({
          code: 'UPLOAD_ERROR',
          message: err instanceof Error ? err.message : 'Upload failed',
        })
      }
    },
  }

  // ==========================================================================
  // Analytics Methods
  // ==========================================================================

  // ==========================================================================
  // Webhooks Methods
  // ==========================================================================

  webhooks = {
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
    create: async (data: {
      webhook_name: string
      url: string
      events: string[]
    }): Promise<{ id: string; secret: string; url: string; events: string[] }> => {
      return this.request<{ id: string; secret: string; url: string; events: string[] }>(
        'POST',
        '/v1/webhooks',
        { body: data }
      )
    },

    /**
     * List all webhook subscriptions
     */
    list: async (): Promise<{
      webhooks: Array<{
        id: string
        webhook_name: string
        url: string
        events: string[]
        is_enabled: boolean
      }>
    }> => {
      return this.request<{
        webhooks: Array<{
          id: string
          webhook_name: string
          url: string
          events: string[]
          is_enabled: boolean
        }>
      }>('GET', '/v1/webhooks')
    },

    /**
     * Delete a webhook subscription
     */
    delete: async (id: string): Promise<void> => {
      return this.request<void>('DELETE', `/v1/webhooks/${encodePathSegment(id, 'webhook id')}`)
    },

    /**
     * Update a webhook subscription
     */
    update: async (
      id: string,
      data: { url?: string; events?: string[]; is_enabled?: boolean }
    ): Promise<{ id: string; url: string; events: string[] }> => {
      return this.request<{ id: string; url: string; events: string[] }>(
        'PATCH',
        `/v1/webhooks/${encodePathSegment(id, 'webhook id')}`,
        { body: data }
      )
    },

    /**
     * Get available webhook event types
     */
    eventTypes: async (): Promise<{
      events: Array<{
        event_name: string
        event_description: string
        payload_schema: Record<string, unknown>
      }>
    }> => {
      return this.request<{
        events: Array<{
          event_name: string
          event_description: string
          payload_schema: Record<string, unknown>
        }>
      }>('GET', '/v1/webhooks/events')
    },
  }

  // ==========================================================================
  // Analytics Methods
  // ==========================================================================

  analytics = {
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
    trackEvent: async (
      event: {
        event_name: string
        event_category?: string
        properties?: Record<string, unknown>
        user_id?: string
        session_id?: string
        anonymous_id?: string
        session_duration_seconds?: number
        page_url?: string
        page_title?: string
        referrer?: string
        landing_page?: string
        device_type?: string
        device_brand?: string
        device_model?: string
        browser?: string
        browser_version?: string
        os?: string
        os_version?: string
        screen_resolution?: string
        viewport_size?: string
        utm_source?: string
        utm_medium?: string
        utm_campaign?: string
        utm_term?: string
        utm_content?: string
        client_timestamp?: string
        timestamp?: string
      },
      options?: { clientContext?: ClientContext }
    ): Promise<{ tracked: number; session_id?: string }> => {
      return this.request<{ tracked: number; session_id?: string }>('POST', '/v1/analytics/v2/events', {
        body: event,
        clientContext: options?.clientContext,
      })
    },

    /**
     * Track that a visitor saw an experiment variant (once per visitor and flag). The event carries
     * `properties.experiments` so the analytics experiment report attributes it.
     */
    trackExposure: async (
      flagKey: string,
      variant: string,
      data?: { session_id?: string; anonymous_id?: string; user_id?: string; page_url?: string },
      options?: { clientContext?: ClientContext }
    ): Promise<{ tracked: number; session_id?: string }> => {
      const event = exposureEvent(flagKey, variant)
      return this.request<{ tracked: number; session_id?: string }>('POST', '/v1/analytics/v2/events', {
        body: { ...event, ...(data ?? {}) },
        clientContext: options?.clientContext,
      })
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
    trackPageView: async (
      data: {
        page_url: string
        page_title?: string
        referrer?: string
        session_id?: string
        user_id?: string
      },
      options?: { clientContext?: ClientContext }
    ): Promise<{ tracked: number; session_id?: string }> => {
      return this.request<{ tracked: number; session_id?: string }>('POST', '/v1/analytics/v2/events', {
        body: {
          event_name: 'page_viewed',
          event_category: 'navigation',
          page_url: data.page_url,
          properties: {
            page_title: data.page_title,
            referrer: data.referrer,
          },
          session_id: data.session_id,
          user_id: data.user_id,
        },
        clientContext: options?.clientContext,
      })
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
    trackBatch: async (
      events: Array<{
        event_name: string
        event_category?: string
        properties?: Record<string, unknown>
        user_id?: string
        session_id?: string
        anonymous_id?: string
        session_duration_seconds?: number
        page_url?: string
        page_title?: string
        referrer?: string
        landing_page?: string
        device_type?: string
        browser?: string
        os?: string
        screen_resolution?: string
        viewport_size?: string
        utm_source?: string
        utm_medium?: string
        utm_campaign?: string
        utm_term?: string
        utm_content?: string
        client_timestamp?: string
        timestamp?: string
      }>,
      options?: { clientContext?: ClientContext }
    ): Promise<{ tracked: number }> => {
      return this.request<{ tracked: number }>('POST', '/v1/analytics/v2/events/batch', {
        body: { events },
        clientContext: options?.clientContext,
      })
    },
  }

  flags = {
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
    experiment: async <T = unknown>(
      flagKey: string,
      context: Record<string, unknown> = {},
      environment: string = 'prod',
      options?: { clientContext?: ClientContext }
    ): Promise<ExperimentAssignment<T>> => {
      const evaluation = await this.flags.evaluate<T>(flagKey, context, environment, options)
      return { flag_key: flagKey, variant: experimentVariant(evaluation), evaluation }
    },

    evaluate: async <T = unknown>(
      flagKey: string,
      context: Record<string, unknown> = {},
      environment: string = 'prod',
      options?: { clientContext?: ClientContext }
    ): Promise<{
      flag_id: string
      flag_key: string
      environment: string
      value: T
      reason: string
      matched_rule_id?: string | null
      variant_key?: string | null
      bucket?: number | null
    }> => {
      return this.request('POST', '/v1/flags/evaluate', {
        body: {
          flag_key: flagKey,
          environment,
          context,
        },
        clientContext: options?.clientContext,
      })
    },

    evaluateBatch: async (
      flagKeys: string[],
      context: Record<string, unknown> = {},
      environment: string = 'prod',
      options?: { clientContext?: ClientContext }
    ): Promise<Record<string, {
      flag_id: string
      flag_key: string
      environment: string
      value: unknown
      reason: string
      matched_rule_id?: string | null
      variant_key?: string | null
      bucket?: number | null
    }>> => {
      return this.request('POST', '/v1/flags/evaluate/batch', {
        body: {
          flag_keys: flagKeys,
          environment,
          context,
        },
        clientContext: options?.clientContext,
      })
    },

    evaluateAll: async (
      context: Record<string, unknown> = {},
      environment: string = 'prod',
      options?: { clientContext?: ClientContext }
    ): Promise<Record<string, {
      flag_id: string
      flag_key: string
      environment: string
      value: unknown
      reason: string
      matched_rule_id?: string | null
      variant_key?: string | null
      bucket?: number | null
    }>> => {
      return this.request('POST', '/v1/flags/evaluate/all', {
        body: {
          environment,
          context,
        },
        clientContext: options?.clientContext,
      })
    },
  }
}

/**
 * Create a server client with environment-based defaults
 */
export function createServerClient(config?: Partial<ServerConfig>): ScaleMuleServer {
  const apiKey = config?.apiKey || process.env.SCALEMULE_API_KEY

  if (!apiKey) {
    throw new Error(
      'ScaleMule API key is required. Set SCALEMULE_API_KEY environment variable or pass apiKey in config.'
    )
  }

  const environment = (config?.environment ||
    process.env.SCALEMULE_ENV ||
    'prod') as ScaleMuleEnvironment

  return new ScaleMuleServer({
    apiKey,
    environment,
    gatewayUrl: config?.gatewayUrl,
    debug: config?.debug || process.env.SCALEMULE_DEBUG === 'true',
  })
}
