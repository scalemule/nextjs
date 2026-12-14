'use client'

import { useState, useCallback, useMemo } from 'react'
import { proxyFetch } from './useAuth'
import { useScaleMule } from '../provider'
import { ScaleMuleApiError } from '../types'
import type {
  UseUserReturn,
  Profile,
  UpdateProfileRequest,
  ApiError,
} from '../types'

/**
 * User profile hook for ScaleMule
 *
 * Provides profile management, password changes, and account operations.
 *
 * @example
 * ```tsx
 * function ProfilePage() {
 *   const { profile, update, changePassword } = useUser()
 *
 *   const handleUpdate = async () => {
 *     await update({ full_name: 'New Name' })
 *   }
 * }
 * ```
 */
export function useUser(): UseUserReturn {
  const { client, user, setUser, authProxyUrl } = useScaleMule()

  const [loading, setLoading] = useState(false)
  const [localError, setLocalError] = useState<ApiError | null>(null)

  /**
   * Update user profile
   */
  const update = useCallback(
    async (data: UpdateProfileRequest): Promise<Profile> => {
      setLocalError(null)
      setLoading(true)

      try {
        const profileData = await client.patch<Profile>('/v1/auth/profile', data)

        // Update user in context
        setUser(profileData)

        return profileData
      } finally {
        setLoading(false)
      }
    },
    [client, setUser]
  )

  /**
   * Change password
   */
  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<void> => {
      setLocalError(null)
      setLoading(true)

      try {
        const body = {
          current_password: currentPassword,
          new_password: newPassword,
        }
        if (authProxyUrl) {
          const result = await proxyFetch(authProxyUrl, 'change-password', { body })
          if (!result.success) throw result.error || new Error('Could not confirm the change.')
        } else {
          await client.post('/v1/auth/password/change', body)
        }
      } finally {
        setLoading(false)
      }
    },
    [client, authProxyUrl]
  )

  /**
   * Change email address
   */
  const changeEmail = useCallback(
    async (newEmail: string, password: string): Promise<void> => {
      setLocalError(null)
      setLoading(true)

      try {
        const body = {
          new_email: newEmail,
          password,
        }
        if (authProxyUrl) {
          const result = await proxyFetch(authProxyUrl, 'change-email', { body })
          if (!result.success) throw result.error || new Error('Could not confirm the change.')
        } else {
          await client.post('/v1/auth/email/change', body)
        }

        // Note: Email change typically requires verification
        // User should check their email
      } finally {
        setLoading(false)
      }
    },
    [client, authProxyUrl]
  )

  /**
   * Delete account
   */
  const deleteAccount = useCallback(
    async (password: string): Promise<void> => {
      setLocalError(null)
      setLoading(true)

      try {
        await client.post('/v1/auth/delete-account', {
          password,
        })

        // Clear session after account deletion
        await client.clearSession()
        setUser(null)
      } finally {
        setLoading(false)
      }
    },
    [client, setUser]
  )

  const prepareDataExport = useCallback(async () => {
    if (!authProxyUrl) throw new Error('Account export requires the server auth routes.')
    const result = await proxyFetch(authProxyUrl, 'export-data/start')
    if (!result.success) throw result.error || new Error('Unable to prepare account export.')
  }, [authProxyUrl])

  const exportData = useCallback(async (): Promise<{ download_url: string }> => {
    if (!authProxyUrl) throw new Error('Account export requires the server auth routes.')
    setLocalError(null)
    setLoading(true)
    try {
      const result = await proxyFetch(authProxyUrl, 'export-data')
      if (!result.success || !result.data) throw result.error || new Error('Unable to export account data.')
      const download_url = URL.createObjectURL(new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' }))
      setTimeout(() => URL.revokeObjectURL(download_url), 60000)
      return { download_url }
    } finally {
      setLoading(false)
    }
  }, [authProxyUrl])

  return useMemo(
    () => ({
      profile: user as Profile | null,
      loading,
      error: localError,
      update,
      changePassword,
      changeEmail,
      deleteAccount,
      prepareDataExport,
      exportData,
    }),
    [user, loading, localError, update, changePassword, changeEmail, deleteAccount, prepareDataExport, exportData]
  )
}
