/**
 * The ways to sign in that the "Secured by Ledvery" card can show. Shared by
 * the card (`@scalemule/nextjs`) and `getLedverySignInMethods`
 * (`@scalemule/nextjs/server`), so it imports nothing.
 */

/** A way to sign in through Ledvery. Only offer methods enabled for this client. */
export type LedverySignInMethod = 'google' | 'apple' | 'facebook' | 'email'

/**
 * Every method, in the order the card shows them: email (or "Use phone or
 * email" inside the card) first, then Facebook, Google and Apple, the order
 * people know from the large apps.
 */
export const LEDVERY_SIGN_IN_METHODS: readonly LedverySignInMethod[] = ['email', 'facebook', 'google', 'apple']

/** The known methods among `values`, once each, in the card's order. */
export function orderLedverySignInMethods(values: readonly unknown[]): LedverySignInMethod[] {
  return LEDVERY_SIGN_IN_METHODS.filter((method) => values.includes(method))
}
