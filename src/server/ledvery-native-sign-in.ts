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

import { resolveGatewayUrl, type ServerConfig } from './client'

export interface LedveryNativeSignIn {
  /** Emailed six-digit codes inside the card. */
  email: boolean
  /** Texted six-digit codes inside the card. */
  phone: boolean
  /** Country calling codes the application texts; `['1']` is the United States and Canada. */
  phoneCountryCodes: string[]
}

export interface LedveryNativeSignInOptions {
  /** Server client settings (optional when the environment variables are set). */
  client?: Partial<ServerConfig>
}

/** What the card offers when Auth cannot say: nothing inside the card. */
export const LEDVERY_NATIVE_SIGN_IN_OFF: Readonly<LedveryNativeSignIn> = Object.freeze({
  email: false,
  phone: false,
  phoneCountryCodes: [],
})

const KEEP_MS = 30_000
const TIMEOUT_MS = 1_500

const kept = new Map<string, { until: number; answer: Promise<LedveryNativeSignIn> }>()
const reported = new Set<string>()

function off(): LedveryNativeSignIn {
  return { ...LEDVERY_NATIVE_SIGN_IN_OFF, phoneCountryCodes: [] }
}

/** Auth's answer, or `null` when it is not one. Accepts the `{ data }` envelope or a bare object. */
export function readLedveryNativeSignIn(body: unknown): LedveryNativeSignIn | null {
  const record = (value: unknown) => (value && typeof value === 'object' ? (value as Record<string, unknown>) : null)
  const answer = record(record(body)?.data) ?? record(body)
  if (!answer || typeof answer.email !== 'boolean' || typeof answer.phone !== 'boolean') return null
  const codes = Array.isArray(answer.phone_country_codes)
    ? answer.phone_country_codes.filter(
        (code): code is string => typeof code === 'string' && /^[1-9][0-9]{0,3}$/.test(code)
      )
    : []
  return { email: answer.email, phone: answer.phone && codes.length > 0, phoneCountryCodes: answer.phone ? codes : [] }
}

async function ask(gateway: string, apiKey: string): Promise<LedveryNativeSignIn> {
  const response = await fetch(`${gateway}/v1/auth/oauth/ledvery/native-sign-in`, {
    headers: { accept: 'application/json', 'x-api-key': apiKey },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const answer = readLedveryNativeSignIn(await response.json())
  if (!answer) throw new Error('unreadable answer')
  return answer
}

/** What the card may offer inside itself for this application. Never throws. */
export async function getLedveryNativeSignIn(options: LedveryNativeSignInOptions = {}): Promise<LedveryNativeSignIn> {
  const apiKey = options.client?.apiKey ?? process.env.SCALEMULE_API_KEY
  let gateway: string
  try {
    if (!apiKey) throw new Error('Missing SCALEMULE_API_KEY')
    gateway = resolveGatewayUrl({ ...options.client, apiKey } as ServerConfig).replace(/\/+$/, '')
  } catch (error) {
    if (!reported.has('config')) {
      reported.add('config')
      console.warn(`[scalemule] In-card sign-in is off: ${error instanceof Error ? error.message : 'no gateway'}.`)
    }
    return off()
  }
  const key = gateway
  const now = Date.now()
  const known = kept.get(key)
  if (known && known.until > now) return { ...(await known.answer) }
  const answer = ask(gateway, apiKey).then(
    (value) => {
      reported.delete(key)
      return value
    },
    (error: unknown) => {
      if (!reported.has(key)) {
        reported.add(key)
        console.warn(
          `[scalemule] In-card sign-in settings are unavailable (${error instanceof Error ? error.message : 'error'}); ` +
            'the card sends email to Ledvery. Reported once until Auth answers.'
        )
      }
      return off()
    }
  )
  kept.set(key, { until: now + KEEP_MS, answer })
  return { ...(await answer) }
}

/** Forgets kept answers and reported failures. For tests. */
export function resetLedveryNativeSignInCache(): void {
  kept.clear()
  reported.clear()
}
