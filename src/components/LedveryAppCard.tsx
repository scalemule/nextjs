'use client'

import React from 'react'
import { LedveryAppCard as SharedCard, type LedveryAppCardProps } from '@scalemule/ledvery-react/card'
import { getProxyAnonymousId } from '../hooks/useAuth'

export type { LedveryAppCardProps }

// Keep Next's same-origin visitor attribution separate from the portable card.
export function LedveryAppCard(props: LedveryAppCardProps) {
  return <SharedCard getVisitorId={getProxyAnonymousId} {...props} />
}
