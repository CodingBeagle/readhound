import type { Browser } from '@playwright/test'

import { expect, test } from './fixtures.ts'

/**
 * A photo of a book page, rendered by the browser: serif text on cream
 * paper with a shadow at the spine, a running header and a page number,
 * like a phone photo of an open book.
 */
async function pagePhoto(browser: Browser, paragraphs: string[]): Promise<Buffer> {
  const context = await browser.newContext({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  await page.setContent(`
    <body style="margin:0;background:#6b5b4b">
      <div style="margin:40px 60px;height:1120px;background:linear-gradient(90deg,#d9cdb4 0,#f4ecda 8%,#f6efdf 100%);box-shadow:0 10px 30px #0008;padding:60px 70px;box-sizing:border-box;font-family:Georgia,'DejaVu Serif',serif;color:#2b2620">
        <p style="text-align:center;font-size:18px;letter-spacing:3px;color:#7a6f60;margin:0 0 50px">CHAPTER I</p>
        ${paragraphs.map((p) => `<p style="font-size:30px;line-height:1.5;text-align:justify;hyphens:none;margin:0 0 24px;text-indent:40px">${p}</p>`).join('')}
        <p style="position:absolute;bottom:90px;left:0;right:0;text-align:center;font-size:18px;color:#7a6f60">1</p>
      </div>
    </body>`)
  // Wait for the page to be painted before capturing it. Chromium on CI has refused the
  // capture of a freshly set page now and then ("Unable to capture screenshot"), so a
  // refused capture gets one more try; the photo itself is the same either way.
  await page.evaluate('document.fonts.ready.then(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))')
  const capture = () => page.screenshot({ type: 'jpeg', quality: 90 })
  const shot = await capture().catch((error: Error) => {
    if (!/Unable to capture screenshot/.test(error.message)) throw error
    return capture()
  })
  await context.close()
  return shot
}

const PRIDE = [
  'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
  'However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families.',
]

const AELLING = ['Der var så dejligt ude på landet; det var sommer, kornet stod gult, havren grøn, høet var rejst i stakke nede i de grønne enge, og der gik storken på sine lange, røde ben og snakkede ægyptisk.']

async function addBook(page: import('@playwright/test').Page, title: string, author: string, language?: string) {
  await page.goto('/add/manual')
  await page.getByLabel('Title', { exact: true }).fill(title)
  await page.getByLabel('Author').fill(author)
  if (language) await page.getByLabel('Language').fill(language)
  await page.getByRole('button', { name: /Save|Add/ }).last().click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
}

test('save a quote from a photo of a page, after framing and correcting it', async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000)
  const photo = await pagePhoto(browser, PRIDE)
  // No confetti in the screenshots.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await addBook(page, 'Pride and Prejudice', 'Jane Austen')

  await page.getByLabel('Choose a photo of a page').setInputFiles({ name: 'page.jpg', mimeType: 'image/jpeg', buffer: photo })
  const dialog = page.getByRole('dialog', { name: 'Frame the quote' })
  await expect(dialog).toBeVisible()
  const preview = dialog.getByRole('img', { name: /Page photo/ })
  await expect(preview).toBeVisible()
  // The preview sizes itself to the dialog once it is laid out; on a busy runner the
  // first measurement can come before that. Wait until two readings agree, or the
  // drags below land off the edges they aim for.
  let box = (await preview.boundingBox())!
  await expect
    .poll(async () => {
      const previous = box
      box = (await preview.boundingBox())!
      return JSON.stringify(box) === JSON.stringify(previous)
    }, { intervals: [200] })
    .toBe(true)

  // Frame only the first paragraph: pull the bottom edge up to just below it.
  // The photo is 900 × 1200 and fitted into the preview; the paragraph ends about a quarter of the way down the page.
  const scale = Math.min(box.width / 900, box.height / 1200)
  const at = (fraction: number) => box.y + (box.height - 1200 * scale) / 2 + 1200 * fraction * scale
  const middle = box.x + box.width / 2
  await page.mouse.move(middle, at(0.92))
  await page.mouse.down()
  await page.mouse.move(middle, at(0.255), { steps: 8 })
  await page.mouse.up()
  // And the top edge down, below the chapter heading.
  await page.mouse.move(middle, at(0.08))
  await page.mouse.down()
  await page.mouse.move(middle, at(0.125), { steps: 4 })
  await page.mouse.up()
  // Zooming in with the slider keeps the frame on the same passage.
  await dialog.getByLabel('Zoom').fill('1.5')
  await page.screenshot({ path: testInfo.outputPath('crop.png') })

  await dialog.getByRole('button', { name: 'Read text' }).click()
  const review = page.getByRole('dialog', { name: 'Check the quote' })
  await expect(review).toBeVisible({ timeout: 90_000 })
  const text = review.getByLabel('Quote')
  await expect(text).toHaveValue(/truth universally acknowledged/)
  await expect(text).toHaveValue(/in want of a wife\.$/)
  // Lines are joined into one paragraph and the second paragraph is left out.
  expect(await text.inputValue()).not.toContain('\n')
  expect(await text.inputValue()).not.toContain('neighbourhood')
  await page.screenshot({ path: testInfo.outputPath('review.png') })

  await text.fill(`${(await text.inputValue()).trim()} (Chapter 1)`)
  await review.getByLabel('Page').fill('1')
  await review.getByRole('button', { name: 'Save quote' }).click()
  await expect(review).toBeHidden()
  await expect(page.getByText('Quote saved to your quote library.')).toBeVisible()
  // The book page peeks at it; the quote library holds it.
  const card = page.getByRole('link', { name: 'Open the quote library, 1 quote' })
  await expect(card).toContainText('truth universally acknowledged')
  await card.click()
  await expect(page).toHaveURL(/\/book\/[^/]+\/quotes$/)
  const saved = page.getByTestId('library-quote').filter({ hasText: 'truth universally acknowledged' })
  await expect(saved).toContainText('(Chapter 1)')
  await expect(saved).toContainText('Page 1')
})

