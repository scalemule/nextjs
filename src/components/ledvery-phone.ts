/**
 * Countries and phone numbers for the "Secured by Ledvery" card: the country
 * lists of its phone fields, a guess of the visitor's country from the
 * browser's time zone, and the number as Auth reads it (E.164).
 *
 * The time zone only chooses what the card shows first. Which numbers get a
 * text is decided by ScaleMule Auth (the application's countries).
 */

export interface PhoneCountryOption {
  /** ISO 3166 code. */
  iso: string
  name: string
  /** Country calling code without `+`. */
  dial: string
}

/** United States and Canada first, then by name. */
export const PHONE_COUNTRY_OPTIONS: readonly PhoneCountryOption[] = [
  { iso: 'US', name: 'United States', dial: '1' },
  { iso: 'CA', name: 'Canada', dial: '1' },
  { iso: 'AF', name: 'Afghanistan', dial: '93' },
  { iso: 'AL', name: 'Albania', dial: '355' },
  { iso: 'DZ', name: 'Algeria', dial: '213' },
  { iso: 'AR', name: 'Argentina', dial: '54' },
  { iso: 'AM', name: 'Armenia', dial: '374' },
  { iso: 'AU', name: 'Australia', dial: '61' },
  { iso: 'AT', name: 'Austria', dial: '43' },
  { iso: 'AZ', name: 'Azerbaijan', dial: '994' },
  { iso: 'BH', name: 'Bahrain', dial: '973' },
  { iso: 'BD', name: 'Bangladesh', dial: '880' },
  { iso: 'BY', name: 'Belarus', dial: '375' },
  { iso: 'BE', name: 'Belgium', dial: '32' },
  { iso: 'BJ', name: 'Benin', dial: '229' },
  { iso: 'BO', name: 'Bolivia', dial: '591' },
  { iso: 'BA', name: 'Bosnia and Herzegovina', dial: '387' },
  { iso: 'BW', name: 'Botswana', dial: '267' },
  { iso: 'BR', name: 'Brazil', dial: '55' },
  { iso: 'BG', name: 'Bulgaria', dial: '359' },
  { iso: 'BF', name: 'Burkina Faso', dial: '226' },
  { iso: 'KH', name: 'Cambodia', dial: '855' },
  { iso: 'CM', name: 'Cameroon', dial: '237' },
  { iso: 'CL', name: 'Chile', dial: '56' },
  { iso: 'CN', name: 'China', dial: '86' },
  { iso: 'CO', name: 'Colombia', dial: '57' },
  { iso: 'CD', name: 'Congo (DRC)', dial: '243' },
  { iso: 'CR', name: 'Costa Rica', dial: '506' },
  { iso: 'CI', name: 'Côte d’Ivoire', dial: '225' },
  { iso: 'HR', name: 'Croatia', dial: '385' },
  { iso: 'CY', name: 'Cyprus', dial: '357' },
  { iso: 'CZ', name: 'Czechia', dial: '420' },
  { iso: 'DK', name: 'Denmark', dial: '45' },
  { iso: 'DO', name: 'Dominican Republic', dial: '1' },
  { iso: 'EC', name: 'Ecuador', dial: '593' },
  { iso: 'EG', name: 'Egypt', dial: '20' },
  { iso: 'SV', name: 'El Salvador', dial: '503' },
  { iso: 'EE', name: 'Estonia', dial: '372' },
  { iso: 'ET', name: 'Ethiopia', dial: '251' },
  { iso: 'FI', name: 'Finland', dial: '358' },
  { iso: 'FR', name: 'France', dial: '33' },
  { iso: 'GE', name: 'Georgia', dial: '995' },
  { iso: 'DE', name: 'Germany', dial: '49' },
  { iso: 'GH', name: 'Ghana', dial: '233' },
  { iso: 'GR', name: 'Greece', dial: '30' },
  { iso: 'GT', name: 'Guatemala', dial: '502' },
  { iso: 'HN', name: 'Honduras', dial: '504' },
  { iso: 'HK', name: 'Hong Kong', dial: '852' },
  { iso: 'HU', name: 'Hungary', dial: '36' },
  { iso: 'IS', name: 'Iceland', dial: '354' },
  { iso: 'IN', name: 'India', dial: '91' },
  { iso: 'ID', name: 'Indonesia', dial: '62' },
  { iso: 'IQ', name: 'Iraq', dial: '964' },
  { iso: 'IE', name: 'Ireland', dial: '353' },
  { iso: 'IL', name: 'Israel', dial: '972' },
  { iso: 'IT', name: 'Italy', dial: '39' },
  { iso: 'JM', name: 'Jamaica', dial: '1' },
  { iso: 'JP', name: 'Japan', dial: '81' },
  { iso: 'JO', name: 'Jordan', dial: '962' },
  { iso: 'KZ', name: 'Kazakhstan', dial: '7' },
  { iso: 'KE', name: 'Kenya', dial: '254' },
  { iso: 'KW', name: 'Kuwait', dial: '965' },
  { iso: 'KG', name: 'Kyrgyzstan', dial: '996' },
  { iso: 'LV', name: 'Latvia', dial: '371' },
  { iso: 'LB', name: 'Lebanon', dial: '961' },
  { iso: 'LT', name: 'Lithuania', dial: '370' },
  { iso: 'LU', name: 'Luxembourg', dial: '352' },
  { iso: 'MG', name: 'Madagascar', dial: '261' },
  { iso: 'MW', name: 'Malawi', dial: '265' },
  { iso: 'MY', name: 'Malaysia', dial: '60' },
  { iso: 'MV', name: 'Maldives', dial: '960' },
  { iso: 'ML', name: 'Mali', dial: '223' },
  { iso: 'MT', name: 'Malta', dial: '356' },
  { iso: 'MX', name: 'Mexico', dial: '52' },
  { iso: 'MD', name: 'Moldova', dial: '373' },
  { iso: 'MN', name: 'Mongolia', dial: '976' },
  { iso: 'MA', name: 'Morocco', dial: '212' },
  { iso: 'MZ', name: 'Mozambique', dial: '258' },
  { iso: 'MM', name: 'Myanmar', dial: '95' },
  { iso: 'NP', name: 'Nepal', dial: '977' },
  { iso: 'NL', name: 'Netherlands', dial: '31' },
  { iso: 'NZ', name: 'New Zealand', dial: '64' },
  { iso: 'NI', name: 'Nicaragua', dial: '505' },
  { iso: 'NE', name: 'Niger', dial: '227' },
  { iso: 'NG', name: 'Nigeria', dial: '234' },
  { iso: 'NO', name: 'Norway', dial: '47' },
  { iso: 'OM', name: 'Oman', dial: '968' },
  { iso: 'PK', name: 'Pakistan', dial: '92' },
  { iso: 'PS', name: 'Palestine', dial: '970' },
  { iso: 'PA', name: 'Panama', dial: '507' },
  { iso: 'PY', name: 'Paraguay', dial: '595' },
  { iso: 'PE', name: 'Peru', dial: '51' },
  { iso: 'PH', name: 'Philippines', dial: '63' },
  { iso: 'PL', name: 'Poland', dial: '48' },
  { iso: 'PT', name: 'Portugal', dial: '351' },
  { iso: 'QA', name: 'Qatar', dial: '974' },
  { iso: 'RO', name: 'Romania', dial: '40' },
  { iso: 'RU', name: 'Russia', dial: '7' },
  { iso: 'RW', name: 'Rwanda', dial: '250' },
  { iso: 'SA', name: 'Saudi Arabia', dial: '966' },
  { iso: 'SN', name: 'Senegal', dial: '221' },
  { iso: 'RS', name: 'Serbia', dial: '381' },
  { iso: 'SG', name: 'Singapore', dial: '65' },
  { iso: 'SK', name: 'Slovakia', dial: '421' },
  { iso: 'SI', name: 'Slovenia', dial: '386' },
  { iso: 'SO', name: 'Somalia', dial: '252' },
  { iso: 'ZA', name: 'South Africa', dial: '27' },
  { iso: 'KR', name: 'South Korea', dial: '82' },
  { iso: 'SS', name: 'South Sudan', dial: '211' },
  { iso: 'ES', name: 'Spain', dial: '34' },
  { iso: 'LK', name: 'Sri Lanka', dial: '94' },
  { iso: 'SD', name: 'Sudan', dial: '249' },
  { iso: 'SE', name: 'Sweden', dial: '46' },
  { iso: 'CH', name: 'Switzerland', dial: '41' },
  { iso: 'TW', name: 'Taiwan', dial: '886' },
  { iso: 'TJ', name: 'Tajikistan', dial: '992' },
  { iso: 'TZ', name: 'Tanzania', dial: '255' },
  { iso: 'TH', name: 'Thailand', dial: '66' },
  { iso: 'TN', name: 'Tunisia', dial: '216' },
  { iso: 'TR', name: 'Türkiye', dial: '90' },
  { iso: 'UG', name: 'Uganda', dial: '256' },
  { iso: 'UA', name: 'Ukraine', dial: '380' },
  { iso: 'AE', name: 'United Arab Emirates', dial: '971' },
  { iso: 'GB', name: 'United Kingdom', dial: '44' },
  { iso: 'UY', name: 'Uruguay', dial: '598' },
  { iso: 'UZ', name: 'Uzbekistan', dial: '998' },
  { iso: 'VE', name: 'Venezuela', dial: '58' },
  { iso: 'VN', name: 'Vietnam', dial: '84' },
  { iso: 'YE', name: 'Yemen', dial: '967' },
  { iso: 'ZM', name: 'Zambia', dial: '260' },
  { iso: 'ZW', name: 'Zimbabwe', dial: '263' },
]

