import { readFile } from 'node:fs/promises'

import { expect, test } from './fixtures.ts'

test.beforeEach(async ({ page }) => {
  // Midday on a fixed day, so Zico is awake and the new postcard is still new.
  await page.clock.setFixedTime(new Date('2026-06-10T12:00:00+02:00'))
})

test('finishing a book brings a postcard from Zico: open it, turn it over and share it', async ({ page }) => {
  await page.goto('/add/manual')
  await page.getByLabel('Title', { exact: true }).fill('Kongens Fald')
  await page.getByLabel('Author').fill('Johannes V. Jensen')
  await page.getByLabel('Page count').fill('250')
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: 'Kongens Fald' })).toBeVisible()
  const status = page.getByRole('group', { name: 'Status' })
  await status.getByRole('button', { name: 'Finished' }).click()
  await page.getByLabel('Started', { exact: true }).fill('2026-06-01')
  await page.getByLabel('Finished', { exact: true }).fill('2026-06-09')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('link', { name: 'Postcard from Zico' })).toBeVisible()

  // Home announces the mail.
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home' }).click()
  const mail = page.getByTestId('postcard-mail')
  await expect(mail).toContainText('A postcard from Kongens Fald')
  await mail.click()

  await expect(page.getByRole('heading', { name: 'Kongens Fald', level: 1 })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Postcard front: greetings from Kongens Fald' })).toBeVisible()
  await page.getByRole('button', { name: 'Turn over' }).click()
  await expect(page.getByTestId('postcard')).toHaveAttribute('data-side', 'back')
  const back = page.getByTestId('postcard-back')
  await expect(back).toBeVisible()
  await expect(back).toContainText('Dear reader,')
  await expect(back).toContainText('250 pages in 9 days.')
  await expect(page.getByTestId('postmark-date')).toHaveText('JUN 9, 2026')

  // Without a share sheet the picture is downloaded.
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Share postcard' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('readhound-postcard-2026-06-09.png')
  const png = await readFile((await file.path())!)
  expect(png.subarray(1, 4).toString()).toBe('PNG')
  expect(png.readUInt32BE(16)).toBe(1080)
  expect(png.readUInt32BE(20)).toBe(1440)

  // Opened, so Home has no mail any more; the album keeps it.
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Home' }).click()
  await expect(page.getByTestId('beagle-buddy')).toBeVisible()
  await expect(mail).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Stats' }).click()
  await page.getByRole('link', { name: /Postcard album/ }).click()
  await expect(page.getByRole('heading', { name: 'Zico’s postcards' })).toBeVisible()
  await expect(page.getByTestId('postcard-link')).toHaveCount(1)
})

test('the demo library has a postcard for every finished book', async ({ page }) => {
  await page.goto('/demo?start=1&to=/postcards')
  await expect(page.getByRole('heading', { name: 'Zico’s postcards' })).toBeVisible()
  await expect(page.getByTestId('postcard-link').first()).toBeVisible()
  expect(await page.getByTestId('postcard-link').count()).toBeGreaterThan(10)
  await page.getByTestId('postcard-link').first().click()
  await expect(page.getByTestId('postcard')).toBeVisible()
  await page.getByRole('link', { name: 'Older postcard' }).click()
  await expect(page.getByTestId('postcard')).toHaveAttribute('data-side', 'front')
})
