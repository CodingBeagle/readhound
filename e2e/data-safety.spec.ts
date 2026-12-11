import { expect, test } from './fixtures.ts'

test('a library that vanished between visits is called out, with a way to restore it', async ({ page }) => {
  // Midday, so Home looks the same whenever the test runs.
  await page.clock.setSystemTime(new Date('2026-11-20T12:00:00+01:00'))
  // A book, so the device notes that it had a library.
  await page.goto('/add/manual')
  await page.getByLabel('Title', { exact: true }).fill('Kongens Fald')
  await page.getByLabel('Author').fill('Johannes V. Jensen')
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: 'Kongens Fald' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('readhound.bookCount.readhound'))).toBe('1')

  // The browser clears the database behind the app's back.
  await page.goto('/welcome/')
  await page.evaluate(
    `new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase('readhound')
      request.onsuccess = resolve
      request.onerror = () => reject(request.error)
    })`,
  )

  await page.goto('/')
  const banner = page.getByRole('alert', { name: 'Your library looks empty' })
  await expect(banner).toContainText('This device had 1 book here last time')
  await banner.getByRole('link', { name: 'Import a backup' }).click()
  await expect(page).toHaveURL(/\/profile\?tab=data$/)
  await expect(page.getByText('Import backup', { exact: true })).toBeVisible()
  await expect(page.getByText(/promised to keep your data|keep regular backups/).first()).toBeVisible()

  await page.getByRole('button', { name: 'Start fresh' }).click()
  await expect(banner).toBeHidden()
  await page.reload()
  await expect(page.getByText('Import backup', { exact: true })).toBeVisible()
  await expect(page.getByRole('alert', { name: 'Your library looks empty' })).toBeHidden()
})
