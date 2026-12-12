import { expect, test } from './fixtures.ts'

test.use({
  permissions: ['camera'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
})

/**
 * Stands in a native BarcodeDetector whose reads the test sets in
 * `window.__barcodeReads`: one ISBN for every read, or a list taken in turn.
 */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = globalThis as unknown as { __barcodeReads: string | string[]; __readCount: number; BarcodeDetector: unknown }
    w.__barcodeReads = []
    w.__readCount = 0
    w.BarcodeDetector = class {
      static getSupportedFormats = async () => ['ean_13', 'upc_a']
      async detect() {
        const reads = w.__barcodeReads
        const value = typeof reads === 'string' ? reads : reads[w.__readCount % Math.max(1, reads.length)]
        w.__readCount++
        return value ? [{ rawValue: value }] : []
      }
    }
  })
})

const setReads = (page: import('@playwright/test').Page, reads: string | string[]) =>
  page.evaluate((r) => ((globalThis as unknown as { __barcodeReads: string | string[] }).__barcodeReads = r), reads)
const readCount = (page: import('@playwright/test').Page) => page.evaluate(() => (globalThis as unknown as { __readCount: number }).__readCount)

test('reads that disagree never close the scanner', async ({ page }) => {
  await page.goto('/library')
  // Two valid ISBNs in turn, as blurry frames misread a barcode.
  await setReads(page, ['9788702173543', '9780593135204'])
  await page.getByRole('button', { name: 'Scan barcode' }).click()
  const dialog = page.getByRole('dialog', { name: 'Scan the barcode' })
  await expect(dialog).toBeVisible()
  await expect.poll(() => readCount(page), { timeout: 10_000 }).toBeGreaterThan(12)
  await expect(dialog).toBeVisible()
  await expect(page).toHaveURL(/\/library\?scan=1$/)
})

test('the same ISBN read again and again opens that edition', async ({ page }) => {
  await page.goto('/library')
  await setReads(page, '9780593135204')
  await page.getByRole('button', { name: 'Scan barcode' }).click()
  await expect(page.getByRole('heading', { name: 'Add to library' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Project Hail Mary')).toBeVisible()
  expect(await readCount(page)).toBeGreaterThanOrEqual(3)
})

test('a misread that Open Library does not know can be scanned again', async ({ page }) => {
  await page.goto('/library')
  await setReads(page, '9788702173543')
  await page.getByRole('button', { name: 'Scan barcode' }).click()
  await expect(page.getByText(/Open Library doesn’t know ISBN 9788702173543/)).toBeVisible({ timeout: 15_000 })

  // Back at the scanner with the book out of view, it waits for a barcode instead of closing at once.
  await setReads(page, [])
  await page.getByRole('button', { name: 'Scan again' }).click()
  const dialog = page.getByRole('dialog', { name: 'Scan the barcode' })
  await expect(dialog).toBeVisible()
  const before = await readCount(page)
  await expect.poll(() => readCount(page), { timeout: 10_000 }).toBeGreaterThan(before + 8)
  await expect(dialog).toBeVisible()
})
