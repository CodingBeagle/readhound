/**
 * Anonymous visit counting with GoatCounter (design doc: Visit counting).
 *
 * Each page load counts once under a fixed page name, `landing` or `app`, so app
 * routes, books and searches are never sent. GoatCounter sets no cookies and
 * stores no personal data. Nothing is counted unless the build sets
 * `VITE_GOATCOUNTER_ENDPOINT` (only the GitHub Pages deploy does), and never on
 * localhost, in automated browsers (e2e) or in demo mode. If the script is
 * blocked or the device is offline, nothing happens and the app works as usual.
 */

export type VisitPage = 'landing' | 'app'

const SCRIPT_SRC = 'https://gc.zgo.at/count.js'
const DEMO_FLAG = 'readhound.demo'

interface GoatCounter {
  count: (vars: { path: string; title?: string; event?: boolean }) => void
}

declare global {
  interface Window {
    goatcounter?: GoatCounter
  }
}

export interface VisitContext {
  endpoint: string | undefined
  hostname: string
  pathname: string
  webdriver: boolean
  demoFlag: boolean
}

/** Whether this page load should be counted. */
export function shouldCountVisit(page: VisitPage, ctx: VisitContext): boolean {
  if (!ctx.endpoint) return false
  if (ctx.webdriver) return false
  if (/^(localhost|127\.|0\.0\.0\.0|\[::1\]$)/.test(ctx.hostname) || ctx.hostname.endsWith('.local')) return false
  if (page === 'app' && (ctx.demoFlag || /\/demo(\/|$)/.test(ctx.pathname))) return false
  return true
}

function readDemoFlag(): boolean {
  try {
    return localStorage.getItem(DEMO_FLAG) === '1'
  } catch {
    return false
  }
}

let counted = false

/** Counts one anonymous visit to `page`, at most once per page load. */
export function countVisit(page: VisitPage): void {
  if (counted || typeof window === 'undefined') return
  const endpoint = import.meta.env.VITE_GOATCOUNTER_ENDPOINT
  const ctx: VisitContext = {
    endpoint,
    hostname: location.hostname,
    pathname: location.pathname,
    webdriver: navigator.webdriver === true,
    demoFlag: readDemoFlag(),
  }
  if (!shouldCountVisit(page, ctx)) return
  counted = true
  try {
    const script = document.createElement('script')
    script.async = true
    script.src = SCRIPT_SRC
    script.dataset.goatcounter = endpoint
    // Don't let the script count the real URL on load; we send the fixed page name instead.
    script.dataset.goatcounterSettings = JSON.stringify({ no_onload: true })
    script.addEventListener('load', () => {
      try {
        window.goatcounter?.count({ path: page, title: page === 'app' ? 'Readhound app' : 'Readhound landing page' })
      } catch {
        // Counting is best effort.
      }
    })
    // Blocked or offline: nothing to do.
    script.addEventListener('error', () => script.remove())
    document.head.appendChild(script)
  } catch {
    // Counting is best effort.
  }
}
