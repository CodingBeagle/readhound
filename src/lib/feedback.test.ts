import { describe, expect, it } from 'vitest'

import { feedbackBody, feedbackUrl, FEEDBACK_REPO } from './feedback'

const context = { from: 'app' as const, version: '1.2.3', userAgent: 'TestBrowser/1.0', theme: 'aurora' }

describe('feedback link', () => {
  it('opens a new GitHub issue on the Readhound repository', () => {
    const url = new URL(feedbackUrl(context))
    expect(`${url.origin}${url.pathname}`).toBe(`${FEEDBACK_REPO}/issues/new`)
    expect(url.searchParams.get('body')).toBe(feedbackBody(context))
  })

  it('prefills the version, where it came from, the theme and the browser', () => {
    const body = feedbackBody(context)
    expect(body).toContain('- Readhound: 1.2.3 (app)')
    expect(body).toContain('- Theme: aurora')
    expect(body).toContain('- Browser: TestBrowser/1.0')
  })

  it('leaves the theme out when it is not known', () => {
    const body = feedbackBody({ ...context, from: 'landing', theme: undefined })
    expect(body).toContain('(landing)')
    expect(body).not.toContain('Theme:')
  })
})
