/** @vitest-environment jsdom */

import React from 'react'
import { renderToString } from 'react-dom/server'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const visitor = vi.hoisted(() => ({ id: 'visitor_0d3f5d0e' as string | undefined }))
vi.mock('../hooks/useAuth', () => ({ getProxyAnonymousId: async () => visitor.id }))

import { LedverySignInCard, defaultLedveryFootnote } from './LedverySignInCard'
import type { LedverySignInMethod } from '../ledvery-methods'

const realLocation = Object.getOwnPropertyDescriptor(window, 'location')!
const assign = vi.fn()

/** The page the card is on; `assign` records where the browser was sent. */
function onPage(address: string) {
  const url = new URL(address, 'https://www.example.com')
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { href: url.href, origin: url.origin, pathname: url.pathname, search: url.search, hash: url.hash, assign },
  })
}

function card() {
  return screen.getByRole('group', { name: 'Secured by Ledvery' })
}

function links() {
  return within(card()).getAllByRole('link')
}

function query(link: HTMLElement) {
  const url = new URL(link.getAttribute('href') ?? '', 'https://www.example.com')
  return { path: url.pathname, ...Object.fromEntries(url.searchParams) }
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

beforeEach(() => {
  assign.mockReset()
  visitor.id = 'visitor_0d3f5d0e'
  onPage('/sign-in?plan=pro')
})

afterEach(() => {
  cleanup()
  Object.defineProperty(window, 'location', realLocation)
})

describe('LedverySignInCard', () => {
  it('shows only the methods given, always as Google, Apple, Facebook, email', () => {
    render(<LedverySignInCard methods={['email', 'facebook', 'google', 'apple']} />)
    expect(links().map((link) => link.textContent)).toEqual([
      'Continue with Google',
      'Continue with Apple',
      'Continue with Facebook',
      'Continue with email',
    ])
    cleanup()

    render(<LedverySignInCard methods={['email', 'github' as LedverySignInMethod, 'google', 'google']} />)
    expect(links().map((link) => link.getAttribute('data-method'))).toEqual(['google', 'email'])
  })

  it('names the group after the notch on its edge: Secured by Ledvery', () => {
    render(<LedverySignInCard methods={['google']} />)
    expect(within(card()).getByRole('img', { name: 'Ledvery' })).toBeTruthy()
    expect(card().textContent).toContain('Secured by')
  })

  it('shows nothing when no method is known', () => {
    const { container } = render(<LedverySignInCard methods={['github' as LedverySignInMethod]} />)
    expect(container.innerHTML).toBe('')
  })

  it('links each button to the start route, back to the current page by default', async () => {
    render(<LedverySignInCard methods={['google', 'apple', 'email']} />)
    await settle()
    expect(links().map(query)).toEqual([
      { path: '/api/auth/ledvery/start', provider: 'google', next: '/sign-in?plan=pro' },
      { path: '/api/auth/ledvery/start', provider: 'apple', next: '/sign-in?plan=pro' },
      { path: '/api/auth/ledvery/start', provider: 'email', next: '/sign-in?plan=pro' },
    ])
  })

  it('renders the same links on the server and in the first browser render', () => {
    const html = renderToString(<LedverySignInCard methods={['google']} />)
    expect(html).toContain('href="/api/auth/ledvery/start?provider=google"')
    const named = renderToString(<LedverySignInCard methods={['google']} next="/welcome" basePath="/auth/ledvery/" />)
    expect(named).toContain('href="/auth/ledvery/start?provider=google&amp;next=%2Fwelcome"')
  })

  it('uses the address the application gives', () => {
    render(<LedverySignInCard methods={['google', 'email']} startHref={(method) => `/go/${method}?x=1`} />)
    expect(links().map((link) => link.getAttribute('href'))).toEqual(['/go/google?x=1', '/go/email?x=1'])
  })

  it('runs onSelect, then sends the browser on with the visitor id', async () => {
    const order: string[] = []
    const onSelect = vi.fn(async (method: LedverySignInMethod) => {
      order.push('select:' + method)
    })
    assign.mockImplementation((to: string) => order.push('go:' + to))
    render(<LedverySignInCard methods={['google', 'email']} next="/auth/done" onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('link', { name: 'Continue with email' }))
    await settle()
    expect(onSelect).toHaveBeenCalledWith('email')
    expect(order).toEqual([
      'select:email',
      'go:/api/auth/ledvery/start?provider=email&next=%2Fauth%2Fdone&visitor=visitor_0d3f5d0e',
    ])
    // The chosen button shows it is working; the others are off.
    expect(screen.getByRole('link', { name: 'Continue with email' }).getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('link', { name: 'Continue with Google' }).getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(screen.getByRole('link', { name: 'Continue with Google' }))
    await settle()
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('starts one sign-in for a double click', async () => {
    const onSelect = vi.fn()
    render(<LedverySignInCard methods={['google', 'email']} onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('link', { name: 'Continue with Google' }))
    fireEvent.click(screen.getByRole('link', { name: 'Continue with Google' }))
    fireEvent.click(screen.getByRole('link', { name: 'Continue with email' }))
    await settle()
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('adds the visitor only to an address on this site that has none', async () => {
    const hrefs: Record<string, string> = {
      google: 'https://elsewhere.example/start?provider=google',
      apple: '/api/auth/ledvery/start?provider=apple&visitor=given_by_app',
      email: '/custom/start?provider=email#top',
    }
    render(<LedverySignInCard methods={['google', 'apple', 'email']} startHref={(method) => hrefs[method]} />)
    for (const name of ['Google', 'Apple', 'email']) {
      fireEvent.click(screen.getByRole('link', { name: `Continue with ${name}` }))
      await settle()
      cleanup()
      render(<LedverySignInCard methods={['google', 'apple', 'email']} startHref={(method) => hrefs[method]} />)
    }
    expect(assign.mock.calls.map(([to]) => to)).toEqual([
      'https://elsewhere.example/start?provider=google',
      '/api/auth/ledvery/start?provider=apple&visitor=given_by_app',
      '/custom/start?provider=email&visitor=visitor_0d3f5d0e#top',
    ])
  })

  it('goes without a visitor id when the browser has none', async () => {
    visitor.id = undefined
    render(<LedverySignInCard methods={['google']} next="/a" />)
    fireEvent.click(screen.getByRole('link', { name: 'Continue with Google' }))
    await settle()
    expect(assign).toHaveBeenCalledWith('/api/auth/ledvery/start?provider=google&next=%2Fa')
  })

  it('stays on the page when onSelect says no or fails, and the buttons work again', async () => {
    const onSelect = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('context')).mockResolvedValueOnce(undefined)
    render(<LedverySignInCard methods={['google']} onSelect={onSelect} />)
    const google = screen.getByRole('link', { name: 'Continue with Google' })
    for (let attempt = 0; attempt < 2; attempt++) {
      fireEvent.click(google)
      await settle()
      expect(assign).not.toHaveBeenCalled()
      expect(google.getAttribute('aria-busy')).toBeNull()
      expect(google.getAttribute('aria-disabled')).toBeNull()
    }
    fireEvent.click(google)
    await settle()
    expect(onSelect).toHaveBeenCalledTimes(3)
    expect(assign).toHaveBeenCalledTimes(1)
  })

  it('leaves a click for a new tab to the browser', async () => {
    const onSelect = vi.fn()
    render(<LedverySignInCard methods={['google']} onSelect={onSelect} />)
    const google = screen.getByRole('link', { name: 'Continue with Google' })
    // Seen after the card: it left the click alone. Then stopped, as the
    // test browser cannot open tabs.
    const leftAlone: boolean[] = []
    const watch = (event: Event) => {
      leftAlone.push(!event.defaultPrevented)
      event.preventDefault()
    }
    document.addEventListener('click', watch)
    for (const modifier of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }]) {
      fireEvent.click(google, modifier)
    }
    document.removeEventListener('click', watch)
    expect(leftAlone).toEqual([true, true, true, true])
    await settle()
    expect(onSelect).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
  })

  it('turns every button off when disabled', async () => {
    const onSelect = vi.fn()
    render(<LedverySignInCard methods={['google', 'email']} disabled onSelect={onSelect} />)
    for (const link of links()) {
      expect(link.getAttribute('href')).toBeNull()
      expect(link.getAttribute('aria-disabled')).toBe('true')
      fireEvent.click(link)
    }
    await settle()
    expect(onSelect).not.toHaveBeenCalled()
    expect(assign).not.toHaveBeenCalled()
  })

  it('works again after the browser brings the page back from its cache', async () => {
    render(<LedverySignInCard methods={['google']} />)
    const google = screen.getByRole('link', { name: 'Continue with Google' })
    fireEvent.click(google)
    await settle()
    expect(google.getAttribute('aria-busy')).toBe('true')
    act(() => {
      const event = new Event('pageshow') as PageTransitionEvent
      Object.defineProperty(event, 'persisted', { value: true })
      window.dispatchEvent(event)
    })
    expect(google.getAttribute('aria-busy')).toBeNull()
  })

  it('says which sign-ins will ask to continue to Ledvery', () => {
    const note = (methods: LedverySignInMethod[], footnote?: React.ReactNode) => {
      cleanup()
      const { container } = render(<LedverySignInCard methods={methods} footnote={footnote} />)
      return container.querySelector('p')?.textContent ?? null
    }
    expect(note(['google', 'apple', 'email'])).toBe(
      'Google and Apple will ask you to continue to Ledvery, the account that keeps this sign-in secure.'
    )
    expect(note(['google', 'email'])).toBe(
      'Google will ask you to continue to Ledvery, the account that keeps this sign-in secure.'
    )
    expect(note(['apple', 'email'])).toBe('Apple will ask you to continue to Ledvery, the account that keeps this sign-in secure.')
    expect(note(['email'])).toBeNull()
    expect(note(['google'], null)).toBeNull()
    expect(note(['google'], 'Наш вход защищён. 安全 😀')).toBe('Наш вход защищён. 安全 😀')
    expect(defaultLedveryFootnote(['facebook', 'email'])).toBeNull()
  })

  it('takes the colours of its theme and the surface behind it', () => {
    const { container, rerender } = render(<LedverySignInCard methods={['google', 'apple']} />)
    const root = container.firstElementChild as HTMLElement
    expect(root.style.getPropertyValue('--sm-lc-tray')).toBe('#F4F6FB')
    expect(root.style.getPropertyValue('--sm-lc-surface')).toBe('#FFFFFF')
    expect(root.style.getPropertyValue('--sm-lc-lockup')).toBe('#0B3477')
    expect(container.querySelector('[data-method="apple"] path')?.getAttribute('fill')).toBe('#000000')

    rerender(<LedverySignInCard methods={['google', 'apple']} theme="dark" surface="#17171D" className="mt-4" />)
    expect(root.className).toBe('sm-ledvery-card mt-4')
    expect(root.style.getPropertyValue('--sm-lc-tray')).toBe('#1B1E26')
    expect(root.style.getPropertyValue('--sm-lc-surface')).toBe('#17171D')
    expect(root.style.getPropertyValue('--sm-lc-lockup')).toBe('#FFFFFF')
    expect(container.querySelector('[data-method="apple"] path')?.getAttribute('fill')).toBe('#FFFFFF')
  })
})
