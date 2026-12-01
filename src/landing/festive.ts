import { isDecember } from '@/domain/season'

/** The query parameter that previews the landing page's December look (`?december=1`) or hides it (`?december=0`). */
export const DECEMBER_PARAM = 'december'

/**
 * Whether the landing page wears its Christmas look: all of December by the
 * visitor's local date, unless `?december=1` or `?december=0` says otherwise
 * (for previews, screenshots and tests).
 */
export function landingFestive(search: string, now: Date): boolean {
  const forced = new URLSearchParams(search).get(DECEMBER_PARAM)
  if (forced === '1') return true
  if (forced === '0') return false
  return isDecember(now)
}
