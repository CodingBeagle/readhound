import { expect, test } from './fixtures.ts'

test('demo mode fills the stats and leaves my library alone', async ({ page }) => {
  // A book of my own, which demo mode must not touch. Its title is not in the sample data.
  await page.goto('/add/manual')
  await page.getByLabel('Title', { exact: true }).fill('Min egen bog')
  await page.getByLabel('Author').fill('Ada Testesen')
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: 'Min egen bog' })).toBeVisible()

  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Library' }).click()
  // Wait for the sample library to show before checking my book isn't in it.
  await expect(page.getByText(/^\d+ books$/)).toBeVisible()
  await expect(page.getByText('Min egen bog')).toHaveCount(0)

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Stats' }).click()
  await page.getByLabel('Period').selectOption('all')
  for (const section of ['Overview', 'Reading habits', 'What I read', 'My library', 'Fun extras'])
    await expect(page.getByRole('heading', { name: section })).toBeVisible()
  // Charts draw themselves once they scroll into view.
  await page.getByRole('heading', { name: 'Books per month' }).scrollIntoViewIfNeeded()
  await expect(page.getByRole('heading', { name: 'Books per month' })).toBeVisible()
  await expect(page.locator('.recharts-surface').first()).toBeVisible()

  // Every chart offers its numbers as a table.
  await page.getByText('Show as table').first().click()
  await expect(page.getByRole('table').first()).toBeVisible()

  // The danger zone can't touch anything in demo mode.
  await page.goto('/profile?tab=data')
  await expect(page.getByRole('region', { name: 'Danger zone' }).getByText('You are in demo mode.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete all my data…' })).toHaveCount(0)

  // Leaving demo mode from the banner brings my own library back.
  await page.getByRole('status').filter({ hasText: 'Demo mode: sample data' }).getByRole('button', { name: 'Leave demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toHaveCount(0)
  await page.goto('/library')
  await expect(page.getByText('Min egen bog')).toBeVisible()
})
