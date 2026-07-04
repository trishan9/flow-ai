// Real, selectable options for timezone / language / region pickers.

export type Option = { value: string; label: string }

// A practical, deduped set of IANA timezones grouped by region. Covers the
// common cases without shipping the full 400+ tz database.
export const TIMEZONES: Option[] = [
  { value: 'Pacific/Honolulu', label: '(GMT-10:00) Hawaii' },
  { value: 'America/Anchorage', label: '(GMT-09:00) Alaska' },
  { value: 'America/Los_Angeles', label: '(GMT-08:00) Pacific Time - Los Angeles' },
  { value: 'America/Denver', label: '(GMT-07:00) Mountain Time - Denver' },
  { value: 'America/Chicago', label: '(GMT-06:00) Central Time - Chicago' },
  { value: 'America/New_York', label: '(GMT-05:00) Eastern Time - New York' },
  { value: 'America/Sao_Paulo', label: '(GMT-03:00) São Paulo' },
  { value: 'Europe/London', label: '(GMT+00:00) London, Dublin' },
  { value: 'Europe/Paris', label: '(GMT+01:00) Paris, Berlin, Madrid' },
  { value: 'Europe/Athens', label: '(GMT+02:00) Athens, Cairo' },
  { value: 'Europe/Moscow', label: '(GMT+03:00) Moscow, Istanbul' },
  { value: 'Asia/Dubai', label: '(GMT+04:00) Dubai' },
  { value: 'Asia/Karachi', label: '(GMT+05:00) Karachi' },
  { value: 'Asia/Kolkata', label: '(GMT+05:30) Mumbai, New Delhi' },
  { value: 'Asia/Kathmandu', label: '(GMT+05:45) Kathmandu' },
  { value: 'Asia/Dhaka', label: '(GMT+06:00) Dhaka' },
  { value: 'Asia/Bangkok', label: '(GMT+07:00) Bangkok, Jakarta' },
  { value: 'Asia/Shanghai', label: '(GMT+08:00) Beijing, Singapore' },
  { value: 'Asia/Tokyo', label: '(GMT+09:00) Tokyo, Seoul' },
  { value: 'Australia/Sydney', label: '(GMT+10:00) Sydney' },
  { value: 'Pacific/Auckland', label: '(GMT+12:00) Auckland' },
]

export const LANGUAGES: Option[] = [
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'ne-NP', label: 'नेपाली (Nepali)' },
  { value: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { value: 'es-ES', label: 'Español (Spanish)' },
  { value: 'fr-FR', label: 'Français (French)' },
  { value: 'de-DE', label: 'Deutsch (German)' },
  { value: 'pt-BR', label: 'Português (Brazil)' },
  { value: 'ja-JP', label: '日本語 (Japanese)' },
  { value: 'zh-CN', label: '中文 (Simplified Chinese)' },
]

export const REGIONS: Option[] = [
  { value: 'NP', label: 'Nepal' },
  { value: 'IN', label: 'India' },
  { value: 'US', label: 'United States' },
  { value: 'GB', label: 'United Kingdom' },
  { value: 'CA', label: 'Canada' },
  { value: 'AU', label: 'Australia' },
  { value: 'DE', label: 'Germany' },
  { value: 'FR', label: 'France' },
  { value: 'SG', label: 'Singapore' },
  { value: 'AE', label: 'United Arab Emirates' },
  { value: 'JP', label: 'Japan' },
  { value: 'BR', label: 'Brazil' },
]

export function guessTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kathmandu'
  } catch {
    return 'Asia/Kathmandu'
  }
}
