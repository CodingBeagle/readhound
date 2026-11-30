import { expect, test } from '@playwright/test'

/** Feedback opens a prefilled "New issue" page on GitHub in a new tab (src/lib/feedback.ts). */
function issueBody(href: string | null): string {
  expect(href).not.toBeNull()
  const url = new URL(href!)
  expect(`${url.origin}${url.pathname}`).toBe('https://github.com/CodingBeagle/readhound/issues/new')
  return url.searchParams.get('body') ?? ''
}

test('Profile > About has a feedback link with the app details filled in', async ({ page }) => {
  await page.goto('/profile?tab=about')
  const link = page.getByTestId('feedback-link')
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('target', '_blank')
  const body = issueBody(await link.getAttribute('href'))
  expect(body).toMatch(/Readhound: .+ \(app\)/)
  expect(body).toContain('Theme: classic')
  expect(body).toContain('Browser: ')
})

test('the landing page footer has a feedback link', async ({ page }) => {
  await page.goto('/welcome/')
  const link = page.getByTestId('landing-feedback')
  await expect(link).toHaveText('Send feedback on GitHub')
  const body = issueBody(await link.getAttribute('href'))
  expect(body).toMatch(/Readhound: .+ \(landing\)/)
  expect(body).not.toContain('Theme:')
})
