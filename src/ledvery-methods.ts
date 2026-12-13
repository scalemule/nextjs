/**
 * The ways to sign in that the "Secured by Ledvery" card can show. Shared by
 * the card (`@scalemule/nextjs`) and `getLedverySignInMethods`
 * (`@scalemule/nextjs/server`), so it imports nothing.
 */

/** A way to sign in through Ledvery. Facebook is not offered by Ledvery yet. */
export type LedverySignInMethod = 'google' | 'apple' | 'facebook' | 'email'

/** Every method, in the order the card shows them. */
export const LEDVERY_SIGN_IN_METHODS: readonly LedverySignInMethod[] = ['google', 'apple', 'facebook', 'email']

/** The known methods among `values`, once each, in the card's order. */
export function orderLedverySignInMethods(values: readonly unknown[]): LedverySignInMethod[] {
  return LEDVERY_SIGN_IN_METHODS.filter((method) => values.includes(method))
}
