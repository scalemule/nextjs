/**
 * Tests for the anonymous-ID propagation through the client-context
 * extraction + header-building utilities. See ../../CHANGELOG entry for
 * the anonymous-ID consolidation work — this file exists to prevent
 * regression on the proxy → gateway forwarding path.
 */
import { describe, it, expect } from 'vitest'
import {
  extractClientContext,
  extractClientContextFromReq,
  buildClientContextHeaders,
} from './context'

function mockRequest(headers: Record<string, string>) {
  return {
    headers: {
      get(name: string) {
        return headers[name.toLowerCase()] ?? null
      },
    },
  }
}

function mockNodeReq(headers: Record<string, string | string[] | undefined>) {
  return {
    headers,
  }
}

it('prefers the hosting ingress IP over a caller-supplied CDN header', () => {
  const context = extractClientContext(mockRequest({ 'x-real-ip': '203.0.113.5', 'cf-connecting-ip': '198.51.100.9' }))
  expect(context.ip).toBe('203.0.113.5')
})

describe('extractClientContext (App Router)', () => {
  it('reads x-anonymous-id off the incoming request', () => {
    const ctx = extractClientContext(
      mockRequest({
        'x-anonymous-id': 'anon-abc-123',
        'x-real-ip': '203.0.113.5',
      })
    )
    expect(ctx.anonymousId).toBe('anon-abc-123')
    expect(ctx.ip).toBe('203.0.113.5')
  })

  it('leaves anonymousId undefined when the header is absent', () => {
    const ctx = extractClientContext(mockRequest({ 'x-real-ip': '203.0.113.5' }))
    expect(ctx.anonymousId).toBeUndefined()
  })
})

describe('extractClientContextFromReq (Pages Router)', () => {
  it('reads x-anonymous-id off Node-style header bag', () => {
    const ctx = extractClientContextFromReq(
      mockNodeReq({
        'x-anonymous-id': 'anon-pages-789',
        'user-agent': 'pagebot/1.0',
      })
    )
    expect(ctx.anonymousId).toBe('anon-pages-789')
    expect(ctx.userAgent).toBe('pagebot/1.0')
  })
})

describe('buildClientContextHeaders', () => {
  it('re-emits x-anonymous-id for the server-to-gateway hop', () => {
    const headers = buildClientContextHeaders({
      ip: '203.0.113.5',
      userAgent: 'foo/1.0',
      anonymousId: 'anon-xyz',
    })
    expect(headers['x-anonymous-id']).toBe('anon-xyz')
    // The IP forwarding shape stays the same — anonymous-id is additive.
    expect(headers['x-sm-forwarded-client-ip']).toBe('203.0.113.5')
    expect(headers['X-Client-User-Agent']).toBe('foo/1.0')
  })

  it('does not emit the header when anonymousId is absent', () => {
    const headers = buildClientContextHeaders({ ip: '203.0.113.5' })
    expect(headers['x-anonymous-id']).toBeUndefined()
  })

  it('returns empty for undefined context', () => {
    expect(buildClientContextHeaders(undefined)).toEqual({})
  })
})

describe('round-trip — extract then re-emit', () => {
  it('forwards the visitor anonymous ID end-to-end', () => {
    // Simulates: browser → proxy route → server-to-gateway call.
    // The browser sets `x-anonymous-id`; the proxy route extracts it;
    // `buildClientContextHeaders` re-emits it on the call to the gateway.
    const ctx = extractClientContext(
      mockRequest({ 'x-anonymous-id': 'visitor-42' })
    )
    const outbound = buildClientContextHeaders(ctx)
    expect(outbound['x-anonymous-id']).toBe('visitor-42')
  })
})

it('also prefers the hosting ingress IP in Pages Router', () => {
  expect(extractClientContextFromReq(mockNodeReq({ 'x-real-ip': '203.0.113.5', 'cf-connecting-ip': '198.51.100.9' })).ip).toBe('203.0.113.5')
})


describe('explicit ingress IP boundary', () => {
  it('uses the ALB final hop and ignores spoofed alternate headers', () => {
    const request = { headers: new Headers({ 'x-forwarded-for': '203.0.113.5, 198.51.100.10', 'x-real-ip': '203.0.113.5', 'cf-connecting-ip': '203.0.113.5' }) }
    expect(extractClientContext(request, { trustedIpHeader: 'x-forwarded-for' }).ip).toBe('198.51.100.10')
    request.headers.set('x-forwarded-for', '203.0.113.5, invalid')
    expect(extractClientContext(request, { trustedIpHeader: 'x-forwarded-for' }).ip).toBeUndefined()
    request.headers.delete('x-forwarded-for')
    expect(extractClientContext(request, { trustedIpHeader: 'x-forwarded-for' }).ip).toBeUndefined()
  })
})

describe('IPv6 visitor forwarding', () => {
  it.each(['2001:db8::1', '2001:db8:1:2::3456', '::ffff:192.0.2.1', '2001:db8::192.0.2.2'])(
    'sends only the final ingress address for %s',
    address => {
      const request = mockRequest({
        'x-forwarded-for': '203.0.113.5, ' + address,
        'x-real-ip': '198.51.100.10',
        'cf-connecting-ip': '198.51.100.11',
        'user-agent': 'Example Browser',
      })
      const visitor = extractClientContext(request, { trustedIpHeader: 'x-forwarded-for' })
      expect(visitor.ip).toBe(address)
      expect(buildClientContextHeaders(visitor)).toMatchObject({
        'x-sm-forwarded-client-ip': address,
        'X-Client-IP': address,
        'X-Client-User-Agent': 'Example Browser',
      })
      expect(extractClientContextFromReq(mockNodeReq({ 'x-real-ip': address })).ip).toBe(address)
    }
  )

  it.each(['', '2001:db8:::5', '2001:db8::1%en0', '[2001:db8::5]:443', '::ffff:192.0.2.999'])(
    'omits an invalid final hop without trusting earlier addresses or alternate fields',
    invalid => {
      const request = {
        ip: '198.51.100.3',
        headers: new Headers({
          'x-forwarded-for': '2001:db8::1, ' + invalid,
          'x-real-ip': '198.51.100.1',
          'cf-connecting-ip': '198.51.100.2',
        }),
      }
      const visitor = extractClientContext(request, { trustedIpHeader: 'x-forwarded-for' })
      expect(visitor.ip).toBeUndefined()
      const headers = buildClientContextHeaders(visitor)
      expect(headers['x-sm-forwarded-client-ip']).toBeUndefined()
      expect(headers['X-Client-IP']).toBeUndefined()
    }
  )
})
