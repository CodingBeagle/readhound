/**
 * Shared display formatting for numbers, calendar days, months, languages
 * and countries, so every screen shows them the same way.
 */

export const formatNumber = (n: number, digits = 0) => n.toLocaleString('en', { maximumFractionDigits: digits })

const DAY_MONTH_YEAR: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }

/**
 * A `YYYY-MM-DD` calendar day as text, "6 Dec 2026" by default. The day is
 * read at noon UTC and formatted in UTC, so no time zone can move it.
 */
export function dayLabel(date: string, options: Intl.DateTimeFormatOptions = DAY_MONTH_YEAR): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en', { ...options, timeZone: 'UTC' })
}

/** A `YYYY-MM` month as text, "Dec" by default; pass `{ month: 'long' }` for "December". */
export function monthLabel(month: string, options: Intl.DateTimeFormatOptions = { month: 'short' }): string {
  return dayLabel(`${month}-15`, options)
}

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' })
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })

/** "Danish" for `da`; the code itself when it is not a known language. */
export function languageName(code: string): string {
  try {
    return languageNames.of(code) ?? code
  } catch {
    return code
  }
}

/** "Denmark" for `DK`; the code itself when it is not a known region. */
export function countryName(code: string): string {
  try {
    return regionNames.of(code) ?? code
  } catch {
    return code
  }
}
