/**
 * Where a `/demo?start=1&to=…` link may land once demo mode is on: an app path,
 * never another site. Anything else lands on Home.
 */
export function demoTarget(to: string | null): string {
  if (!to || !to.startsWith('/') || to.startsWith('//') || to.includes('\\')) return '/'
  return to
}
