import { expect, test } from './fixtures.ts'

test('Zico reads out a quote I saved, and takes me to its book', async ({ page }) => {
  // 2 March 2026 is a day the buddy opens with a quote; midday so he is awake.
  await page.clock.setFixedTime(new Date('2026-03-02T12:00:00'))
  await page.emulateMedia({ reducedMotion: 'reduce' })

  // No saved quotes yet: Profile says how to add one.
  await page.goto('/profile?tab=look')
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Zico’s book quotes' }) })
  const savedSwitch = section.getByRole('switch', { name: 'Read out quotes I’ve saved' })
  await expect(savedSwitch).toBeChecked()
  await expect(section.getByTestId('saved-quote-count')).toContainText('No saved quotes yet')
  // Classic quotes off, so the only quote he has is mine.
  const classicSwitch = section.getByRole('switch', { name: 'Share quotes from classic books' })
  await classicSwitch.click()
  await expect(classicSwitch).not.toBeChecked()

  await page.goto('/add/manual')
  await page.getByLabel('Title', { exact: true }).fill('Dune')
  await page.getByLabel('Author').fill('Frank Herbert')
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: 'Dune' })).toBeVisible()
  const bookUrl = page.url()
  await page.getByLabel('Text', { exact: true }).fill('I must not fear. Fear is the mind-killer.')
  await page.getByLabel('Type').selectOption('quote')
  await page.getByLabel('Page', { exact: true }).fill('8')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Open the quote library, 1 quote' })).toContainText('I must not fear. Fear is the mind-killer.')

  await page.goto('/profile?tab=look')
  await expect(section.getByTestId('saved-quote-count')).toHaveText('1 saved quote')

  await page.goto('/')
  const buddy = page.getByRole('region', { name: 'Zico' })
  const quote = buddy.getByTestId('buddy-quote')
  // First he says hello; a tap moves him on to the day's quote.
  await expect(buddy.getByRole('status')).toContainText('I’m Zico')
  await buddy.getByRole('button', { name: /^Zico/ }).click()
  await expect(quote).toBeVisible()
  await expect(quote).toContainText('From your saved quotes')
  await expect(quote).toContainText('I must not fear. Fear is the mind-killer.')
  await expect(quote).toContainText('Frank Herbert, Dune · page 8')
  // The link opens the book's quote library on that quote.
  await buddy.getByRole('link', { name: 'Open your quotes from Dune' }).click()
  await expect(page).toHaveURL(new RegExp(`^${bookUrl}/quotes\\?quote=`))
  await expect(page.getByTestId('library-quote').filter({ hasText: 'I must not fear' })).toHaveAttribute('data-focused', 'true')

  // With saved quotes off too, he keeps to his own lines.
  await page.goto('/profile?tab=look')
  await savedSwitch.click()
  await expect(savedSwitch).not.toBeChecked()
  await page.goto('/')
  await expect(buddy.getByRole('status')).toBeVisible()
  await expect(quote).toBeHidden()
})
