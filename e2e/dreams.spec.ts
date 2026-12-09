import { expect, test } from './fixtures.ts'

test('Zico tells his dream in the morning and keeps a dream journal', async ({ page }) => {
  // 08:00: Zico is up and tells last night's dream on Home. He dreams on about one night in four, picked by
  // the date: the night before 24 November 2026 is one of them, and so is the 19th.
  await page.clock.setFixedTime(new Date('2026-11-24T08:00:00'))
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()

  const card = page.getByTestId('dream-card')
  await expect(card.getByRole('heading', { name: 'I had the funniest dream…' })).toBeVisible()
  const dream = (await card.getByTestId('dream-text').textContent())!
  expect(dream.length).toBeGreaterThan(40)
  // The demo library is being read, so the dream is about its books.
  await expect(card.getByRole('list', { name: 'Books in this dream' }).getByRole('link').first()).toBeVisible()

  // The journal starts with the same dream, then the nights he dreamt before it (at most 30).
  await card.getByRole('link', { name: /Dream journal/ }).click()
  await expect(page.getByRole('heading', { name: 'Zico’s dream journal' })).toBeVisible()
  const entries = page.getByTestId('dream-entry')
  await expect(entries).toHaveCount(30)
  await expect(entries.first()).toContainText('Last night')
  await expect(entries.first()).toContainText(dream)
  await expect(entries.nth(1)).toContainText(/The night before .*19/)

  // Closed, the card stays away for the rest of the morning.
  await page.goto('/')
  await page.getByRole('button', { name: 'Close the dream' }).click()
  await expect(card).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('beagle-buddy')).toBeVisible()
  await expect(card).toHaveCount(0)

  // The moon on Zico's card opens the journal any time.
  await page.getByTestId('buddy-dreams').click()
  await expect(page.getByRole('heading', { name: 'Zico’s dream journal' })).toBeVisible()
})

test('no dream card on a morning after a night without a dream', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T08:00:00'))
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()
  await expect(page.getByTestId('beagle-buddy')).toBeVisible()
  await expect(page.getByTestId('dream-card')).toHaveCount(0)
})

test('the demo switch shows the dream card in the afternoon, even after a night without a dream', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-25T15:00:00'))
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()
  await expect(page.getByTestId('beagle-buddy')).toBeVisible()
  await expect(page.getByTestId('dream-card')).toHaveCount(0)

  await page.goto('/profile?tab=about')
  await page.getByRole('switch', { name: 'Morning dream' }).click()
  await expect(page.getByRole('switch', { name: 'Morning dream' })).toBeChecked()
  await page.goto('/')
  await expect(page.getByTestId('dream-card')).toBeVisible()
})

test('Zico is still dreaming at night', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-20T03:00:00'))
  await page.goto('/dreams')
  await expect(page.getByTestId('dreaming-now')).toBeVisible()
  // Before 06:00 the latest finished night is the one that ended on the morning of the 19th, and he dreamt then.
  await expect(page.getByTestId('dream-entry')).toHaveCount(1)
  await expect(page.getByText('Add the books you are reading, and Zico will start dreaming about them.')).toBeVisible()
})
