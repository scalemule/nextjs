// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useUser } from './useUser'

const sdk = vi.hoisted(() => ({ client: { post: vi.fn() }, authProxyUrl: '/api/auth' }))
vi.mock('../provider', () => ({ useScaleMule: () => sdk }))
const request = vi.fn()
beforeEach(() => {
  document.cookie = 'sm_csrf=csrf'
  sdk.authProxyUrl = '/api/auth'
  sdk.client.post.mockReset()
  request.mockReset().mockImplementation(() => Promise.resolve(Response.json({ success: true, data: { message: 'accepted' } })))
  vi.stubGlobal('fetch', request)
})
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('uses the cookie routes with CSRF and exact credential fields', async () => {
  const { result } = renderHook(useUser)
  await act(async () => {
    await result.current.changePassword('before', 'after123')
    await result.current.changeEmail('user@example.org', 'after123')
    await result.current.prepareDataExport()
  })
  expect(request.mock.calls.map(c => c[0])).toEqual(['/api/auth/change-password', '/api/auth/change-email', '/api/auth/export-data/start'])
  for (const [, init] of request.mock.calls) {
    expect(init.headers['x-csrf-token']).toBe('csrf')
    expect(init.credentials).toBe('include')
  }
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ current_password: 'before', new_password: 'after123' })
  expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({ new_email: 'user@example.org', password: 'after123' })
  expect(sdk.client.post).not.toHaveBeenCalled()
})

it('returns an expiring local JSON blob without persisting account data or using a remote link', async () => {
  const { result } = renderHook(useUser)
  request.mockResolvedValueOnce(Response.json({ success: true, data: { user: { full_name: 'Анна 🐈' } } }))
  vi.useFakeTimers()
  const createObjectURL = vi.fn(() => 'blob:local')
  const revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }))
  await act(async () => { expect(await result.current.exportData()).toEqual({ download_url: 'blob:local' }) })
  expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'application/json' }))
  vi.advanceTimersByTime(60000)
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:local')
})

it('keeps the direct authenticated routes but refuses browser exports without a server check', async () => {
  sdk.authProxyUrl = ''
  const { result } = renderHook(useUser)
  await act(async () => {
    await result.current.changePassword('before', 'after123')
    await result.current.changeEmail('user@example.org', 'after123')
    await expect(result.current.exportData()).rejects.toThrow('server auth')
  })
  expect(sdk.client.post.mock.calls.map(c => c[0])).toEqual(['/v1/auth/password/change', '/v1/auth/email/change'])
  expect(request).not.toHaveBeenCalled()
})
