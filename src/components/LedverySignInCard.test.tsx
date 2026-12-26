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
  it('only offers a passkey to an opted-in client', () => {
    const onPasskey = vi.fn()
    const props = { methods: ['google'] as LedverySignInMethod[], appName: 'Network' }
    const ui = render(<LedverySignInCard {...props} />)
    expect(screen.queryByText('Use a passkey')).toBeNull()
    ui.rerender(<LedverySignInCard {...props} onPasskey={onPasskey} />)
    fireEvent.click(screen.getByRole('button', { name: 'Use a passkey' }))
    expect(onPasskey).toHaveBeenCalledOnce()
  })

  it('shows only the methods given, always as email, Facebook, Google, Apple', () => {
    render(<LedverySignInCard methods={['apple', 'google', 'facebook', 'email']} />)
    expect(links().map((link) => link.textContent)).toEqual([
      'Continue with email',
      'Continue with Facebook',
      'Continue with Google',
      'Continue with Apple',
    ])
    cleanup()

    render(<LedverySignInCard methods={['google', 'github' as LedverySignInMethod, 'email', 'google']} />)
    expect(links().map((link) => link.getAttribute('data-method'))).toEqual(['email', 'google'])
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
      { path: '/api/auth/ledvery/start', provider: 'email', next: '/sign-in?plan=pro' },
      { path: '/api/auth/ledvery/start', provider: 'google', next: '/sign-in?plan=pro' },
      { path: '/api/auth/ledvery/start', provider: 'apple', next: '/sign-in?plan=pro' },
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
    expect(links().map((link) => link.getAttribute('href'))).toEqual(['/go/email?x=1', '/go/google?x=1'])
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

  it('says the application uses Ledvery, and which sign-ins will ask to continue to Ledvery', () => {
    const note = (methods: LedverySignInMethod[], footnote?: React.ReactNode, appName?: string) => {
      cleanup()
      const { container } = render(<LedverySignInCard methods={methods} footnote={footnote} appName={appName} />)
      return container.querySelector('p')?.textContent ?? null
    }
    expect(note(['google', 'apple', 'email'], undefined, 'YouSnaps')).toBe(
      'YouSnaps uses Ledvery to keep your sign-in secure, so Google and Apple will ask you to continue to Ledvery.'
    )
    expect(note(['google', 'email'])).toBe(
      'This site uses Ledvery to keep your sign-in secure, so Google will ask you to continue to Ledvery.'
    )
    expect(note(['email'], undefined, 'Пламен 😀')).toBe('Пламен 😀 uses Ledvery to keep your sign-in secure.')
    expect(note(['google'], null)).toBeNull()
    expect(note(['google'], 'Наш вход защищён. 安全 😀')).toBe('Наш вход защищён. 安全 😀')
    expect(defaultLedveryFootnote(['facebook', 'google', 'apple', 'email'], 'YouSnaps')).toBe(
      'YouSnaps uses Ledvery to keep your sign-in secure, so Facebook, Google and Apple will ask you to continue to Ledvery.'
    )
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

describe('LedverySignInCard, sign-in inside the card', () => {
  const ATTEMPT = '01a26d10-1e8f-7c55-9a5e-3f2a8f9d0c11'
  const both = { email: true, phone: true, phoneCountryCodes: ['1'] }
  const fetcher = vi.fn()
  let zone = 'Asia/Kolkata'

  beforeEach(() => {
    fetcher.mockReset()
    vi.stubGlobal('fetch', fetcher)
    zone = 'Asia/Kolkata'
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(
      () => ({ timeZone: zone }) as Intl.ResolvedDateTimeFormatOptions
    )
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const answer = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }))
  const sent = (field: string, value: string) =>
    answer({ success: true, data: { [field]: value, attempt_id: ATTEMPT, resend_after_seconds: 30, expires_in_seconds: 600 } })
  const call = (index: number) => {
    const [url, init] = fetcher.mock.calls[index]
    return { url: String(url), body: JSON.parse(init.body), headers: init.headers as Record<string, string> }
  }

  async function open(props: Partial<React.ComponentProps<typeof LedverySignInCard>> = {}) {
    render(<LedverySignInCard methods={['google', 'apple', 'email']} inCard={both} appName="YouSnaps" next="/auth/done" {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'Use phone or email' }))
    await settle()
  }

  it('reports just the active step and keeps an in-flight code tied to the selected method', async () => {
    const steps = vi.fn()
    let resolve!: (response: Response) => void
    fetcher.mockImplementationOnce(() => new Promise<Response>(done => { resolve = done }))
    await open({ onStepChange: steps })
    const email = screen.getByLabelText('Email address') as HTMLInputElement
    fireEvent.change(email, { target: { value: 'reader@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    expect(email.readOnly).toBe(true)
    expect((screen.getByRole('button', { name: 'Phone' }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Back' }) as HTMLButtonElement).disabled).toBe(true)
    await act(async () => resolve(await sent('email', 'reader@example.com')))
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(steps.mock.calls).toEqual([['start'], ['contact'], ['code'], ['contact'], ['start']])
  })

  it('clears a blocked code request when the reader switches to passkey', async () => {
    const onPasskey = vi.fn()
    fetcher.mockImplementationOnce(() => answer({ success: false, error: { code: 'TRUST_SCORE_TOO_LOW' } }, 403))
    await open({ onPasskey })
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'reader@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    expect(screen.getByRole('alert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Use a passkey' }))
    expect(onPasskey).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('offers the same chooser on a protected send refusal without retrying, navigating or losing the address', async () => {
    fetcher.mockImplementationOnce(() => answer({ success: false, error: { code: 'TRUST_SCORE_TOO_LOW', message: 'suspicious activity' } }, 403))
    await open()
    const input = () => screen.getByRole('textbox', { name: 'Email address' }) as HTMLInputElement
    fireEvent.change(input(), { target: { value: 'reader@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    expect(screen.getByRole('alert').textContent).toContain('Choose another sign-in method')
    expect(links().map(link => link.textContent)).toEqual(['Continue with Google', 'Continue with Apple'])
    expect(card().querySelector('.sm-ledvery-card__last')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Use phone or email' }))
    await settle()
    expect(input().value).toBe('reader@example.com')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(assign).not.toHaveBeenCalled()
  })

  it('does not promise a different provider on a contact-only card', async () => {
    fetcher.mockImplementationOnce(() => answer({ success: false, error: { code: 'TRUST_SCORE_TOO_LOW' } }, 403))
    await open({ methods: ['email'] })
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'reader@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    expect(screen.getByRole('alert').textContent).toBe('For your security, we couldn’t send a code. Please try again later.')
    expect(screen.getByRole('textbox', { name: 'Email address' })).toBeTruthy()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('puts "Use phone or email" first and keeps email out of the links', () => {
    render(<LedverySignInCard methods={['google', 'apple', 'email']} inCard={both} appName="YouSnaps" />)
    const buttons = within(card()).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(['Use phone or email'])
    expect(links().map((link) => link.textContent)).toEqual(['Continue with Google', 'Continue with Apple'])
    expect(card().querySelector('.sm-ledvery-card__list')?.firstElementChild?.textContent).toBe('Use phone or email')
    expect(card().textContent).toContain('YouSnaps uses Ledvery to keep your sign-in secure, so Google and Apple will ask you to continue to Ledvery.')
  })

  it('names the button after what is on, and needs the shared account', () => {
    render(<LedverySignInCard methods={['google', 'email']} inCard={{ email: true, phone: false, phoneCountryCodes: [] }} />)
    expect(screen.getByRole('button', { name: 'Use email' })).toBeTruthy()
    cleanup()
    render(<LedverySignInCard methods={['google', 'email']} inCard={{ email: false, phone: true, phoneCountryCodes: ['1'] }} />)
    expect(screen.getByRole('button', { name: 'Use phone' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Continue with email' })).toBeTruthy()
    cleanup()
    render(<LedverySignInCard methods={['google']} inCard={both} />)
    expect(within(card()).queryAllByRole('button')).toEqual([])
    cleanup()
    render(<LedverySignInCard methods={['google', 'email']} />)
    expect(links().map((link) => link.textContent)).toEqual(['Continue with email', 'Continue with Google'])
  })

  it('opens on Email outside the United States and Canada, and on Phone inside, after onSelect', async () => {
    const onSelect = vi.fn()
    await open({ onSelect })
    expect(onSelect).toHaveBeenCalledWith('email')
    expect(screen.getByRole('button', { name: 'Email' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('textbox', { name: 'Email address' })).toBeTruthy()
    cleanup()

    zone = 'America/Toronto'
    await open()
    expect(screen.getByRole('button', { name: 'Phone' }).getAttribute('aria-pressed')).toBe('true')
    const country = screen.getByRole('combobox', { name: 'Country' }) as HTMLSelectElement
    expect([...country.options].map((option) => option.textContent)).toEqual(['US +1', 'CA +1'])
    expect(country.value).toBe('CA')
    expect(card().textContent).toContain('We text a 6-digit code to US and Canadian numbers.')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('button', { name: 'Use phone or email' })).toBeTruthy()
  })

  it('stays on the buttons when onSelect says no', async () => {
    await open({ onSelect: () => false })
    expect(screen.queryByRole('textbox', { name: 'Email address' })).toBeNull()
  })

  it('emails a code, then signs in with it and goes on', async () => {
    fetcher.mockImplementationOnce(() => sent('email', 'ana@example.com')).mockImplementationOnce(() =>
      answer({ success: true, data: { next: '/auth/done', is_new_user: false } })
    )
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: ' Ana@Example.com ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    expect(call(0).url).toBe('/api/auth/ledvery/email-start')
    expect(call(0).body).toEqual({ email: 'Ana@Example.com' })
    expect(call(0).headers['x-anonymous-id']).toBe('visitor_0d3f5d0e')
    expect(screen.getByRole('heading', { name: 'Check your email' })).toBeTruthy()
    expect(card().textContent).toContain('ana@example.com')

    fireEvent.change(screen.getByRole('textbox', { name: '6-digit code' }), { target: { value: '123 456' } })
    await settle()
    expect(call(1).url).toBe('/api/auth/ledvery/email-finish')
    expect(call(1).body).toEqual({ email: 'ana@example.com', code: '123456', attempt_id: ATTEMPT, next: '/auth/done' })
    expect(assign).toHaveBeenCalledWith('/auth/done')
  })

  it('texts a code to a US number in the form Auth reads', async () => {
    zone = 'America/Chicago'
    fetcher.mockImplementationOnce(() => sent('phone', '+15550104477'))
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Phone number' }), { target: { value: '(555) 010-4477' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    expect(call(0).url).toBe('/api/auth/ledvery/phone-start')
    expect(call(0).body).toEqual({ phone: '+15550104477' })
    expect(screen.getByRole('heading', { name: 'Check your messages' })).toBeTruthy()
    expect(card().textContent).toContain('+1 (555) 010-4477')
    expect((screen.getByRole('button', { name: /Send a new code in 0:/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("shows Auth's sentence for a refusal, and checks the address before asking", async () => {
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'not an address' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    expect(fetcher).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe('Enter your email address, like name@example.com.')
    expect(screen.getByRole('textbox', { name: 'Email address' }).getAttribute('aria-invalid')).toBe('true')

    fetcher.mockImplementationOnce(() =>
      answer({ success: false, error: { code: 'EMAIL_CODE_LIMIT', message: 'That address has had five codes this hour.' } }, 429)
    )
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'ana@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    expect(screen.getByRole('alert').textContent).toBe('That address has had five codes this hour.')
    expect((screen.getByRole('textbox', { name: 'Email address' }) as HTMLInputElement).value).toBe('ana@example.com')
  })

  it('asks for a name only after a new verified account and resumes the intended destination', async () => {
    fetcher
      .mockImplementationOnce(() => sent('email', 'new@example.com'))
      .mockImplementationOnce(() => answer({ success: true, data: { next: '/auth/done', is_new_user: true } }))
      .mockImplementationOnce(() => answer({ success: true, data: {} }))
    render(<LedverySignInCard methods={['email']} inCard={{ ...both, phone: false }} offerName />)
    fireEvent.click(screen.getByText('Use email'))
    await settle()
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'new@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    fireEvent.change(screen.getByRole('textbox', { name: '6-digit code' }), { target: { value: '246810' } })
    await settle()
    expect(assign).not.toHaveBeenCalled()
    fireEvent.change(screen.getByRole('textbox', { name: 'Your name' }), { target: { value: 'Ana' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
    await settle()
    expect(call(2).url).toBe('/api/auth/ledvery/profile-name')
    expect(assign).toHaveBeenCalledWith('/auth/done')
  })

  it('offers a new email account a phone number it keeps unconfirmed, or a skip', async () => {
    fetcher
      .mockImplementationOnce(() => sent('email', 'new@example.com'))
      .mockImplementationOnce(() => answer({ success: true, data: { next: '/auth/done', is_new_user: true } }))
      .mockImplementationOnce(() => answer({ success: true, data: { phone: '+919876543210' } }))
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'new@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    fireEvent.change(screen.getByRole('textbox', { name: '6-digit code' }), { target: { value: '246810' } })
    await settle()
    expect(assign).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { name: 'Add a phone number?' })).toBeTruthy()
    expect((screen.getByRole('combobox', { name: 'Country' }) as HTMLSelectElement).value).toBe('IN')
    fireEvent.change(screen.getByRole('textbox', { name: 'Phone number' }), { target: { value: '098765 43210' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
    await settle()
    expect(call(2).url).toBe('/api/auth/ledvery/phone-number')
    expect(call(2).body).toEqual({ phone: '+919876543210' })
    expect(assign).toHaveBeenCalledWith('/auth/done')
  })

  it('opens the connect step, and sends a two-step account to the password page', async () => {
    fetcher
      .mockImplementationOnce(() => sent('email', 'old@example.com'))
      .mockImplementationOnce(() => answer({ success: false, error: { code: 'LINK_REQUIRED' }, data: { redirect: '/auth?link=1' } }, 409))
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'old@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    fireEvent.change(screen.getByRole('textbox', { name: '6-digit code' }), { target: { value: '111111' } })
    await settle()
    expect(assign).toHaveBeenLastCalledWith('/auth?link=1')
    cleanup()

    fetcher
      .mockImplementationOnce(() => sent('email', 'mfa@example.com'))
      .mockImplementationOnce(() => answer({ success: false, error: { code: 'PASSWORD_SIGN_IN_REQUIRED', message: 'Two-step.' } }, 409))
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'mfa@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    fireEvent.change(screen.getByRole('textbox', { name: '6-digit code' }), { target: { value: '222222' } })
    await settle()
    expect(assign).toHaveBeenLastCalledWith('/api/auth/ledvery/start?provider=email&next=%2Fauth%2Fdone&visitor=visitor_0d3f5d0e')
  })

  it('shows a wrong code, clears it, and lets the person try again', async () => {
    fetcher
      .mockImplementationOnce(() => sent('email', 'ana@example.com'))
      .mockImplementationOnce(() =>
        answer({ success: false, error: { code: 'EMAIL_CODE_INVALID', message: 'That code is not right or has expired.' } }, 400)
      )
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'ana@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    fireEvent.change(screen.getByRole('textbox', { name: '6-digit code' }), { target: { value: '999999' } })
    await settle()
    expect(screen.getByRole('alert').textContent).toBe('That code is not right or has expired.')
    expect((screen.getByRole('textbox', { name: '6-digit code' }) as HTMLInputElement).value).toBe('')
    expect(assign).not.toHaveBeenCalled()
  })

  it('takes the same code again after a refusal, and never shows a server failure text', async () => {
    fetcher
      .mockImplementationOnce(() => sent('email', 'ana@example.com'))
      .mockImplementationOnce(() => answer({ success: false, error: { code: 'UNAVAILABLE', message: 'An internal error occurred' } }, 503))
      .mockImplementationOnce(() => answer({ success: true, data: { next: '//evil.example/x', is_new_user: false } }))
    await open()
    fireEvent.change(screen.getByRole('textbox', { name: 'Email address' }), { target: { value: 'ana@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await settle()
    fireEvent.change(screen.getByRole('textbox', { name: '6-digit code' }), { target: { value: '123456' } })
    await settle()
    expect(screen.getByRole('alert').textContent).toBe('Something went wrong on our side. Try again in a moment.')
    fireEvent.change(screen.getByRole('textbox', { name: '6-digit code' }), { target: { value: '123456' } })
    await settle()
    expect(fetcher).toHaveBeenCalledTimes(3)
    expect(assign).toHaveBeenCalledWith('/')
  })

  it('ranks every rule of its own above a page that styles all buttons, titles and fields', () => {
    const { container } = render(<LedverySignInCard methods={['google']} />)
    const css = container.querySelector('style')?.textContent ?? ''
    const over = ':not(#sm-lc):not(#sm-lc)'
    for (const part of ['button', 'back', 'primary', 'title', 'field', 'note', 'segment']) {
      expect(css).toContain(`.sm-ledvery-card__${part}${over}`)
    }
    // Each selector that starts a rule, or follows a comma, carries it. ("__note *" is what the page keeps.)
    expect(css.match(/(?:^|\n\s*|,)(?:select)?\.sm-ledvery-card__[a-z-]+(?!:not\(#sm-lc)(?![a-z-]| \*)/g)).toBeNull()
    expect(css).toContain('{all:revert;box-sizing:border-box}')
    // The message under a field is Signals' to draw.
    expect(css).toContain('.sm-signal-field *')
  })

  it("leaves the card's own place on the page to the application's class", () => {
    const { container } = render(<LedverySignInCard methods={['google']} className="hidden" />)
    const css = container.querySelector('style')?.textContent ?? ''
    const root = /\n\.sm-ledvery-card:not\(#sm-lc\):not\(#sm-lc\)\{([^}]*)\}/.exec(css)![1]
    expect(root).not.toMatch(/(^|;)(display|width|margin):/)
    expect(root).toContain('padding:18px 0 0')
  })

  it("holds its icons' size and lines against a page that styles every svg", () => {
    const { container } = render(<LedverySignInCard methods={['email']} />)
    const lock = container.querySelector<SVGElement>('.sm-ledvery-card__lock')!
    expect(lock.style.fill).toBe('none')
    expect(lock.style.width).toBe('14px')
  })

  it("leaves the application's own password form to the page", () => {
    const { container } = render(
      <LedverySignInCard methods={['google']} password={{ form: <form aria-label="own" /> } as never} />)
    fireEvent.click(container.querySelector('.sm-ledvery-card__password')!)
    expect(screen.getByRole('form', { name: 'own' }).closest('.sm-ledvery-card__host')).not.toBeNull()
    expect(container.querySelector('style')?.textContent).toContain(':not(.sm-ledvery-card__host *')
  })

  it('takes the plain colour it sits on when the application names none', () => {
    const surface = (style: React.CSSProperties, given?: string, theme?: 'dark') => {
      const { container, unmount } = render(
        <div style={{ backgroundColor: 'rgb(232, 238, 244)' }}><div style={style}><LedverySignInCard methods={['google']} surface={given} theme={theme} /></div></div>)
      const found = container.querySelector<HTMLElement>('.sm-ledvery-card')!.style.getPropertyValue('--sm-lc-surface')
      unmount()
      return found
    }
    expect(surface({})).toBe('rgb(232, 238, 244)')
    // The light card's navy text would vanish on a dark panel, and the other way round.
    expect(surface({ backgroundColor: 'rgb(26, 46, 72)' })).toBe('#F4F6FB')
    expect(surface({ backgroundColor: 'rgb(26, 46, 72)' }, undefined, 'dark')).toBe('rgb(26, 46, 72)')
    expect(surface({}, undefined, 'dark')).toBe('#1B1E26')
    expect(surface({ backgroundColor: 'rgba(1, 2, 3, 0.5)' })).toBe('#FFFFFF')
    expect(surface({ backgroundColor: 'rgba(250, 251, 252, 0.96)' })).toBe('rgb(250, 251, 252)')
    expect(surface({ backgroundImage: 'linear-gradient(red, blue)' })).toBe('#FFFFFF')
    expect(surface({}, '#123456')).toBe('#123456')
  })

  it('draws the letters of the Ledvery logo with their holes open', () => {
    const { container } = render(<LedverySignInCard methods={['google']} />)
    const paths = Array.from(container.querySelectorAll('.sm-ledvery-card__lockup path'))
    expect(paths).toHaveLength(8)
    expect(paths.every((path) => path.getAttribute('fill-rule') === 'evenodd')).toBe(true)
    // "e", "d" and "e": an outline and its hole.
    expect(paths.filter((path) => path.getAttribute('d')!.match(/M/g)!.length === 2)).toHaveLength(3)
  })

  it('shows Ledvery’s logo a fifth larger', () => {
    const { container } = render(<LedverySignInCard methods={['google']} />)
    expect(container.querySelector('style')?.textContent).toContain('width:91px;height:36px')
  })
})

it('orders the contact button and links together, and keeps last success distinct from attribution', () => {
  const cookies = vi.spyOn(document, 'cookie', 'get').mockReturnValue('__Host-sm-ledvery-last=email')
  try {
    onPage('/account?gclid=not-retained')
    const { rerender } = render(<LedverySignInCard methods={['apple', 'email', 'google', 'facebook']}
      inCard={{ email: true, phone: true, phoneCountryCodes: ['1'] }} />)
    const order = () => Array.from(card().querySelectorAll('[data-method]'), node => node.getAttribute('data-method'))
    expect(order()).toEqual(['google', 'contact', 'facebook', 'apple'])
    expect(screen.getByText('Last used').closest('button')?.dataset.method).toBe('contact')
    rerender(<LedverySignInCard methods={['apple', 'facebook']} />)
    expect(order()).toEqual(['facebook', 'apple'])
    expect(screen.queryByText('Last used')).toBeNull()
  } finally {
    cookies.mockRestore()
    localStorage.clear?.()
  }
})

describe('Existing app passwords', () => {
  function Example() {
    const [email, setEmail] = React.useState('')
    return <LedverySignInCard methods={['email', 'facebook']} appName="Example"
      inCard={{ email: true, phone: false, phoneCountryCodes: [] }}
      password={{ email, onEmailChange: setEmail, form: <input aria-label="Account" type="email" value={email} onChange={e => setEmail(e.target.value)} /> }} />
  }

  it('only mounts one entry form at a time and carries the email in both directions', async () => {
    render(<Example />)
    expect(screen.queryByRole('textbox')).toBeNull()
    fireEvent.click(screen.getByText('Use email'))
    await settle()
    fireEvent.change(screen.getByRole('textbox'), {target: { value: 'one@example.com' }})
    fireEvent.click(screen.getByText('Use a password instead'))
    expect((screen.getByRole('textbox', {name: 'Account'}) as HTMLInputElement).value).toBe('one@example.com')
    fireEvent.change(screen.getByRole('textbox'), {target: {value: 'two@example.com'}})
    fireEvent.click(screen.getByText('Email me a code instead'))
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('two@example.com')
    expect(assign).not.toHaveBeenCalled()
  })

  it('lets returning users open app sign-in directly and go back to the picker', () => {
    render(<Example />)
    fireEvent.click(screen.getByText(/Sign in with your Example password/))
    expect(screen.getByRole('textbox')).toBe(document.activeElement)
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByText('Use email')).toBeTruthy()
  })
})

it('uses recovery hints for ordering only, including in-card email', () => {
  onPage('/account?fbclid=campaign')
  const options = {
    methods: ['facebook', 'google', 'email'] as const,
    inCard: { email: true, phone: false, phoneCountryCodes: [] },
  }
  const { rerender } = render(<LedverySignInCard {...options} recoveryMethod="google" />)
  const buttons = () => Array.from(card().querySelectorAll('[data-method]'), node => node.getAttribute('data-method'))
  expect(buttons()).toEqual(['google', 'contact', 'facebook'])
  expect(screen.queryByText('Last used')).toBeNull()
  rerender(<LedverySignInCard {...options} recoveryMethod="email" />)
  expect(buttons()).toEqual(['contact', 'facebook', 'google'])
  expect(screen.queryByText('Last used')).toBeNull()
  rerender(<LedverySignInCard {...options} recoveryMethod="apple" />)
  expect(buttons()).toEqual(['facebook', 'contact', 'google'])
  expect(screen.queryByText('Last used')).toBeNull()
  expect(document.cookie).not.toContain('__Host-sm-ledvery-last=')
  localStorage.clear?.()
})

it('keeps the browser’s last success distinct from the account hint on recovery', () => {
  const cookies = vi.spyOn(document, 'cookie', 'get').mockReturnValue('__Host-sm-ledvery-last=google')
  try {
    onPage('/membership?proof=1')
    render(<LedverySignInCard methods={['facebook', 'google', 'apple']} recoveryMethod="apple" />)
    expect(card().querySelector('[data-method]')?.getAttribute('data-method')).toBe('apple')
    expect(screen.getByText('Last used').closest('a')?.dataset.method).toBe('google')
    expect(screen.getByText('Continue with Facebook')).toBeTruthy()
  } finally {
    cookies.mockRestore()
    localStorage.clear?.()
  }
})

it('shows exactly one account badge only for an available, confirmed recovery method', () => {
  const cookies = vi.spyOn(document, 'cookie', 'get').mockReturnValue('__Host-sm-ledvery-last=google')
  try {
    onPage('/membership?proof=1')
    const options = {methods: ['apple', 'google', 'facebook', 'email'] as const, inCard: {email: true, phone: false, phoneCountryCodes: []}}
    const { rerender } = render(<LedverySignInCard {...options} recoveryMethod="apple" recoveryMethodIsLastUsed />)
    expect(screen.getByText('Last used').closest('a')?.dataset.method).toBe('apple')
    expect(screen.getByText('Last used').title).toBe('Last used for this account')
    rerender(<LedverySignInCard {...options} recoveryMethod="email" recoveryMethodIsLastUsed />)
    expect(screen.getByText('Last used').closest('button')?.dataset.method).toBe('contact')
    rerender(<LedverySignInCard methods={['google']} recoveryMethod="apple" recoveryMethodIsLastUsed />)
    expect(screen.queryByText('Last used')).toBeNull()
    rerender(<LedverySignInCard {...options} />)
    expect(screen.getByText('Last used').closest('a')?.dataset.method).toBe('google')
  } finally {
    cookies.mockRestore()
    localStorage.clear?.()
  }
})
