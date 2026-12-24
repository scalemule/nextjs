/** @vitest-environment jsdom */

import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { LedveryLinkCard } from './LedveryLinkCard'

afterEach(cleanup)

it('starts with password proof only and keeps empty submissions in the app', async () => {
  render(<LedveryLinkCard appName="ToyRound" back="/account" />)
  expect(screen.getByRole('heading').textContent).toContain('ToyRound')
  const password = document.querySelector<HTMLInputElement>('input[autocomplete="current-password"]')!
  expect(password.required).toBe(true)
  expect(password.form?.noValidate).toBe(true)
  expect(document.querySelector('input[autocomplete="one-time-code"]')).toBeNull()
  fireEvent.click(screen.getByRole('button'))
  expect(password.getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByRole('link').getAttribute('href')).toBe('/account')
})
