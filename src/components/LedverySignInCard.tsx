'use client'

import React from 'react'
import { LedverySignInCard as SharedCard, type LedverySignInCardProps } from '@scalemule/ledvery-react/card'
import { getProxyAnonymousId } from '../hooks/useAuth'

export type { LedverySignInCardProps }
export { LedveryArrival, defaultLedveryFootnote, ledveryCardCss, type LedveryInCardSignIn } from '@scalemule/ledvery-react/card'

// Keep Next's same-origin visitor attribution separate from the portable card.
export function LedverySignInCard(props: LedverySignInCardProps) {
  return <SharedCard getVisitorId={getProxyAnonymousId} {...props} />
}