test('Danish books are read with the Danish model, æ, ø and å included', async ({ page, browser }) => {
  test.setTimeout(120_000)
  const photo = await pagePhoto(browser, AELLING)
  await addBook(page, 'Den grimme ælling', 'H.C. Andersen', 'dan')

  await page.getByLabel('Take a photo of a page').setInputFiles({ name: 'side.jpg', mimeType: 'image/jpeg', buffer: photo })
  await page.getByRole('dialog', { name: 'Frame the quote' }).getByRole('button', { name: 'Read text' }).click()
  const review = page.getByRole('dialog', { name: 'Check the quote' })
  await expect(review).toBeVisible({ timeout: 90_000 })
  await expect(review.getByLabel('Text language')).toHaveValue('dan')
  const text = review.getByLabel('Quote')
  await expect(text).toHaveValue(/Der var så dejligt ude på landet/)
  await expect(text).toHaveValue(/høet var rejst i stakke/)
  await expect(text).toHaveValue(/røde ben og snakkede ægyptisk/)
  // The running header and page number came along with the whole-page frame; the reader can trim them.
  await review.getByRole('button', { name: 'Save quote' }).click()
  await expect(page.getByRole('link', { name: 'Open the quote library, 1 quote' })).toContainText('Der var så dejligt')
})

test('cancelling leaves no quote behind', async ({ page, browser }) => {
  const photo = await pagePhoto(browser, PRIDE)
  await addBook(page, 'Pride and Prejudice', 'Jane Austen')
  await page.getByLabel('Choose a photo of a page').setInputFiles({ name: 'page.jpg', mimeType: 'image/jpeg', buffer: photo })
  const dialog = page.getByRole('dialog', { name: 'Frame the quote' })
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('link', { name: 'Open the quote library, 0 quotes' })).toBeVisible()
})