/** Time zones of the United States (with its territories) and Canada. */
const US_CANADA_ZONES = new Set([
  'America/New_York', 'America/Detroit', 'America/Chicago', 'America/Menominee', 'America/Denver',
  'America/Boise', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'America/Juneau',
  'America/Sitka', 'America/Metlakatla', 'America/Yakutat', 'America/Nome', 'America/Adak',
  'Pacific/Honolulu', 'America/Puerto_Rico', 'America/St_Thomas', 'Pacific/Guam', 'Pacific/Saipan',
  'Pacific/Pago_Pago', 'America/Toronto', 'America/Montreal', 'America/Nipigon', 'America/Thunder_Bay',
  'America/Iqaluit', 'America/Pangnirtung', 'America/Winnipeg', 'America/Rainy_River',
  'America/Rankin_Inlet', 'America/Resolute', 'America/Regina', 'America/Swift_Current',
  'America/Edmonton', 'America/Cambridge_Bay', 'America/Yellowknife', 'America/Inuvik',
  'America/Vancouver', 'America/Whitehorse', 'America/Dawson', 'America/Dawson_Creek',
  'America/Fort_Nelson', 'America/Creston', 'America/Halifax', 'America/Glace_Bay', 'America/Moncton',
  'America/Goose_Bay', 'America/St_Johns', 'America/Atikokan', 'America/Blanc-Sablon',
])
const CANADA_ZONE = /^(Canada\/|America\/(Toronto|Montreal|Nipigon|Thunder_Bay|Iqaluit|Pangnirtung|Winnipeg|Rainy_River|Rankin_Inlet|Resolute|Regina|Swift_Current|Edmonton|Cambridge_Bay|Yellowknife|Inuvik|Vancouver|Whitehorse|Dawson|Dawson_Creek|Fort_Nelson|Creston|Halifax|Glace_Bay|Moncton|Goose_Bay|St_Johns|Atikokan|Blanc-Sablon)$)/

