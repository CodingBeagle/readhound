/**
 * Feedback goes to GitHub issues (design doc: Feedback).
 *
 * The app is a static site with no server, so it can't post an issue itself.
 * Instead a link opens GitHub's "New issue" page with a body prefilled: a few
 * prompts plus the app version, the browser and the theme, never any library
 * data. The visitor needs a GitHub account and can edit everything before
 * submitting. Everything that knows about GitHub lives in this file, so a
 * different channel (for example a small relay that files the issue) can
 * replace it later without touching the screens.
 */

export const FEEDBACK_REPO = 'https://github.com/CodingBeagle/readhound'

export interface FeedbackContext {
  /** Where the link was opened from. */
  from: 'app' | 'landing'
  version: string
  userAgent: string
  /** The app theme, when known (the landing page has its own look). */
  theme?: string
}

/** The prefilled issue body: prompts first, technical details at the end. */
export function feedbackBody(context: FeedbackContext): string {
  const details = [
    `- Readhound: ${context.version} (${context.from})`,
    context.theme ? `- Theme: ${context.theme}` : undefined,
    `- Browser: ${context.userAgent}`,
  ].filter((line): line is string => line !== undefined)
  return [
    '**What happened, or what would you like?**',
    '',
    '',
    '',
    '**If something went wrong: what did you do just before?**',
    '',
    '',
    '',
    '---',
    '<details><summary>Details for fixing bugs (no books or reading data)</summary>',
    '',
    ...details,
    '',
    '</details>',
  ].join('\n')
}

/** The GitHub "New issue" link with the body prefilled. */
export function feedbackUrl(context: FeedbackContext): string {
  const params = new URLSearchParams({ body: feedbackBody(context) })
  return `${FEEDBACK_REPO}/issues/new?${params.toString()}`
}

/** The link for this browser right now. */
export function currentFeedbackUrl(from: FeedbackContext['from'], theme?: string): string {
  return feedbackUrl({ from, theme, version: __APP_VERSION__, userAgent: typeof navigator === 'undefined' ? 'unknown' : navigator.userAgent })
}
