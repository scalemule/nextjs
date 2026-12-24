'use client'

import React, { useId, useState } from 'react'
import { SignalForm, SignalInput } from '@scalemule/signals/react'
import { connectLedveryAccount } from '../hooks/useAuth'

/** Render only when ledveryLinkPending(await cookies()) confirms an HTTP-only challenge. */
export function LedveryLinkCard({ appName, basePath, back }: {
  appName: string
  basePath?: string
  back: string
}) {
  const id = useId()
  const [token, setToken] = useState('')
  const [mfa, setMfa] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [expired, setExpired] = useState(false)
  const input = { width: '100%', color: 'inherit', backgroundColor: 'transparent', border: '1px solid #97a5bd',
    boxSizing: 'border-box' as const, borderRadius: 10, minHeight: 46, padding: '10px 12px', fontSize: 16 }
  return (
    <section style={{ maxWidth: 420, margin: '8vh auto', padding: 22, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 24, lineHeight: 1.25 }}>Connect your {appName} account</h1>
      <p style={{ margin: '12px 0 20px' }}>Confirm your existing {appName} password to keep your account and use this sign-in next time.</p>
      <SignalForm id={id} onSubmit={async event => {
        event.preventDefault()
        if (busy || expired) return
        const values = new FormData(event.currentTarget)
        setBusy(true)
        setError('')
        const result = await connectLedveryAccount({
          password: String(values.get('password') ?? ''),
          emailCodeToken: token || undefined,
          emailCode: String(values.get('email_code') ?? '') || undefined,
          mfaCode: String(values.get('mfa_code') ?? '') || undefined,
        }, { basePath })
        setBusy(false)
        switch (result.status) {
          case 'signed_in': {
            const url = new URL(result.next, window.location.origin)
            window.location.assign(url.origin === window.location.origin ? url.href : '/')
            return
          }
          case 'account_changed': window.location.replace('/'); return
          case 'code_required': setToken(result.emailCodeToken); return
          case 'mfa_required': setMfa(true); return
          case 'expired': setExpired(true); setError('This request expired. Start again to connect your account.'); return
          case 'rate_limited': setError('Please wait a moment before trying again.'); return
          case 'refused': setError('Check your password and any codes, then try again.'); return
          default: setError('We could not connect your account. Please try again.')
        }
      }}>
        <div style={{ display: 'grid', gap: 12 }}>
          <label htmlFor={id + '-pw'}>{appName} password</label>
          <SignalInput id={id + '-pw'} style={input} type="password" name="password" autoComplete="current-password" required maxLength={1024} />
          {token && <>
            <label htmlFor={id + '-code'}>Code sent to your email</label>
            <SignalInput id={id + '-code'} type="text" style={input} name="email_code" required maxLength={16} autoComplete="one-time-code" inputMode="numeric" autoFocus />
          </>}
          {mfa && <>
            <label htmlFor={id + '-mfa'}>Authenticator or backup code</label>
            <SignalInput id={id + '-mfa'} style={input} type="text" name="mfa_code" required maxLength={128} autoComplete="one-time-code" autoFocus />
          </>}
          {error && <p role="alert" style={{ background: '#fff1ef', padding: 10, color: '#902314', borderRadius: 8 }}>{error}</p>}
          <button disabled={busy || expired} type="submit" style={{ ...input, fontWeight: 600, border: 0, background: '#103573', color: 'white', cursor: 'pointer' }}>
            {busy ? 'Connecting…' : 'Connect my account'}
          </button>
          <a href={back} style={{ textAlign: 'center', textDecoration: 'underline' }}>Back to sign in</a>
        </div>
      </SignalForm>
    </section>
  )
}