/** A few other zones, for the country a phone field shows first. */
const ZONE_COUNTRY: Record<string, string> = {
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Dhaka': 'BD', 'Asia/Karachi': 'PK',
  'Asia/Jakarta': 'ID', 'Asia/Makassar': 'ID', 'Asia/Jayapura': 'ID', 'Asia/Pontianak': 'ID',
  'Africa/Lagos': 'NG', 'Asia/Manila': 'PH', 'Asia/Kathmandu': 'NP', 'Africa/Dar_es_Salaam': 'TZ',
  'Africa/Addis_Ababa': 'ET', 'Africa/Cairo': 'EG', 'Africa/Algiers': 'DZ', 'Africa/Casablanca': 'MA',
  'Africa/Nairobi': 'KE', 'Africa/Accra': 'GH', 'Africa/Johannesburg': 'ZA', 'Africa/Kampala': 'UG',
  'Africa/Kigali': 'RW', 'Africa/Juba': 'SS', 'Africa/Niamey': 'NE', 'Asia/Colombo': 'LK',
  'Asia/Tashkent': 'UZ', 'Asia/Beirut': 'LB', 'Asia/Yangon': 'MM', 'Asia/Shanghai': 'CN',
  'Asia/Dubai': 'AE', 'Asia/Riyadh': 'SA', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Bangkok': 'TH',
  'Asia/Kuala_Lumpur': 'MY', 'Asia/Singapore': 'SG', 'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR',
  'Europe/London': 'GB', 'Europe/Berlin': 'DE', 'Europe/Paris': 'FR', 'Europe/Madrid': 'ES',
  'Europe/Rome': 'IT', 'Europe/Istanbul': 'TR', 'America/Mexico_City': 'MX', 'America/Sao_Paulo': 'BR',
  'America/Caracas': 'VE', 'America/Bogota': 'CO', 'America/Lima': 'PE', 'Australia/Sydney': 'AU',
}

