import { expect, test } from './fixtures.ts'

// From 00:00 to 06:00 Zico is asleep and says nothing else, and on one day in three he opens with a
// quote instead of his own line, so run at midday (Copenhagen) on a fixed day that opens with his own line.
test.beforeEach(async ({ page }) => {
  await page.clock.setSystemTime(new Date('2026-11-25T12:00:00+01:00'))
})

test('Zico introduces himself on Home and reacts to a tap', async ({ page }) => {
  // A fresh library: the first time, Zico says hello by name and wears a name tag.
  await page.goto('/')
  const buddy = page.getByRole('region', { name: 'Zico' })
  await expect(buddy).toHaveAttribute('data-mood', 'curious')
  await expect(buddy.getByTestId('buddy-name-tag')).toHaveText('Zico')
  await expect(buddy.getByRole('status')).toContainText('I’m Zico')

  // He only introduces himself once; after that he wants to find a first book.
  await page.reload()
  await expect(buddy.getByRole('status')).toContainText(/first book|empty shelf/)

  // Demo mode has recent reading, so the buddy is in a good mood.
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home' }).click()
  await expect(buddy).toHaveAttribute('data-mood', /excited|happy|curious/)
  await expect(buddy.getByRole('status')).not.toContainText('I’m Zico')
  const before = await buddy.getByRole('status').textContent()
  await buddy.getByRole('button', { name: /^Zico/ }).click()
  await expect(buddy.getByRole('status')).not.toHaveText(before ?? '')
})
