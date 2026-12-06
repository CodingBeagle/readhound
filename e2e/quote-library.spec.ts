import { expect, test } from './fixtures.ts'

test('browse and search a book’s quote library in demo mode', async ({ page }) => {
  // Midday, so Zico is awake and nothing night-time gets in the way.
  await page.clock.setFixedTime(new Date('2026-03-02T12:00:00'))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/demo')
  await page.getByRole('button', { name: 'Start demo mode' }).click()
  await expect(page.getByText('Demo mode: sample data')).toBeVisible()

  await page.goto('/library?q=pride')
  await page.getByRole('link', { name: /Pride and Prejudice/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Pride and Prejudice', level: 1 })).toBeVisible()
  // The book page keeps the photo buttons and a card into the library, not the quotes themselves.
  await expect(page.getByRole('button', { name: 'Photo of page' })).toBeVisible()
  await expect(page.getByTestId('library-quote')).toHaveCount(0)
  await page.getByRole('link', { name: 'Open the quote library, 11 quotes' }).click()

  await expect(page).toHaveURL(/\/book\/[^/]+\/quotes$/)
  const quotes = page.getByTestId('library-quote')
  await expect(quotes).toHaveCount(11)
  await expect(quotes.first()).toContainText('It is a truth universally acknowledged')
  await expect(quotes.first()).toContainText('Page 1')

  const search = page.getByRole('searchbox', { name: 'Search quotes' })
  await search.fill('pride')
  await expect(quotes).toHaveCount(2)
  await expect(page.getByTestId('quote-count')).toHaveText('2 of 11 quotes')
  await expect(quotes.first().locator('mark').first()).toHaveText('pride')

  await search.fill('p. 208')
  await expect(quotes).toHaveCount(1)
  await expect(quotes).toContainText('Till this moment I never knew myself.')

  // The search stays in the address, so going to the book and back keeps it.
  await page.getByRole('link', { name: 'Pride and Prejudice' }).click()
  await page.goBack()
  await expect(search).toHaveValue('p. 208')
  await page.getByRole('button', { name: 'Clear search' }).click()
  await expect(quotes).toHaveCount(11)

  await page.getByRole('button', { name: 'Newest first' }).click()
  await expect(page).toHaveURL(/order=newest/)
  await expect(quotes).toHaveCount(11)
})