/** The browser's time zone, or `undefined`. */
export function browserTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined
  } catch {
    return undefined
  }
}

/** Whether a time zone is in the United States (or its territories) or Canada. */
export function inUsOrCanada(zone: string | undefined): boolean {
  if (!zone) return false
  return (
    US_CANADA_ZONES.has(zone) ||
    zone.startsWith('US/') ||
    zone.startsWith('Canada/') ||
    zone.startsWith('America/Indiana/') ||
    zone.startsWith('America/Kentucky/') ||
    zone.startsWith('America/North_Dakota/')
  )
}

/** The country a time zone most likely means, or `undefined`. */
export function countryOfTimeZone(zone: string | undefined): string | undefined {
  if (!zone) return undefined
  if (CANADA_ZONE.test(zone)) return 'CA'
  if (inUsOrCanada(zone)) return 'US'
  return ZONE_COUNTRY[zone]
}

/**
 * The countries a phone sign-in field offers for the application's calling
 * codes: `1` is the United States and Canada; any other code its countries,
 * or the bare code when the list has none.
 */
export function signInCountries(codes: readonly string[]): PhoneCountryOption[] {
  const options: PhoneCountryOption[] = []
  for (const code of codes) {
    const matches =
      code === '1'
        ? PHONE_COUNTRY_OPTIONS.filter((country) => country.iso === 'US' || country.iso === 'CA')
        : PHONE_COUNTRY_OPTIONS.filter((country) => country.dial === code)
    for (const option of matches.length ? matches : [{ iso: `+${code}`, name: `+${code}`, dial: code }]) {
      if (!options.some((known) => known.iso === option.iso)) options.push(option)
    }
  }
  return options
}

/**
 * The number as Auth reads it: `+` and digits. A number typed with `+` is
 * taken as written; otherwise the country's code is added, without the
 * leading `0` many countries write before a local number.
 */
export function composePhoneNumber(dial: string, typed: string): string {
  const trimmed = typed.trim()
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return ''
  if (trimmed.startsWith('+')) return `+${digits}`
  if (trimmed.startsWith('00') && digits.length > 4) return `+${digits.slice(2)}`
  const local = dial === '1' ? digits.replace(/^1(?=\d{10}$)/, '') : digits.replace(/^0+/, '')
  return `+${dial}${local}`
}

/** A number for the code screen: `+1 (555) 010-4477` for the United States and Canada. */
export function displayPhoneNumber(e164: string): string {
  const us = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164)
  return us ? `+1 (${us[1]}) ${us[2]}-${us[3]}` : e164
}
