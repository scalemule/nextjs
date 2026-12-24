'use client'

import React, { useEffect, useState } from 'react'
import { orderLedverySignInMethods } from '../ledvery-methods'
import { LedverySignInCard, type LedveryInCardSignIn, type LedverySignInCardProps } from './LedverySignInCard'

/** Client components with no server component parent can discover their own configured routes. */
export type LedveryAppCardProps = Omit<LedverySignInCardProps, 'methods' | 'inCard'> & {
  /** Restrict embedded environments, for example an app webview, to code sign-in. */
  contactOnly?: boolean
}

type Choices = { path: string; methods: LedverySignInCardProps['methods']; inCard: LedveryInCardSignIn }

export function LedveryAppCard({ basePath = '/api/auth/ledvery', contactOnly, ...props }: LedveryAppCardProps) {
  const [choices, setChoices] = useState<Choices | null>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    let current = true
    const timeout = setTimeout(() => controller.abort(), 8000)
    async function load() {
      try {
        const endpoint = new URL(basePath + '/methods', window.location.origin)
        if (endpoint.origin !== window.location.origin) throw new Error('Invalid sign-in path')
        const result = await fetch(endpoint, {
          cache: 'no-store', credentials: 'same-origin', redirect: 'error', signal: controller.signal,
        })
        if (!result.ok) throw new Error('Methods unavailable')
        const { methods, inCard } = await result.json()
        if (!Array.isArray(methods) || typeof inCard?.email !== 'boolean' || typeof inCard.phone !== 'boolean'
          || !Array.isArray(inCard.phoneCountryCodes)) throw new Error('Invalid methods')
        // Never send an inline email choice to a hosted password page during an outage.
        const enabled = orderLedverySignInMethods(methods).filter(method =>
          method === 'email' ? inCard.email : !contactOnly)
        if (current) setChoices(enabled.length ? { path: basePath, methods: enabled, inCard } : null)
      } catch {
        if (current) setChoices(null)
      } finally {
        clearTimeout(timeout)
      }
    }
    void load()
    return () => { current = false; clearTimeout(timeout); controller.abort() }
  }, [attempt, basePath, contactOnly])

  if (choices === null) return (
    <>
    <div role="status">Some sign-in options are unavailable.{' '}
      <button type="button" onClick={() => { setChoices(undefined); retry(n => n + 1) }}>Try again</button>
    </div>
    {props.password && <LedverySignInCard {...props} methods={[]} />}
    </>
  )
  if (!choices || choices.path !== basePath) return <div role="status" aria-busy="true">Loading sign-in options…</div>
  return <LedverySignInCard {...props} basePath={basePath} methods={choices.methods} inCard={choices.inCard} />
}
