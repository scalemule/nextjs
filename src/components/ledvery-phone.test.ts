import { describe, expect, it } from 'vitest'
import {
  PHONE_COUNTRY_OPTIONS,
  composePhoneNumber,
  countryOfTimeZone,
  displayPhoneNumber,
  inUsOrCanada,
  signInCountries,
} from './ledvery-phone'

describe('phone numbers in the card', () => {
  it('knows the United States and Canada by time zone, territories included', () => {
    for (const zone of ['America/New_York', 'America/Los_Angeles', 'America/Indiana/Indianapolis', 'Pacific/Honolulu', 'America/Puerto_Rico', 'America/Toronto', 'America/Vancouver', 'US/Eastern', 'Canada/Pacific']) {
      expect(inUsOrCanada(zone), zone).toBe(true)
    }
    for (const zone of ['Asia/Kolkata', 'Asia/Dhaka', 'America/Mexico_City', 'America/Jamaica', 'America/Santo_Domingo', 'Europe/London', '', undefined]) {
      expect(inUsOrCanada(zone), String(zone)).toBe(false)
    }
    expect(countryOfTimeZone('America/Toronto')).toBe('CA')
    expect(countryOfTimeZone('America/Chicago')).toBe('US')
    expect(countryOfTimeZone('Asia/Kolkata')).toBe('IN')
    expect(countryOfTimeZone('Africa/Lagos')).toBe('NG')
    expect(countryOfTimeZone('Antarctica/Troll')).toBeUndefined()
  })

  it('offers for sign-in only the countries the application texts', () => {
    expect(signInCountries(['1']).map((option) => option.iso)).toEqual(['US', 'CA'])
    expect(signInCountries(['1', '44']).map((option) => option.iso)).toEqual(['US', 'CA', 'GB'])
    expect(signInCountries(['7']).map((option) => option.iso)).toEqual(['KZ', 'RU'])
    expect(signInCountries(['999']).map((option) => option.name)).toEqual(['+999'])
    expect(signInCountries([])).toEqual([])
  })

  it('writes the number as Auth reads it', () => {
    expect(composePhoneNumber('1', '(555) 010-4477')).toBe('+15550104477')
    expect(composePhoneNumber('1', '1 555 010 4477')).toBe('+15550104477')
    expect(composePhoneNumber('91', '098765 43210')).toBe('+919876543210')
    expect(composePhoneNumber('44', '07700 900123')).toBe('+447700900123')
    expect(composePhoneNumber('91', '+880 1712-345678')).toBe('+8801712345678')
    expect(composePhoneNumber('1', '00 234 803 123 4567')).toBe('+2348031234567')
    expect(composePhoneNumber('1', 'call me')).toBe('')
    expect(displayPhoneNumber('+15550104477')).toBe('+1 (555) 010-4477')
    expect(displayPhoneNumber('+919876543210')).toBe('+919876543210')
  })

  it('lists each country once, with a calling code', () => {
    const isos = PHONE_COUNTRY_OPTIONS.map((option) => option.iso)
    expect(new Set(isos).size).toBe(isos.length)
    for (const option of PHONE_COUNTRY_OPTIONS) expect(option.dial, option.name).toMatch(/^[1-9][0-9]{0,3}$/)
    for (const iso of ['IN', 'BD', 'PK', 'ID', 'NG', 'PH', 'NP', 'TZ', 'ET', 'EG', 'KE']) expect(isos).toContain(iso)
  })
})
