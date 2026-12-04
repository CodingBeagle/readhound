import { expect, test } from './fixtures.ts'

/** Midday on a December day, local Copenhagen time (the e2e time zone), so Zico is awake and Wrapped is in season. */
const DECEMBER = new Date('2026-12-12T12:00:00+01:00')

test("Zico's Wrapped tells the demo year as a story and shares a card", async ({ page }) => {
  await page.clock.setFixedTime(DECEMBER)
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()

  // In December Home invites the reader to watch it.
  await page.goto('/')
  const card = page.getByTestId('wrapped-card')
  await expect(card).toContainText('Your 2026, wrapped by Zico')
  await card.click()

  const story = page.getByRole('dialog', { name: 'Zico’s Wrapped 2026' })
  await expect(story).toHaveAttribute('data-slide', 'intro')
  await expect(story.getByTestId('wrapped-zico').getByTestId('buddy-art')).toBeVisible()

  // A tap on the right side moves on, a tap on the left side goes back. (Clicking the story itself waits out any achievement toast on top.)
  const box = (await story.boundingBox())!
  await story.click({ position: { x: box.width * 0.8, y: box.height * 0.6 } })
  await expect(story).toHaveAttribute('data-slide', 'books')
  await expect(story.getByText('This year you finished')).toBeVisible()
  await story.click({ position: { x: box.width * 0.1, y: box.height * 0.6 } })
  await expect(story).toHaveAttribute('data-slide', 'intro')

  // Zico reads out one of the demo's saved quotes (saved in the last weeks) on the way to the end.
  const next = story.getByRole('button', { name: 'Next' })
  for (let i = 0; i < 20 && (await story.getAttribute('data-slide')) !== 'quote'; i++) await next.click()
  await expect(story.getByTestId('wrapped-quote').locator('blockquote')).not.toBeEmpty()
  await expect(story.getByTestId('wrapped-zico-line')).toHaveText('Let me read this one out. Ahem…')
  while (await next.count()) await next.click()
  await expect(story).toHaveAttribute('data-slide', 'outro')

  const download = page.waitForEvent('download')
  await story.getByRole('button', { name: 'Share my Wrapped' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('readhound-wrapped-2026.png')
  await expect(story.getByText('Your card is ready.')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(page).toHaveURL(/\/stats$/)
})

test('outside December Home has no Wrapped invitation, but Stats still links to it', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-20T12:00:00+01:00'))
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()
  await page.goto('/')
  await expect(page.getByTestId('beagle-buddy')).toBeVisible()
  await expect(page.getByTestId('wrapped-card')).toHaveCount(0)
  await page.goto('/stats')
  await page.getByRole('link', { name: 'Zico’s Wrapped 2025' }).click()
  await expect(page.getByRole('dialog', { name: 'Zico’s Wrapped 2025' })).toBeVisible()
})
