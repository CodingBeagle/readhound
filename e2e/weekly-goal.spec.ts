import { expect, test } from './fixtures.ts'

test('set a weekly pages goal on Home and fill it by logging the page you are on', async ({ page }) => {
  // Midday on a Wednesday, so a late-night run doesn't earn Night owl and the buddy cheers that instead.
  await page.clock.setFixedTime(new Date('2026-11-25T12:00:00+01:00'))
  // A book being read, added by hand.
  await page.goto('/add/manual?title=Kongens%20Fald')
  await page.getByLabel('Author').fill('Johannes V. Jensen')
  await page.getByLabel('Page count').fill('300')
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: 'Kongens Fald' })).toBeVisible()
  await page.getByRole('group', { name: 'Status' }).getByRole('button', { name: 'Currently reading' }).click()

  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home' }).click()
  const card = page.getByRole('region', { name: 'Weekly pages goal' })
  await expect(card.getByText('Set a weekly pages goal')).toBeVisible()
  await card.getByRole('button', { name: '100 pages a week' }).click()
  await expect(card.getByTestId('weekly-pages')).toHaveText('0 / 100 pages')
  await expect(card.getByTestId('weekly-bar')).toHaveAttribute('data-intensity', '0')

  // The book being read is in the card; there is no pages count to keep yourself.
  await expect(card.getByTestId('weekly-book')).toContainText('Kongens Fald')
  await expect(card.getByLabel('Pages today')).toHaveCount(0)
  await card.getByLabel('I’m on page').fill('60')
  await card.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(card.getByText('Logged 60 pages.')).toBeVisible()
  await expect(card.getByTestId('weekly-pages')).toHaveText('60 / 100 pages')
  await expect(card.getByTestId('weekly-bar')).toHaveAttribute('data-intensity', '3')
  await expect(card.getByText('Page 60 of 300').first()).toBeVisible()
  // The buddy comments on the week.
  await expect(page.getByTestId('beagle-buddy').getByRole('status')).toContainText(/halfway|60 pages|a day/i)

  await card.getByLabel('I’m on page').fill('105')
  await card.getByRole('button', { name: 'Log', exact: true }).click()
  await expect(card.getByTestId('weekly-bar')).toHaveAttribute('data-intensity', '5')
  await expect(card.getByText(/Goal reached!/)).toBeVisible()
  await expect(page.getByTestId('beagle-buddy')).toHaveAttribute('data-mood', 'excited')
  // Reaching it the first time earns the first step of the weekly streak.
  await expect(page.getByRole('button', { name: /Achievement unlocked.*Weekly win/ })).toBeVisible()
  await page.goto('/achievements')
  const streak = page.getByTestId('weekly-streak')
  await expect(streak).toContainText('Week after week')
  await expect(streak).toContainText('Reach your weekly goal 2 weeks in a row')
  await expect(streak).toContainText('Current run: 1 week')
  await expect(streak.getByRole('list')).toHaveAttribute('aria-label', /Weekly win: unlocked, 2 weeks: locked/)

  // The goal can be changed from Profile too.
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Profile' }).click()
  await expect(page.getByLabel('Pages per week')).toHaveValue('100')
})
