import { expect, test } from './fixtures.ts'

test('pages read today, this week, this month and this year, from Home', async ({ page }) => {
  // Midday on Wednesday 25 November 2026, so Zico is awake and the week runs Monday 23 to Sunday 29.
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00+01:00'))
  await page.goto('/add/manual?title=Kongens%20Fald')
  await page.getByLabel('Author').fill('Johannes V. Jensen')
  await page.getByLabel('Page count').fill('300')
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: 'Kongens Fald' })).toBeVisible()
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Currently reading' }).click()

  // Already on page 100 when added: those pages count on no day.
  await page.getByLabel('I’m on page').fill('100')
  await page.getByRole('button', { name: 'Log', exact: true }).click()
  await page.getByRole('button', { name: 'No, I’d read them before' }).click()
  // The form clears once the place is saved, so type the next page after that.
  await expect(page.getByText('Saved your place on page 100.', { exact: false })).toBeVisible()
  await expect(page.getByLabel('I’m on page')).toHaveValue('')
  await page.getByLabel('I’m on page').fill('142')
  await page.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(page.getByText('Logged 42 pages.')).toBeVisible()

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home' }).click()
  const card = page.getByRole('region', { name: 'Pages read today, this week, this month and this year' })
  for (const key of ['today', 'week', 'month', 'year']) await expect(card.getByTestId(`pages-read-${key}`)).toContainText('42')

  await card.getByTestId('pages-read-week').click()
  await expect(page).toHaveURL(/\/stats\/pages\?period=week$/)
  await expect(page.getByRole('heading', { name: 'Pages read', level: 1 })).toBeVisible()
  await expect(page.getByTestId('pages-window-week')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('pages-window-week')).toContainText('Last week: 0')
  await expect(page.getByRole('heading', { name: 'Pages per day' })).toBeVisible()
  await page.getByText('Show as table').click()
  await expect(page.getByRole('row', { name: /^Wednesday.* 25 42$/ })).toBeVisible()
  await expect(page.getByRole('region', { name: 'From these books' }).getByRole('link')).toContainText(/Kongens Fald.*42 pages$/)
})

test('the demo library fills every period', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00+01:00'))
  await page.goto('/demo?start=1&to=%2Fstats%2Fpages%3Fperiod%3Dyear')
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()
  await expect(page.getByTestId('pages-window-year')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('pages-window-year').locator('.stat-value')).not.toHaveText('0')
  await expect(page.getByRole('heading', { name: 'Pages per month' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'From these books' }).getByRole('link').first()).toBeVisible()
})
