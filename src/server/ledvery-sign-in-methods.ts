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

import { orderLedverySignInMethods, type LedverySignInMethod } from '../ledvery-methods'

export interface LedverySignInMethodsOptions {
  /** The application's Ledvery client id. */
  clientId: string
  /** Ledvery's origin. Default `SCALEMULE_LEDVERY_ISSUER`, else `https://api.ledvery.com`. */
  issuer?: string
}

/** What the card shows when Ledvery cannot say. */
export const LEDVERY_FALLBACK_SIGN_IN_METHODS: readonly LedverySignInMethod[] = ['google', 'email']

const KEEP_MS = 30_000
const TIMEOUT_MS = 1_500

type FailureKind = 'status' | 'network' | 'invalid'

interface Kept {
  until: number
  methods: Promise<LedverySignInMethod[]>
}

const kept = new Map<string, Kept>()
/** Failure kinds already reported, per client, until it answers again. */
const reported = new Map<string, Set<FailureKind>>()

class MethodsFailure extends Error {
  constructor(
    readonly kind: FailureKind,
    readonly detail: string
  ) {
    super(detail)
  }
}

function report(key: string, clientId: string, failure: MethodsFailure): void {
  const kinds = reported.get(key) ?? new Set<FailureKind>()
  reported.set(key, kinds)
  if (kinds.has(failure.kind)) return
  kinds.add(failure.kind)
  console.warn(
    `[scalemule] Ledvery sign-in methods for client "${clientId}" are unavailable (${failure.detail}); ` +
      `showing ${LEDVERY_FALLBACK_SIGN_IN_METHODS.join(' and ')}. Reported once until Ledvery answers.`
  )
}

async function ask(issuer: string, clientId: string): Promise<LedverySignInMethod[]> {
  let response: Response
  try {
    response = await fetch(`${issuer}/clients/${encodeURIComponent(clientId)}/sign-in-methods`, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
    throw new MethodsFailure('network', timedOut ? `no answer in ${TIMEOUT_MS} ms` : 'network error')
  }
  if (!response.ok) throw new MethodsFailure('status', `HTTP ${response.status}`)
  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new MethodsFailure('invalid', 'the answer is not JSON')
  }
  // `{ client_id, methods }`, also accepted inside a `{ data }` envelope.
  const record = (value: unknown) => (value && typeof value === 'object' ? (value as Record<string, unknown>) : null)
  const answer = record(record(body)?.data) ?? record(body)
  if (!answer || !Array.isArray(answer.methods)) throw new MethodsFailure('invalid', 'the answer has no method list')
  if (answer.client_id !== undefined && answer.client_id !== clientId) {
    throw new MethodsFailure('invalid', 'the answer is for another client')
  }
  const methods = orderLedverySignInMethods(answer.methods)
  if (!methods.length) throw new MethodsFailure('invalid', 'the answer names no method the card knows')
  return methods
}

/**
 * The sign-in methods Ledvery offers for `clientId`, in the card's order
 * (Google, Apple, Facebook, email; unknown names left out). Never throws.
 */
export async function getLedverySignInMethods(options: LedverySignInMethodsOptions): Promise<LedverySignInMethod[]> {
  const clientId = options.clientId
  let issuer: string
  try {
    issuer = new URL(options.issuer ?? process.env.SCALEMULE_LEDVERY_ISSUER ?? 'https://api.ledvery.com').origin
  } catch {
    report('invalid-issuer', clientId, new MethodsFailure('invalid', 'the Ledvery issuer is not an address'))
    return [...LEDVERY_FALLBACK_SIGN_IN_METHODS]
  }
  const key = `${issuer} ${clientId}`
  const now = Date.now()
  const known = kept.get(key)
  if (known && known.until > now) return [...(await known.methods)]

  // Pages rendered at the same moment share one request; a failure is kept
  // as long as an answer, so an outage costs one wait per 30 seconds.
  const methods = ask(issuer, clientId).then(
    (answer) => {
      reported.delete(key)
      return answer
    },
    (error: unknown) => {
      report(key, clientId, error instanceof MethodsFailure ? error : new MethodsFailure('invalid', 'unexpected error'))
      return [...LEDVERY_FALLBACK_SIGN_IN_METHODS]
    }
  )
  kept.set(key, { until: now + KEEP_MS, methods })
  return [...(await methods)]
}

/** Forgets kept answers and reported failures. For tests. */
export function resetLedverySignInMethodsCache(): void {
  kept.clear()
  reported.clear()
}
