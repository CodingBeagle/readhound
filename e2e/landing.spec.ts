import { expect, test } from '@playwright/test'

test('the landing page introduces Zico and opens the app', async ({ page }) => {
  await page.goto('/welcome/')
  await expect(page.getByRole('heading', { level: 1, name: 'Hi, I’m Zico!' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'First, I sniff out your books' })).toBeAttached()
  await expect(page.getByRole('heading', { name: 'Simple, and yours alone' })).toBeAttached()

  await page.getByTestId('landing-open-app').scrollIntoViewIfNeeded()
  await page.getByTestId('landing-open-app').click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).first()).toBeVisible()
})

test('Profile links to the landing page', async ({ page }) => {
  await page.goto('/profile?tab=about')
  await page.getByRole('link', { name: 'Meet Zico and the tour of Readhound' }).click()
  await expect(page).toHaveURL(/\/welcome\/$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hi, I’m Zico!')
})

test('visitors can dress Zico up on the landing page', async ({ page }) => {
  await page.goto('/welcome/')
  const wardrobe = page.getByTestId('landing-wardrobe')
  await wardrobe.scrollIntoViewIfNeeded()
  await expect(page.getByRole('heading', { name: 'Dress me up!' })).toBeVisible()
  await wardrobe.getByRole('button', { name: 'Sunglasses' }).click()
  await wardrobe.getByRole('button', { name: 'Wizard hat' }).click()
  await expect(wardrobe.getByRole('button', { name: 'Wizard hat' })).toHaveAttribute('aria-pressed', 'true')
  // Once the visitor picks, Zico keeps the look instead of modelling more.
  await page.waitForTimeout(3000)
  await expect(wardrobe.getByTestId('hat-wizard')).toBeAttached()
  await expect(wardrobe.getByTestId('glasses-shades')).toBeAttached()
})
